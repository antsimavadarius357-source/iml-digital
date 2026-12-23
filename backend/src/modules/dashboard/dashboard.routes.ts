import { Router } from 'express';
import { prisma } from '../../database/prisma';
import { requireAuth, requirePermission } from '../../middleware/auth';

export const dashboardRouter = Router();

/**
 * Indicateurs réellement calculables à ce stade. Les KPI liés aux bénéficiaires, parcours, séances, etc.
 * seront ajoutés avec leurs modules (phase 4) : aucune valeur fictive n'est renvoyée.
 */
dashboardRouter.get('/summary', requireAuth, requirePermission('dashboard:read'), async (req, res, next) => {
  try {
    const auth = req.auth!;
    const global = auth.permissions.includes('dashboard:global');
    const isAdmin = auth.permissions.includes('users:manage');

    const [activePrograms, activeUsers, activeBeneficiaries, pendingApplications] = await Promise.all([
      global ? prisma.program.count({ where: { isActive: true } }) : Promise.resolve(null),
      isAdmin ? prisma.user.count({ where: { isActive: true } }) : Promise.resolve(null),
      global ? prisma.beneficiary.count({ where: { status: 'ACTIF' } }) :
               prisma.beneficiary.count({ where: { status: 'ACTIF', assignments: { some: { userId: auth.userId } } } }),
      auth.permissions.includes('applications:review') ? 
        prisma.application.count({ where: { status: { in: ['SOUMISE', 'EN_COURS_EXAMEN'] }, ...(global ? {} : { assignedAgentId: auth.userId }) } }) : 
        Promise.resolve(null),
    ]);

    res.json({ activePrograms, activeUsers, activeBeneficiaries, pendingApplications });
  } catch (e) {
    next(e);
  }
});

/**
 * Endpoint dédié à la Direction Générale :
 * Statistiques consolidées des bénéficiaires inscrits, candidatures validées, projets réalisés,
 * jalons d'incubation et métriques de trafic & activité de la plateforme.
 */
