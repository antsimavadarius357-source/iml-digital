import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import type { AuthContext } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { ensureLocalFile } from '../../services/storage.service';
import { logger } from '../../utils/logger';
import { sendApplicationMissingInformationEmail } from '../email/email.service';
import { getApplication } from './applications.service';
import { reviewDocumentsWithGemini, type GeminiDocumentCheck } from './gemini-ai.service';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
const MAX_GEMINI_DOCUMENT_BYTES = 13 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const IDENTITY_CATEGORY = /^(IDENTITE|ID_CARD|CNI|PASSEPORT)$/i;
const IDENTITY_FILENAME = /(cni|passeport|passport|identit[ée]|piece[-_ ]?d.?identit)/i;

export type DocumentReviewState = 'AUTORISE_A_PROGRAMMER' | 'A_COMPLETER' | 'A_VERIFIER_HUMAIN' | 'VERIFIE_PAR_AGENT' | 'ERREUR_TECHNIQUE';
export type DocumentReviewItemState = 'CONFORME' | 'A_CORRIGER' | 'A_VERIFIER_HUMAIN';

export interface DocumentReviewItem {
  documentId: string;
  category: string;
  status: DocumentReviewItemState;
  details: string[];
}

export interface ApplicationDocumentReview {
  status: DocumentReviewState;
  summary: string;
  missingItems: string[];
  checks: DocumentReviewItem[];
  checkedAt: string;
  documentFingerprint: string;
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
}

function isIdentityDocument(document: Record<string, unknown>): boolean {
  return IDENTITY_CATEGORY.test(String(document.category || ''))
    || IDENTITY_FILENAME.test(String(document.originalName || ''));
}

function getFingerprint(documents: unknown[]): string {
  const normalized = documents.map((item) => {
    const document = asRecord(item);
    return {
      fileId: String(document.fileId || ''),
      category: String(document.category || ''),
      mimeType: String(document.mimeType || ''),
      size: Number(document.size || 0),
      uploadedAt: String(document.uploadedAt || ''),
    };
  });
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

function makeReferenceCode(application: { seqNumber: number; createdAt: Date }): string {
  return `IML-${application.createdAt.getUTCFullYear()}-${String(application.seqNumber).padStart(4, '0')}`;
}

function getApplicantName(applicant: Record<string, any>): string {
  return `${applicant.firstName || ''} ${applicant.lastName || ''}`.trim() || 'Candidat';
}

function buildProjectData(
  project: Record<string, any>,
  review: ApplicationDocumentReview,
  applicant: Record<string, any>,
) {
  const nextProject: Record<string, any> = { ...project, documentReview: review };
  if (review.status === 'AUTORISE_A_PROGRAMMER') {
    nextProject.interviewProgramming = {
      ...(project.interviewProgramming || {}),
      status: project.interviewProgramming?.status === 'PLANIFIE' ? 'PLANIFIE' : 'A_PLANIFIER',
      mode: applicant.interviewPreference === 'VIDEO' ? 'video' : 'in_person',
      instructions: 'Dossier autorisé après le contrôle documentaire. Proposer des créneaux à l’agent; vérifier son agenda et confirmer manuellement.',
      requestedAt: new Date().toISOString(),
      requestedBy: 'Agent de planification IA',
    };
  } else if (project.interviewProgramming?.status === 'A_PLANIFIER') {
    delete nextProject.interviewProgramming;
  }
  return nextProject;
}

async function saveReview(
  application: { id: string; projectData: unknown; applicantData: unknown; seqNumber: number; createdAt: Date },
  review: ApplicationDocumentReview,
) {
  const project = asRecord(application.projectData);
  const applicant = asRecord(application.applicantData);
  const nextProject = buildProjectData(project, review, applicant);
  await prisma.application.update({
    where: { id: application.id },
    data: { projectData: JSON.parse(JSON.stringify(nextProject)) as Prisma.InputJsonValue },
  });
  return review;
}

async function sendCorrectionEmail(
  application: { id: string; applicantData: unknown; projectData: unknown; seqNumber: number; createdAt: Date },
  missingItems: string[],
): Promise<void> {
  const applicant = asRecord(application.applicantData);
  const project = asRecord(application.projectData);
  const email = typeof applicant.email === 'string' ? applicant.email.trim() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    logger.error({ applicationId: application.id }, 'Compléments documentaires requis mais adresse e-mail candidat invalide');
    return;
  }
  const result = await sendApplicationMissingInformationEmail({
    recipientEmail: email,
    recipientName: getApplicantName(applicant),
    companyName: String(project.title || applicant.companyName || 'votre dossier'),
    referenceCode: makeReferenceCode(application),
    missingItems,
  });
  if (result.simulated) {
    logger.warn({ applicationId: application.id }, 'E-mail de correction documentaire non envoyé : transporteur en mode simulation');
  } else if (!result.success) {
    logger.error({ applicationId: application.id, message: result.message }, 'Échec de l’e-mail de correction documentaire');
  } else {
    logger.info({ applicationId: application.id }, 'E-mail de correction documentaire envoyé');
  }
}

