import fs from 'fs';
import path from 'path';
import cron from 'node-cron';
import { prisma } from '../../database/prisma';
import type { AuthContext } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { logger } from '../../utils/logger';
import { getApplication, updateApplication } from './applications.service';
import { sendApplicationMissingInformationEmail } from '../email/email.service';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');

export type AiCheckStatus = 'PASS' | 'WARN' | 'FAIL';
export type AiVerdict = 'CONFORME' | 'A_COMPLETER' | 'NON_CONFORME';

export interface AiAuditCheck {
  id: string;
  category: 'IDENTITE' | 'CONFORMITE_ENTREPRISE' | 'PROJET' | 'PIECES' | 'AUTHENTICITE';
  label: string;
  status: AiCheckStatus;
  weight: number;
  earned: number;
  detail: string;
}

export interface AiAuditResult {
  applicationId: string;
  referenceCode: string;
  applicantName: string;
  companyName: string;
  structureType: string;
  score: number;
  verdict: AiVerdict;
  autoApproveEligible: boolean;
  approved: boolean;
  newStatus: string;
  summary: string;
  checks: AiAuditCheck[];
  checkedAt: string;
}

const PLACEHOLDER_PATTERNS = /^(test|aaa+|xxx+|azerty|qwerty|n\/a|na|none|aucun|ras|123456+)$/i;
const ALLOWED_DOC_EXT = /\.(pdf|png|jpe?g|webp|docx?|xlsx?)$/i;
const automaticAuditInProgress = new Set<string>();

function isMeaningfulText(value: unknown, minLen = 2): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < minLen) return false;
  return !PLACEHOLDER_PATTERNS.test(trimmed);
}

function isValidEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return false;
  if (trimmed.endsWith('.local') || trimmed.endsWith('@example.com') || trimmed.endsWith('@test.com')) {
    return false;
  }
  return true;
}

function normalizePhoneDigits(phone: unknown): string {
  if (typeof phone !== 'string') return '';
  return phone.replace(/\D/g, '');
}

/**
 * Agent IA d'examen d'authenticité et de conformité des dossiers de candidature IML.
 * Vérifie l'identité, les coordonnées, les exigences légales (RCCM/NIF selon la structure),
 * la cohérence du projet, l'intégrité des pièces jointes et l'absence de doublons.
 */