dashboardRouter.get('/director-stats', requireAuth, requirePermission('dashboard:read'), async (req, res, next) => {
  try {
    const requestedPeriod = typeof req.query.period === 'string' ? req.query.period : '30j';
    const period = ['30j', '90j', 'annee'].includes(requestedPeriod) ? requestedPeriod : '30j';
    const now = new Date();
    const periodDurationMs = period === '30j'
      ? 30 * 24 * 60 * 60 * 1000
      : 90 * 24 * 60 * 60 * 1000;
    const startDate = period === 'annee'
      ? new Date(now.getFullYear(), 0, 1)
      : new Date(now.getTime() - periodDurationMs);
    const previousStartDate = period === 'annee'
      ? new Date(now.getFullYear() - 1, 0, 1)
      : new Date(startDate.getTime() - periodDurationMs);
    const previousEndDate = period === 'annee'
      ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds())
      : new Date(startDate.getTime() - 1);
    const periodSubtitle = period === '30j'
      ? '30 derniers jours'
      : period === '90j'
        ? '90 derniers jours'
        : `Depuis le 1er janvier ${now.getFullYear()}`;
    const periodDateRange = { gte: startDate, lte: now };

    const [
      totalBeneficiaries,
      beneficiariesByType,
      beneficiariesByStatus,
      allBeneficiaries,
      applicationsByStatus,
      allApplications,
      totalProjects,
      projectsByStage,
      sectorsList,
      allProjectsList,
      pathwayStepsStats,
      sessionsList,
      activeUsersCount,
      appointmentsList,
      auditLogsList,
      recentAuditLogs
    ] = await Promise.all([
      prisma.beneficiary.count(),
      prisma.beneficiary.groupBy({ by: ['type'], _count: { id: true } }),
      prisma.beneficiary.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.beneficiary.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fileSeq: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          type: true,
          status: true,
          city: true,
          createdAt: true,
          projects: { select: { id: true, name: true, stage: true, sector: { select: { name: true } } } },
          pathway: {
            select: {
              progress: true,
              status: true,
              steps: { select: { id: true, status: true } }
            }
          }
        }
      }),
      prisma.application.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.application.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          seqNumber: true,
          status: true,
          applicantData: true,
          projectData: true,
          evaluationNotes: true,
          createdAt: true,
          submittedAt: true,
          beneficiaryId: true,
        }
      }),
      prisma.project.count(),
      prisma.project.groupBy({ by: ['stage'], _count: { id: true } }),
      prisma.sector.findMany({
        include: {
          _count: {
            select: { projects: true }
          }
        }
      }),
      prisma.project.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          beneficiary: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              status: true,
              pathway: { select: { progress: true, status: true, steps: { select: { id: true, status: true } } } }
            }
          },
          sector: { select: { name: true } }
        }
      }),
      prisma.pathwayStep.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.session.findMany({
        where: { createdAt: periodDateRange },
        select: { createdAt: true },
      }),
      prisma.user.count({ where: { isActive: true } }),
      prisma.appointment.findMany({
        where: { datetime: periodDateRange },
        select: {
          id: true,
          status: true,
          duration: true,
          datetime: true,
        }
      }),
      prisma.auditLog.findMany({
        where: { createdAt: periodDateRange },
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              role: { select: { label: true } }
            }
          }
        }
      }),
      prisma.auditLog.findMany({
        take: 10,
        where: { createdAt: periodDateRange },
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
              role: { select: { label: true, code: true } }
            }
          }
        }
      })
    ]);

    const inRange = (date: Date, start: Date, end: Date) => date >= start && date <= end;
    const periodBeneficiaries = allBeneficiaries.filter(b => inRange(new Date(b.createdAt), startDate, now));
    const previousPeriodBeneficiaries = allBeneficiaries.filter(b =>
      inRange(new Date(b.createdAt), previousStartDate, previousEndDate),
    ).length;
    const computedBeneficiaries = periodBeneficiaries.length;
    const growthRate = previousPeriodBeneficiaries > 0
      ? `${periodBeneficiaries.length >= previousPeriodBeneficiaries ? '+' : ''}${Math.round(
        ((periodBeneficiaries.length - previousPeriodBeneficiaries) / previousPeriodBeneficiaries) * 100,
      )}%`
      : null;

    const periodApplications = allApplications.filter(a =>
      a.status !== 'BROUILLON' && inRange(new Date(a.submittedAt || a.createdAt), startDate, now),
    );
    const computedApplications = periodApplications.length;
    const computedAcceptedApps = periodApplications.filter(a => a.status === 'ACCEPTEE').length;
    const computedUnderReviewApps = periodApplications.filter(a => a.status === 'EN_COURS_EXAMEN' || a.status === 'SOUMISE').length;
    const computedRejectedApps = periodApplications.filter(a => a.status === 'REFUSEE').length;
    const computedAcceptanceRate = computedApplications > 0
      ? Math.round((computedAcceptedApps / computedApplications) * 100)
      : null;

    // 3. Projets réalisés & progression moyenne
    const completedProjectsCount = allProjectsList.filter(
      p => p.stage === 'MATURITE' || p.beneficiary?.status === 'TERMINE' || p.beneficiary?.pathway?.status === 'TERMINE'
    ).length;
    const activeProjectsCount = allProjectsList.filter(
      p => p.beneficiary?.status === 'ACTIF'
        && p.beneficiary?.pathway?.status !== 'TERMINE'
        && p.stage !== 'MATURITE',
    ).length;

    const progressByBeneficiary = new Map<string, number>();
    for (const project of allProjectsList) {
      const progress = project.beneficiary?.pathway?.progress;
      if (project.beneficiary && typeof progress === 'number') {
        progressByBeneficiary.set(project.beneficiary.id, progress);
      }
    }
    const projectsWithProgress = [...progressByBeneficiary.values()];
    const computedAvgProgress = projectsWithProgress.length > 0
      ? Math.round(projectsWithProgress.reduce((a, b) => a + b, 0) / projectsWithProgress.length)
      : null;

    // 4. Jalons validés & heures de mentorat
    const completedMilestones = pathwayStepsStats.find(s => s.status === 'TERMINE')?._count?.id ?? 0;
    const pendingMilestones = pathwayStepsStats
      .filter(s => s.status === 'EN_COURS' || s.status === 'A_FAIRE')
      .reduce((sum, s) => sum + s._count.id, 0);

    const totalMinutesSupported = appointmentsList
      .filter(a => a.status === 'REALISE')
      .reduce((sum, a) => sum + (a.duration || 0), 0);
    const computedHours = Math.round((totalMinutesSupported / 60) * 10) / 10;

    const completedAppointments = appointmentsList.filter(a => a.status === 'REALISE');
    const computedSessions = sessionsList.length;
    const computedAuditLogs = auditLogsList.length;

    const bucketCount = period === '30j' ? 5 : period === '90j' ? 3 : now.getMonth() + 1;
    const bucketDefinitions = period === 'annee'
      ? Array.from({ length: bucketCount }, (_, index) => {
        const bucketStart = new Date(now.getFullYear(), index, 1);
        const nextMonth = new Date(now.getFullYear(), index + 1, 1);
        return {
          start: bucketStart,
          end: index === bucketCount - 1 ? new Date(now.getTime() + 1) : nextMonth,
          label: bucketStart.toLocaleDateString('fr-FR', { month: 'short' }),
        };
      })
      : Array.from({ length: bucketCount }, (_, index) => {
        const duration = now.getTime() - startDate.getTime();
        const bucketStart = new Date(startDate.getTime() + (duration * index) / bucketCount);
        const bucketEnd = index === bucketCount - 1
          ? new Date(now.getTime() + 1)
          : new Date(startDate.getTime() + (duration * (index + 1)) / bucketCount);
        return {
          start: bucketStart,
          end: bucketEnd,
          label: bucketStart.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }),
        };
      });

    const timelineData = bucketDefinitions.map(bucket => {
      const inBucket = (date: Date) => date >= bucket.start && date < bucket.end;
      const beneficiaries = allBeneficiaries.filter(b => inBucket(new Date(b.createdAt))).length;
      const applications = allApplications.filter(a =>
        a.status !== 'BROUILLON' && inBucket(new Date(a.submittedAt || a.createdAt)),
      );
      const projects = allProjectsList.filter(p => inBucket(new Date(p.createdAt))).length;
      const accepted = applications.filter(a => a.status === 'ACCEPTEE').length;
      const sessions = sessionsList.filter(s => inBucket(new Date(s.createdAt))).length;
      return {
        month: bucket.label,
        beneficiaires: beneficiaries,
        candidatures: applications.length,
        validees: accepted,
        connexions: sessions,
        bucket,
        projects,
      };
    });

    const dailyTraffic = timelineData.map(point => {
      const bucketAuditLogs = auditLogsList.filter(l =>
        new Date(l.createdAt) >= point.bucket.start && new Date(l.createdAt) < point.bucket.end,
      ).length;
      return {
        date: point.bucket.start.toISOString().slice(0, 10),
        label: point.bucket.label,
        connexions: point.connexions,
        actions: bucketAuditLogs,
        validations: point.validees,
      };
    });
    const beneficiaryTimeline = timelineData.map(point => ({
      month: point.month,
      beneficiaires: point.beneficiaires,
      candidatures: point.candidatures,
      validees: point.validees,
      connexions: point.connexions,
      projets: point.projects,
    }));

    // Répartition des actions plateforme
    let authCount = 0;
    let beneficiaryCount = 0;
    let pathwayCount = 0;
    let userCount = 0;
    let appointmentsCount = 0;
    let otherCount = 0;

    for (const log of auditLogsList) {
      if (log.action.startsWith('auth.')) {
        authCount++;
      } else if (log.action.startsWith('beneficiary.')) {
        beneficiaryCount++;
      } else if (log.action.startsWith('pathway.')) {
        pathwayCount++;
      } else if (log.action.startsWith('user.')) {
        userCount++;
      } else if (log.action.startsWith('appointment.') || log.action.startsWith('session.')) {
        appointmentsCount++;
      } else {
        otherCount++;
      }
    }

    const actionCategories = [
      { category: 'Connexions & Authentification', count: authCount },
      { category: 'Gestion Dossiers & Bénéficiaires', count: beneficiaryCount },
      { category: 'Parcours & Validation Jalons', count: pathwayCount },
      { category: 'Administration & Équipe', count: userCount },
      { category: 'Rendez-vous & Séances', count: appointmentsCount },
      { category: 'Autres actions', count: otherCount },
    ];

    // Formattage des types de bénéficiaires 100% dynamiques
    const typeLabels: Record<string, string> = {
      PORTEUR_IDEE: "Porteurs d'idée",
      STARTUP: 'Start-ups innovantes',
      ENTREPRISE: 'TPE / PME établies',
    };
    const beneficiariesTypeData = beneficiariesByType.map(t => ({
      type: t.type,
      label: typeLabels[t.type] || t.type,
      count: t._count.id,
      percentage: totalBeneficiaries > 0 ? Math.round((t._count.id / totalBeneficiaries) * 100) : 0,
    }));

    // Formattage des secteurs 100% dynamiques
    const sectorsData = sectorsList
      .map(s => ({
        name: s.name,
        count: s._count.projects,
        percentage: totalProjects > 0 ? Math.round((s._count.projects / totalProjects) * 100) : 0,
      }))
      .filter(s => s.count > 0)
      .sort((a, b) => b.count - a.count);

    // Formattage des stades de projets 100% dynamiques
    const stageLabels: Record<string, string> = {
      IDEE: 'Idéation',
      PROTOTYPE: 'Prototypage & MVP',
      LANCEMENT: 'Lancement Commercial',
      CROISSANCE: 'Croissance / Scale-up',
      MATURITE: 'Maturité & Consolidation',
    };
    const projectsStageData = projectsByStage.map(s => ({
      stage: s.stage,
      label: stageLabels[s.stage] || s.stage,
      count: s._count.id,
      percentage: totalProjects > 0 ? Math.round((s._count.id / totalProjects) * 100) : 0,
    }));

    res.json({
      overview: {
        totalBeneficiaries: computedBeneficiaries,
        growthRate,
        periodSubtitle,
        totalApplications: computedApplications,
        acceptedApplications: computedAcceptedApps,
        underReviewApplications: computedUnderReviewApps,
        rejectedApplications: computedRejectedApps,
        acceptanceRate: computedAcceptanceRate,
        totalProjects: allProjectsList.length,
        completedProjectsCount,
        activeProjectsCount,
        avgProgress: computedAvgProgress,
        completedMilestones,
        pendingMilestones,
        totalSessions: computedSessions,
        totalAuditLogs: computedAuditLogs,
        activeUsersCount,
        totalHoursSupported: computedHours,
        completedAppointmentsCount: completedAppointments.length,
      },
      beneficiaries: {
        byType: beneficiariesTypeData,
        byStatus: beneficiariesByStatus.map(s => ({ status: s.status, count: s._count.id })),
        timeline: beneficiaryTimeline,
        items: allBeneficiaries,
      },
      applications: {
        byStatus: applicationsByStatus.map(s => ({ status: s.status, count: s._count.id })),
        funnel: {
          submitted: computedApplications,
          inReview: computedUnderReviewApps,
          accepted: computedAcceptedApps,
          converted: periodApplications.filter(a => a.beneficiaryId).length,
        },
        items: allApplications,
      },
      projects: {
        byStage: projectsStageData,
        bySector: sectorsData,
        topProjects: allProjectsList.slice(0, 8).map(p => ({
          id: p.id,
          name: p.name,
          beneficiaryName: p.beneficiary ? `${p.beneficiary.firstName} ${p.beneficiary.lastName}` : 'Porteur',
          sector: p.sector?.name || 'Non renseigné',
          stage: stageLabels[p.stage] || p.stage,
          progress: p.beneficiary?.pathway?.progress ?? 0,
          status: p.beneficiary?.status || 'INCONNU',
        })),
        items: allProjectsList.map(p => ({
          id: p.id,
          name: p.name,
          beneficiaryName: p.beneficiary ? `${p.beneficiary.firstName} ${p.beneficiary.lastName}` : 'Porteur',
          beneficiaryEmail: p.beneficiary?.email,
          beneficiaryPhone: p.beneficiary?.phone,
          sector: p.sector?.name || 'Non renseigné',
          stage: stageLabels[p.stage] || p.stage,
          rawStage: p.stage,
          progress: p.beneficiary?.pathway?.progress ?? 0,
          status: p.beneficiary?.status || 'INCONNU',
          updatedAt: p.updatedAt,
        })),
      },
      traffic: {
        dailyTraffic,
        actionCategories,
        recentLogs: recentAuditLogs.map(l => ({
          id: l.id,
          action: l.action,
          userName: l.user ? `${l.user.firstName} ${l.user.lastName}` : 'Système',
          userRole: l.user?.role?.label || 'Agent',
          date: l.createdAt,
        })),
        allLogs: auditLogsList.slice(0, 60).map(l => ({
          id: l.id,
          action: l.action,
          userName: l.user ? `${l.user.firstName} ${l.user.lastName}` : 'Système',
          userRole: l.user?.role?.label || 'Agent',
          date: l.createdAt,
        })),
      },
    });
  } catch (e) {
    next(e);
  }
});