async function checkMetadata(document: Record<string, unknown>): Promise<string | null> {
  const fileId = typeof document.fileId === 'string' ? path.basename(document.fileId.replace(/\\/g, '/')) : '';
  const mimeType = typeof document.mimeType === 'string' ? document.mimeType : '';
  const size = Number(document.size);
  if (!fileId || !ALLOWED_MIME_TYPES.has(mimeType) || !Number.isFinite(size) || size <= 0) {
    return 'Fichier manquant ou format non pris en charge.';
  }
  const filePath = await ensureLocalFile(fileId, UPLOAD_DIR);
  if (!filePath) return 'Fichier impossible à récupérer.';
  return null;
}

function mapGeminiCheck(check: GeminiDocumentCheck): DocumentReviewItemState {
  return check.status;
}

const reviewInProgress = new Set<string>();

export async function reviewApplicationDocuments(
  id: string,
  auth: AuthContext | null,
  options: { force?: boolean } = {},
): Promise<ApplicationDocumentReview> {
  const application = auth
    ? await getApplication(id, auth)
    : await prisma.application.findUnique({ where: { id } });
  if (!application) throw new AppError(404, 'Candidature introuvable.', 'NON_TROUVE');

  const project = asRecord(application.projectData);
  const applicant = asRecord(application.applicantData);
  const sourceDocuments = Array.isArray(project.documents) ? project.documents as unknown[] : [];
  const fingerprint = getFingerprint(sourceDocuments);
  const previousReview = project.documentReview as ApplicationDocumentReview | undefined;
  if (!options.force && previousReview?.documentFingerprint === fingerprint) return previousReview;

  const checkedAt = new Date().toISOString();
  const makeReview = (
    status: DocumentReviewState,
    summary: string,
    missingItems: string[] = [],
    checks: DocumentReviewItem[] = [],
  ): ApplicationDocumentReview => ({
    status,
    summary,
    missingItems,
    checks,
    checkedAt,
    documentFingerprint: fingerprint,
  });

  if (project.planningAssistantConsent !== true) {
    return saveReview(application, makeReview(
      'A_VERIFIER_HUMAIN',
      'Le candidat n’a pas autorisé l’analyse externe. Vérification manuelle des pièces requise.',
    ));
  }
  if (sourceDocuments.length === 0) {
    return saveReview(application, makeReview(
      'A_VERIFIER_HUMAIN',
      'Aucune pièce jointe et aucune liste de pièces obligatoires définie. Vérification par l’agent requise avant la programmation.',
    ));
  }

  const metadataChecks: DocumentReviewItem[] = [];
  const documentsForGemini: Array<{ documentId: string; category: string; mimeType: string; data: string }> = [];
  let totalGeminiBytes = 0;
  for (const [index, rawDocument] of sourceDocuments.entries()) {
    const document = asRecord(rawDocument);
    const documentId = typeof document.fileId === 'string'
      ? path.basename(document.fileId.replace(/\\/g, '/'))
      : `document-${index + 1}`;
    const category = String(document.category || 'DOCUMENT_COMPLEMENTAIRE');
    const metadataProblem = await checkMetadata(document);
    if (metadataProblem) {
      metadataChecks.push({
        documentId,
        category,
        status: 'A_CORRIGER',
        details: [metadataProblem],
      });
      continue;
    }

    if (isIdentityDocument(document)) {
      metadataChecks.push({
        documentId,
        category,
        status: 'A_VERIFIER_HUMAIN',
        details: ['Présence et format vérifiés uniquement; contenu et lisibilité visuelle à contrôler par un agent.'],
      });
      continue;
    }

    const filePath = await ensureLocalFile(path.basename(String(document.fileId).replace(/\\/g, '/')), UPLOAD_DIR);
    if (!filePath) {
      metadataChecks.push({
        documentId,
        category,
        status: 'A_CORRIGER',
        details: ['Fichier impossible à récupérer.'],
      });
      continue;
    }
    const file = await fs.readFile(filePath);
    if (file.byteLength === 0) {
      metadataChecks.push({
        documentId,
        category,
        status: 'A_CORRIGER',
        details: ['Le fichier est vide.'],
      });
      continue;
    }
    totalGeminiBytes += file.byteLength;
    if (totalGeminiBytes > MAX_GEMINI_DOCUMENT_BYTES) {
      const review = makeReview(
        'A_VERIFIER_HUMAIN',
        'Le volume des pièces dépasse la limite d’analyse automatique. Vérification manuelle requise.',
        [],
        metadataChecks,
      );
      return saveReview(application, review);
    }
    documentsForGemini.push({
      documentId,
      category,
      mimeType: String(document.mimeType),
      data: file.toString('base64'),
    });
  }

  let geminiChecks: GeminiDocumentCheck[] = [];
  let geminiSummary = 'Aucun document non identitaire à analyser par Gemini.';
  if (documentsForGemini.length > 0) {
    try {
      const result = await reviewDocumentsWithGemini(documentsForGemini);
      geminiChecks = result.documents;
      geminiSummary = result.summary;
    } catch (error) {
      const review = makeReview(
        'ERREUR_TECHNIQUE',
        'La vérification Gemini a échoué. Les documents doivent être contrôlés manuellement ou l’analyse relancée.',
        [],
        metadataChecks,
      );
      await saveReview(application, review);
      throw error;
    }
  }

  const checks = metadataChecks.slice();
  documentsForGemini.forEach((document, index) => {
    const geminiCheck = geminiChecks.find((check) => check.documentIndex === index + 1);
    if (!geminiCheck) return;
    checks.push({
      documentId: document.documentId,
      category: document.category,
      status: mapGeminiCheck(geminiCheck),
      details: geminiCheck.problems,
    });
  });

  const corrections = checks
    .filter((check) => check.status === 'A_CORRIGER')
    .flatMap((check) => check.details.map((detail) => `${check.category} : ${detail}`));
  const humanReviewRequired = checks.some((check) => check.status === 'A_VERIFIER_HUMAIN');
  const status: DocumentReviewState = corrections.length > 0
    ? 'A_COMPLETER'
    : humanReviewRequired
    ? 'A_VERIFIER_HUMAIN'
    : 'AUTORISE_A_PROGRAMMER';
  const summary = corrections.length > 0
    ? 'Des documents doivent être corrigés avant la programmation.'
    : humanReviewRequired
    ? 'Un contrôle humain des pièces est nécessaire avant la programmation.'
    : `Documents conformes. ${geminiSummary}`;
  const review = makeReview(status, summary, corrections, checks);
  const saved = await saveReview(application, review);

  if (corrections.length > 0 && application.status !== 'REFUSEE') {
    try {
      await sendCorrectionEmail(application, corrections);
    } catch (error) {
      logger.error({ err: error, applicationId: application.id }, 'Erreur lors de l’envoi des corrections documentaires');
    }
  }

  await prisma.auditLog.create({
    data: {
      action: status === 'AUTORISE_A_PROGRAMMER' ? 'APPLICATION_DOCUMENTS_APPROVED_FOR_SCHEDULING' : 'APPLICATION_DOCUMENTS_REVIEWED',
      entityType: 'APPLICATION',
      entityId: application.id,
      userId: auth?.userId ?? null,
      metadata: {
        status,
        missingItems: corrections,
        checks: checks.map(({ category, status: checkStatus, details }) => ({ category, status: checkStatus, details })),
      },
    },
  }).catch((error) => {
    logger.error({ err: error, applicationId: application.id }, 'Impossible d’enregistrer le journal de contrôle documentaire');
  });
  return saved;
}

export async function reviewApplicationDocumentsAutomatically(id: string): Promise<ApplicationDocumentReview | null> {
  if (reviewInProgress.has(id)) return null;
  reviewInProgress.add(id);
  try {
    return await reviewApplicationDocuments(id, null);
  } finally {
    reviewInProgress.delete(id);
  }
}

export function getDocumentReviewForPlanning(application: {
  projectData: unknown;
}): ApplicationDocumentReview | null {
  const review = asRecord(application.projectData).documentReview;
  return review && typeof review === 'object' ? review as ApplicationDocumentReview : null;
}

export function canTransmitApplicationToPlanning(application: {
  projectData: unknown;
}): boolean {
  const status = getDocumentReviewForPlanning(application)?.status;
  return status === 'AUTORISE_A_PROGRAMMER' || status === 'VERIFIE_PAR_AGENT';
}
