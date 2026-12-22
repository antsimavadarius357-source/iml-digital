import cron from 'node-cron';
import { prisma } from '../../database/prisma';
import type { AuthContext } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { logger } from '../../utils/logger';
import { getApplication, updateApplication } from './applications.service';
import { sendApplicationMissingInformationEmail } from '../email/email.service';

export type AiCheckStatus = 'PASS' | 'WARN' | 'FAIL';
export type AiVerdict = 'A_COMPLETER' | 'A_EVALUER';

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

const automaticAuditInProgress = new Set<string>();

function isProvided(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return value.trim().length > 0;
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

/**
 * Vérifie uniquement la présence des réponses obligatoires de la candidature.
 * L'admissibilité au programme et les critères propres à chaque entreprise restent à évaluer.
 */
export async function auditApplicationWithAi(
  id: string,
  auth: AuthContext | null,
  options: { forceApprove?: boolean; ip?: string } = {},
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

  const checks: AiAuditCheck[] = [];
  const requiredApplicationAnswers = [
    { id: 'application_structure', label: 'Situation du candidat', value: applicant.structureType },
    { id: 'application_stage', label: 'Avancement du projet', value: project.stage },
    { id: 'application_title', label: 'Nom du projet ou de la structure', value: project.title || applicant.companyName },
    { id: 'application_sector', label: 'Secteur d’activité', value: project.sector },
    { id: 'application_description', label: 'Présentation des activités et défis', value: project.description },
    { id: 'application_needs', label: 'Besoins prioritaires d’accompagnement', value: project.needs },
  ];

  for (const answer of requiredApplicationAnswers) {
    const provided = Array.isArray(answer.value)
      ? answer.value.length > 0
      : isProvided(answer.value);
    checks.push({
      id: answer.id,
      category: 'PROJET',
      label: answer.label,
      status: provided ? 'PASS' : 'WARN',
      weight: 1,
      earned: provided ? 1 : 0,
      detail: provided ? 'Réponse renseignée dans la candidature.' : 'Réponse obligatoire manquante dans la candidature.',
    });
  }

  // Calcul du score global et du verdict
  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const totalEarned = checks.reduce((s, c) => s + c.earned, 0);
  const score = totalWeight > 0 ? Math.round((totalEarned / totalWeight) * 100) : 0;
  const warningCount = checks.filter((c) => c.status === 'WARN').length;

  const verdict: AiVerdict = warningCount > 0 ? 'A_COMPLETER' : 'A_EVALUER';
  const autoApproveEligible = false;
  const shouldApprove = app.status !== 'ACCEPTEE' && Boolean(options.forceApprove);

  const checkedAt = new Date().toISOString();
  const verdictLabel = verdict === 'A_COMPLETER'
    ? 'Réponses obligatoires manquantes dans la candidature'
    : 'Candidature complète sur les champs obligatoires; admissibilité à examiner selon les critères applicables';

  const summary = `[Candidature • ${score}% • ${verdict}] ${verdictLabel}. ${checks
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
        action: shouldApprove ? 'APPLICATION_APPROVED' : 'APPLICATION_COMPLETENESS_CHECK',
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
        missingItems: missingChecks.map((check) => `${check.label}: ${check.detail}`),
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
    return await auditApplicationWithAi(id, null, { ip });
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
          {
            status: 'EN_COURS_EXAMEN',
            OR: [
              { evaluationNotes: null },
              { evaluationNotes: { startsWith: '[Agent IA • ' } },
            ],
          },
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
        logger.error({ err: error, applicationId: application.id }, 'Échec du contrôle de complétude de candidature');
      }
    }
  } catch (error) {
    logger.error({ err: error }, 'Échec de la recherche des candidatures à vérifier');
  } finally {
    automaticAuditSweepRunning = false;
  }
}

export function initApplicationAiAuditScheduler(): void {
  void auditUnprocessedApplications();
  cron.schedule('*/1 * * * *', () => {
    void auditUnprocessedApplications();
  });
  logger.info('Service de contrôle de complétude des candidatures prêt');
}

/**
 * Vérifie en lot la complétude des candidatures en attente; ne décide pas de leur admissibilité.
 */
export async function auditPendingApplicationsWithAi(
  auth: AuthContext,
  options: { ip?: string } = {},
) {
  const pending = await prisma.application.findMany({
    where: { status: { in: ['SOUMISE', 'EN_COURS_EXAMEN'] } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });

  const results: AiAuditResult[] = [];
  for (const item of pending) {
    const res = await auditApplicationWithAi(item.id, auth, { ip: options.ip });
    results.push(res);
  }

  return {
    totalProcessed: results.length,
    approvedCount: results.filter((r) => r.approved).length,
    needsReviewCount: results.filter((r) => !r.approved).length,
    results,
  };
}