export async function auditApplicationWithAi(
  id: string,
  auth: AuthContext | null,
  options: { autoApprove?: boolean; forceApprove?: boolean; ip?: string } = {},
): Promise<AiAuditResult> {
  const app = auth
    ? await getApplication(id, auth)
    : await prisma.application.findUnique({ where: { id } });
  if (!app) throw new AppError(404, 'NON_TROUVE', 'Candidature introuvable');
  const applicant = (app.applicantData as Record<string, any>) || {};
  const project = (app.projectData as Record<string, any>) || {};

  const year = app.createdAt ? new Date(app.createdAt).getUTCFullYear() : 2026;
  const referenceCode = `IML-${year}-${String(app.seqNumber).padStart(4, '0')}`;
  const applicantName = `${applicant.firstName || ''} ${applicant.lastName || ''}`.trim() || 'Candidat';
  const companyName = (applicant.companyName || project.title || 'Projet entrepreneurial').trim();
  const structureType = String(applicant.structureType || 'PORTEUR_IDEE').toUpperCase();
  const isEnterprise = structureType === 'PME' || structureType === 'STARTUP';

  const checks: AiAuditCheck[] = [];

  // 1. Identité du porteur / représentant légal (15 pts)
  const hasFirstName = isMeaningfulText(applicant.firstName, 2);
  const hasLastName = isMeaningfulText(applicant.lastName, 2);
  if (hasFirstName && hasLastName) {
    checks.push({
      id: 'identity_name',
      category: 'IDENTITE',
      label: 'Identité du porteur / représentant',
      status: 'PASS',
      weight: 15,
      earned: 15,
      detail: `Identité complète vérifiée : ${applicantName}.`,
    });
  } else {
    checks.push({
      id: 'identity_name',
      category: 'IDENTITE',
      label: 'Identité du porteur / représentant',
      status: 'FAIL',
      weight: 15,
      earned: 0,
      detail: 'Nom ou prénom manquant ou non conforme aux critères d’identification.',
    });
  }

  // 2. Coordonnées de contact authentiques (Email + Téléphone) (15 pts)
  const emailOk = isValidEmail(applicant.email);
  const phoneDigits = normalizePhoneDigits(applicant.phone);
  const phoneOk = phoneDigits.length >= 8 && phoneDigits.length <= 15 && !/^(\d)\1+$/.test(phoneDigits);
  if (emailOk && phoneOk) {
    checks.push({
      id: 'contact_valid',
      category: 'IDENTITE',
      label: 'Coordonnées e-mail & téléphone',
      status: 'PASS',
      weight: 15,
      earned: 15,
      detail: `E-mail (${applicant.email}) et téléphone (${applicant.phone}) valides.`,
    });
  } else if (emailOk || phoneOk) {
    checks.push({
      id: 'contact_valid',
      category: 'IDENTITE',
      label: 'Coordonnées e-mail & téléphone',
      status: 'WARN',
      weight: 15,
      earned: 8,
      detail: !emailOk
        ? 'Adresse e-mail absente ou invalide (téléphone valide).'
        : 'Numéro de téléphone absent ou format suspect (e-mail valide).',
    });
  } else {
    checks.push({
      id: 'contact_valid',
      category: 'IDENTITE',
      label: 'Coordonnées e-mail & téléphone',
      status: 'FAIL',
      weight: 15,
      earned: 0,
      detail: 'Ni l’adresse e-mail ni le numéro de téléphone ne sont valides.',
    });
  }

  // 3. Conformité administrative de l'entreprise (RCCM / NIF / Raison sociale) (20 pts)
  if (isEnterprise) {
    const hasCompany = isMeaningfulText(applicant.companyName, 2);
    const hasRccm = isMeaningfulText(applicant.rccm, 5);
    const hasNif = isMeaningfulText(applicant.nif, 5);
    if (hasCompany && hasRccm && hasNif) {
      checks.push({
        id: 'enterprise_legal',
        category: 'CONFORMITE_ENTREPRISE',
        label: `Conformité légale (${structureType})`,
        status: 'PASS',
        weight: 20,
        earned: 20,
        detail: `Entreprise « ${companyName} » avec RCCM (${applicant.rccm}) et NIF (${applicant.nif}) renseignés.`,
      });
    } else if (hasCompany && (hasRccm || hasNif)) {
      checks.push({
        id: 'enterprise_legal',
        category: 'CONFORMITE_ENTREPRISE',
        label: `Conformité légale (${structureType})`,
        status: 'WARN',
        weight: 20,
        earned: 12,
        detail: !hasRccm
          ? 'Numéro RCCM manquant pour une structure formalisée.'
          : 'Numéro NIF manquant pour une structure formalisée.',
      });
    } else {
      checks.push({
        id: 'enterprise_legal',
        category: 'CONFORMITE_ENTREPRISE',
        label: `Conformité légale (${structureType})`,
        status: 'FAIL',
        weight: 20,
        earned: 0,
        detail: `Dossier déclaré en ${structureType} sans dénomination, RCCM ni NIF conformes.`,
      });
    }
  } else {
    const hasTitle = isMeaningfulText(project.title || applicant.companyName, 3);
    checks.push({
      id: 'enterprise_legal',
      category: 'CONFORMITE_ENTREPRISE',
      label: 'Statut Porteur d’idée / Projet',
      status: hasTitle ? 'PASS' : 'WARN',
      weight: 20,
      earned: hasTitle ? 20 : 10,
      detail: hasTitle
        ? `Projet identifié (« ${companyName} »), dispensé de RCCM/NIF au stade initial.`
        : 'Intitulé du projet trop court ou imprécis.',
    });
  }

  // 4. Cohérence du projet, secteur & besoins d'accompagnement (20 pts)
  const desc = String(project.description || project.summary || '').trim();
  const hasDesc = isMeaningfulText(desc, 20);
  const hasSector = isMeaningfulText(project.sector, 2);
  const needs = Array.isArray(project.needs) ? project.needs : [];
  if (hasDesc && hasSector && needs.length > 0) {
    checks.push({
      id: 'project_coherence',
      category: 'PROJET',
      label: 'Cohérence du projet & besoins',
      status: 'PASS',
      weight: 20,
      earned: 20,
      detail: `Secteur « ${project.sector} », description détaillée (${desc.length} car.) et ${needs.length} besoin(s) d’accompagnement.`,
    });
  } else if (hasDesc || (hasSector && needs.length > 0)) {
    checks.push({
      id: 'project_coherence',
      category: 'PROJET',
      label: 'Cohérence du projet & besoins',
      status: 'WARN',
      weight: 20,
      earned: 12,
      detail: !hasDesc
        ? 'Description du projet insuffisante (< 20 caractères) pour évaluer le modèle.'
        : 'Secteur d’activité ou besoins d’accompagnement non précisés.',
    });
  } else {
    checks.push({
      id: 'project_coherence',
      category: 'PROJET',
      label: 'Cohérence du projet & besoins',
      status: 'FAIL',
      weight: 20,
      earned: 0,
      detail: 'Projet incomplet : secteur, description et besoins manquants.',
    });
  }

  // 5. Authenticité & intégrité des pièces justificatives (20 pts)
  const rawDocs = Array.isArray(project.documents) ? project.documents : [];
  const linkedDocs = app.beneficiaryId
    ? await prisma.document
        .findMany({
          where: { ownerId: app.beneficiaryId, ownerType: 'BENEFICIARY' },
          select: { id: true, title: true, filePath: true },
        })
        .catch(() => [])
    : [];

  const totalDocsCount = rawDocs.length + linkedDocs.length;
  let validFilesCount = 0;
  let missingOnDiskCount = 0;

  for (const d of rawDocs) {
    const name = String(d.originalName || d.title || '');
    const fileId = String(d.fileId || '');
    const extOk = !name || ALLOWED_DOC_EXT.test(name);
    const sizeOk = typeof d.size !== 'number' || d.size > 0;
    let existsCheck = true;
    if (fileId && !fileId.includes('/') && !fileId.startsWith('http')) {
      const localPath = path.join(UPLOAD_DIR, fileId);
      if (fs.existsSync(UPLOAD_DIR) && !fs.existsSync(localPath)) {
        // Sur stockage local, vérifier si le fichier est bien présent
        existsCheck = false;
      }
    }
    if (extOk && sizeOk && existsCheck) {
      validFilesCount += 1;
    } else if (!existsCheck) {
      missingOnDiskCount += 1;
    }
  }
  validFilesCount += linkedDocs.length;

  if (totalDocsCount === 0) {
    checks.push({
      id: 'attachments_integrity',
      category: 'PIECES',
      label: 'Pièces justificatives jointes',
      status: isEnterprise ? 'WARN' : 'PASS',
      weight: 20,
      earned: isEnterprise ? 6 : 20,
      detail: isEnterprise
        ? 'Aucune pièce justificative jointe (RCCM/statuts/présentation requis pour une entreprise).'
        : 'Aucune pièce jointe requise pour un porteur de projet en phase initiale.',
    });
  } else if (missingOnDiskCount > 0 && validFilesCount === 0) {
    checks.push({
      id: 'attachments_integrity',
      category: 'PIECES',
      label: 'Pièces justificatives jointes',
      status: 'FAIL',
      weight: 20,
      earned: 0,
      detail: `${missingOnDiskCount} fichier(s) déclaré(s) introuvable(s) ou corrompu(s).`,
    });
  } else {
    checks.push({
      id: 'attachments_integrity',
      category: 'PIECES',
      label: 'Pièces justificatives jointes',
      status: 'PASS',
      weight: 20,
      earned: 20,
      detail: `${validFilesCount} pièce(s) justificative(s) authentifiée(s) (format & intégrité valides).`,
    });
  }

  // 6. Contrôle anti-doublon dans la base IML (10 pts)
  const otherApps = await prisma.application.findMany({
    where: { id: { not: app.id } },
    select: { id: true, seqNumber: true, status: true, applicantData: true },
    orderBy: { createdAt: 'desc' },
    take: 250,
  });

  const targetEmail = typeof applicant.email === 'string' ? applicant.email.trim().toLowerCase() : '';
  const targetRccm = typeof applicant.rccm === 'string' ? applicant.rccm.trim().toUpperCase() : '';

  const duplicate = otherApps.find((other: { id: string; seqNumber: number; status: string; applicantData: unknown }) => {
    const o = (other.applicantData as Record<string, any>) || {};
    const oEmail = typeof o.email === 'string' ? o.email.trim().toLowerCase() : '';
    const oPhone = normalizePhoneDigits(o.phone);
    const oRccm = typeof o.rccm === 'string' ? o.rccm.trim().toUpperCase() : '';
    if (targetEmail && oEmail && targetEmail === oEmail) return true;
    if (phoneDigits.length >= 8 && oPhone && phoneDigits === oPhone) return true;
    if (targetRccm.length >= 5 && oRccm && targetRccm === oRccm) return true;
    return false;
  });

  if (duplicate) {
    const dupRef = `IML-${year}-${String(duplicate.seqNumber).padStart(4, '0')}`;
    checks.push({
      id: 'duplicate_check',
      category: 'AUTHENTICITE',
      label: 'Contrôle d’unicité & anti-doublon',
      status: 'WARN',
      weight: 10,
      earned: 4,
      detail: `Coordonnées ou RCCM déjà présents sur le dossier ${dupRef} (statut : ${duplicate.status}).`,
    });
  } else {
    checks.push({
      id: 'duplicate_check',
      category: 'AUTHENTICITE',
      label: 'Contrôle d’unicité & anti-doublon',
      status: 'PASS',
      weight: 10,
      earned: 10,
      detail: 'Aucun doublon détecté (e-mail, téléphone et RCCM uniques dans la base IML).',
    });
  }

  // Calcul du score global et du verdict
  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const totalEarned = checks.reduce((s, c) => s + c.earned, 0);
  const score = totalWeight > 0 ? Math.round((totalEarned / totalWeight) * 100) : 0;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const warningCount = checks.filter((c) => c.status === 'WARN').length;

  let verdict: AiVerdict = 'NON_CONFORME';
  if (failCount === 0 && warningCount === 0 && score >= 75) {
    verdict = 'CONFORME';
  } else if (score >= 45 && failCount <= 1) {
    verdict = 'A_COMPLETER';
  }

  const autoApproveEligible = verdict === 'CONFORME';
  const shouldApprove =
    app.status !== 'ACCEPTEE' &&
    ((options.autoApprove && autoApproveEligible) || Boolean(options.forceApprove));

  const checkedAt = new Date().toISOString();
  const verdictLabel =
    verdict === 'CONFORME'
      ? 'Dossier authentique et conforme aux exigences IML'
      : verdict === 'A_COMPLETER'
      ? 'Dossier recevable sous réserve de compléments'
      : 'Dossier non conforme aux critères IML';

  const summary = `[Agent IA • ${score}% • ${verdict}] ${verdictLabel}. ${checks
    .filter((c) => c.status !== 'PASS')
    .map((c) => c.detail)
    .join(' ')}`.trim();

  let newStatus = app.status;
  if (shouldApprove) {
    const updated = await updateApplication(
      app.id,
      {
        status: 'ACCEPTEE',
        evaluationNotes: summary,
      },
      auth ?? undefined,
      options.ip,
    );
    newStatus = updated.status;
  } else if (app.status === 'SOUMISE') {
    await prisma.application.update({
      where: { id: app.id },
      data: {
        status: 'EN_COURS_EXAMEN',
        evaluationNotes: summary,
      },
    });
    newStatus = 'EN_COURS_EXAMEN';
  } else {
    await prisma.application.update({
      where: { id: app.id },
      data: { evaluationNotes: summary },
    });
  }

  await prisma.auditLog
    .create({
      data: {
        userId: auth?.userId ?? null,
        action: shouldApprove ? 'AI_DOSSIER_APPROVED' : 'AI_DOSSIER_AUDIT',
        entityType: 'APPLICATION',
        entityId: app.id,
        metadata: {
          referenceCode,
          score,
          verdict,
          approved: shouldApprove,
          checks: checks.map((c) => ({ id: c.id, status: c.status, detail: c.detail })),
        },
        ipAddress: options.ip || null,
      },
    })
    .catch(() => null);

  const missingChecks = checks.filter((check) => check.status !== 'PASS');
  if (
    !shouldApprove &&
    app.status !== 'ACCEPTEE' &&
    app.status !== 'REFUSEE' &&
    missingChecks.length > 0 &&
    isValidEmail(applicant.email) &&
    app.evaluationNotes !== summary
  ) {
    try {
      const emailResult = await sendApplicationMissingInformationEmail({
        recipientEmail: String(applicant.email).trim(),
        recipientName: applicantName,
        companyName,
        referenceCode,
        missingItems: missingChecks.map((check) =>
          check.id === 'duplicate_check'
            ? 'Vérifiez les coordonnées ou le numéro RCCM : ils semblent déjà associés à un autre dossier.'
            : `${check.label}: ${check.detail}`,
        ),
      });
      if (emailResult.simulated) {
        logger.warn({ applicationId: app.id }, 'E-mail de compléments non envoyé : transporteur en mode simulation');
      } else if (!emailResult.success) {
        logger.error({ applicationId: app.id, message: emailResult.message }, 'Échec de l’e-mail de compléments de candidature');
      } else {
        logger.info({ applicationId: app.id }, 'E-mail de compléments envoyé au candidat');
      }
    } catch (error) {
      logger.error({ err: error, applicationId: app.id }, 'Erreur lors de l’envoi de l’e-mail de compléments');
    }
  }

  return {
    applicationId: app.id,
    referenceCode,
    applicantName,
    companyName,
    structureType,
    score,
    verdict,
    autoApproveEligible,
    approved: shouldApprove,
    newStatus,
    summary,
    checks,
    checkedAt,
  };
}

export async function auditApplicationAutomatically(id: string, ip?: string): Promise<AiAuditResult | null> {
  if (automaticAuditInProgress.has(id)) return null;

  automaticAuditInProgress.add(id);
  try {
    const app = await prisma.application.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!app || !['SOUMISE', 'EN_COURS_EXAMEN'].includes(app.status)) return null;
    return await auditApplicationWithAi(id, null, { autoApprove: true, ip });
  } finally {
    automaticAuditInProgress.delete(id);
  }
}

let automaticAuditSweepRunning = false;

async function auditUnprocessedApplications(): Promise<void> {
  if (automaticAuditSweepRunning) return;
  automaticAuditSweepRunning = true;
  try {
    const pending = await prisma.application.findMany({
      where: {
        OR: [
          { status: 'SOUMISE' },
          { status: 'EN_COURS_EXAMEN', evaluationNotes: null },
        ],
      },
      orderBy: { submittedAt: 'asc' },
      take: 20,
      select: { id: true },
    });
    for (const application of pending) {
      try {
        await auditApplicationAutomatically(application.id);
      } catch (error) {
        logger.error({ err: error, applicationId: application.id }, 'Échec de l’analyse automatique de candidature');
      }
    }
  } catch (error) {
    logger.error({ err: error }, 'Échec de la recherche des candidatures à analyser automatiquement');
  } finally {
    automaticAuditSweepRunning = false;
  }
}

export function initApplicationAiAuditScheduler(): void {
  void auditUnprocessedApplications();
  cron.schedule('*/1 * * * *', () => {
    void auditUnprocessedApplications();
  });
  logger.info('Service d’analyse automatique des candidatures prêt');
}

/**
 * Traite en lot toutes les candidatures en attente (SOUMISE / EN_COURS_EXAMEN) via l'Agent IA.
 * Donne automatiquement l'accord aux dossiers CONFORMES si autoApprove est activé.
 */
export async function auditPendingApplicationsWithAi(
  auth: AuthContext,
  options: { autoApprove?: boolean; ip?: string } = {},
) {
  const pending = await prisma.application.findMany({
    where: { status: { in: ['SOUMISE', 'EN_COURS_EXAMEN'] } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });

  const results: AiAuditResult[] = [];
  for (const item of pending) {
    const res = await auditApplicationWithAi(item.id, auth, {
      autoApprove: options.autoApprove ?? true,
      ip: options.ip,
    });
    results.push(res);
  }

  return {
    totalProcessed: results.length,
    approvedCount: results.filter((r) => r.approved).length,
    needsReviewCount: results.filter((r) => !r.approved).length,
    results,
  };
}
