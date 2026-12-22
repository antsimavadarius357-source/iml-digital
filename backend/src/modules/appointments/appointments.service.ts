import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import type { AuthContext } from '../../middleware/auth';
import type { z } from 'zod';
import type { createAppointmentSchema, updateAppointmentSchema, createSessionSchema, listAppointmentsSchema } from './appointments.schemas';
import { AppError } from '../../middleware/error';
import { sendAppointmentNotificationEmail, sendCoachBriefingEmail, isSmtpConfigured, resolvePlanningAgentEmail, type SendEmailResult } from '../email/email.service';

function scopeWhere(auth: AuthContext): Prisma.AppointmentWhereInput {
  const global = auth.permissions.includes('dashboard:global') || auth.permissions.includes('users:manage');
  if (global) return {};
  // Si ce n'est pas global (ex: coach), on voit ses propres RDV ET les séances programmées pour ses bénéficiaires assignés
  return {
    OR: [
      { userId: auth.userId },
      { beneficiary: { assignments: { some: { userId: auth.userId } } } }
    ]
  };
}

export async function listAppointments(query: z.infer<typeof listAppointmentsSchema>, auth: AuthContext) {
  const where: Prisma.AppointmentWhereInput = {
    AND: [
      scopeWhere(auth),
      query.beneficiaryId ? { beneficiaryId: query.beneficiaryId } : {},
      query.startDate ? { datetime: { gte: query.startDate } } : {},
      query.endDate ? { datetime: { lte: query.endDate } } : {},
    ]
  };

  const items = await prisma.appointment.findMany({
    where,
    orderBy: { datetime: 'desc' },
    include: {
      beneficiary: { 
        select: { 
          id: true, 
          firstName: true, 
          lastName: true, 
          email: true, 
          phone: true, 
          type: true,
          projects: {
            select: { id: true, name: true, stage: true }
          },
          assignments: {
            include: {
              user: {
                select: { id: true, firstName: true, lastName: true, email: true, phone: true }
              }
            }
          }
        } 
      },
      user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      session: true,
    }
  });

  return items;
}

export async function createAppointment(data: z.infer<typeof createAppointmentSchema>, auth: AuthContext) {
  // Déterminer le coach référent désigné pour la séance (ou l'agent connecté par défaut)
  const targetCoachId = data.coachId || auth.userId;

  // Récupérer les informations du coach et de l'agent qui planifie
  const [coachUser, schedulingUser] = await Promise.all([
    prisma.user.findUnique({
      where: { id: targetCoachId },
      select: { id: true, firstName: true, lastName: true, email: true },
    }),
    prisma.user.findUnique({
      where: { id: auth.userId },
      select: { firstName: true, lastName: true, email: true },
    }),
  ]);
  const coachFullName = coachUser ? `${coachUser.firstName} ${coachUser.lastName}` : 'Votre Coach IML Digit';
  const schedulingAgentName = schedulingUser ? `${schedulingUser.firstName} ${schedulingUser.lastName}` : 'Coordination IML Digit';

  // Liste des IDs de bénéficiaires cibles
  const targetBeneficiaryIds: string[] = [];
  if (data.beneficiaryIds && data.beneficiaryIds.length > 0) {
    targetBeneficiaryIds.push(...data.beneficiaryIds);
  } else if (data.beneficiaryId) {
    targetBeneficiaryIds.push(data.beneficiaryId);
  }

  // 1. Toujours vérifier les candidatures, même si un bénéficiaire est déjà associé
  if (data.applicationId) {
    const app = await prisma.application.findUnique({
      where: { id: data.applicationId },
      include: { beneficiary: true },
    });

    if (app) {
      const applicationProject = app.projectData && typeof app.projectData === 'object'
        ? app.projectData as Record<string, any>
        : {};
      if (!['AUTORISE_A_PROGRAMMER', 'VERIFIE_PAR_AGENT'].includes(applicationProject.documentReview?.status)) {
        throw new AppError(409, 'La rencontre ne peut pas être planifiée avant la validation du contrôle documentaire ou sa confirmation manuelle.', 'CONTROLE_DOCUMENTAIRE_REQUIS');
      }
      if (targetBeneficiaryIds.length === 0) {
        if (app.beneficiaryId) {
          targetBeneficiaryIds.push(app.beneficiaryId);
        } else {
          const applicant = (app.applicantData as any) || {};
          const project = (app.projectData as any) || {};
          const email = applicant.email?.trim()?.toLowerCase();

          let targetBen = email ? await prisma.beneficiary.findUnique({ where: { email } }) : null;

          if (!targetBen) {
            targetBen = await prisma.beneficiary.create({
              data: {
                firstName: applicant.firstName?.trim() || 'Porteur',
                lastName: applicant.lastName?.trim() || 'Candidat',
                email: email || null,
                phone: applicant.phone?.trim() || null,
                city: applicant.city?.trim() || 'Libreville',
                type: 'PORTEUR_IDEE',
                status: 'EN_ATTENTE',
                priority: 'NORMALE',
                projects: {
                  create: {
                    name: project.title || 'Projet candidature',
                    description: project.description || null,
                    stage: 'IDEE',
                  },
                },
              },
            });
          }

          await prisma.application.update({
            where: { id: app.id },
            data: { beneficiaryId: targetBen.id },
          });

          targetBeneficiaryIds.push(targetBen.id);
        }
      }
    }
  }

  // 2. Si on a des coordonnées de candidat directes mais pas encore d'ID
  if (targetBeneficiaryIds.length === 0 && (data.candidateEmail || data.candidateName)) {
    const email = data.candidateEmail?.trim()?.toLowerCase();
    let targetBen = email ? await prisma.beneficiary.findUnique({ where: { email } }) : null;

    if (!targetBen && data.candidateName) {
      const parts = data.candidateName.trim().split(' ');
      const firstName = parts[0] || 'Porteur';
      const lastName = parts.slice(1).join(' ') || 'Candidat';

      targetBen = await prisma.beneficiary.create({
        data: {
          firstName,
          lastName,
          email: email || `candidat.${Date.now()}@candidat.local`,
          phone: data.candidatePhone?.trim() || null,
          city: 'Libreville',
          type: 'PORTEUR_IDEE',
          status: 'EN_ATTENTE',
          priority: 'NORMALE',
          projects: {
            create: {
              name: `Projet de ${firstName} ${lastName}`,
              stage: 'IDEE',
            },
          },
        },
      });
    }

    if (targetBen) {
      targetBeneficiaryIds.push(targetBen.id);
    }
  }

  // 3. Secours : si aucun bénéficiaire n'a pu être résolu, rattacher au premier dossier existant
  if (targetBeneficiaryIds.length === 0) {
    const fallback = await prisma.beneficiary.findFirst({ select: { id: true } });
    if (fallback) {
      targetBeneficiaryIds.push(fallback.id);
    }
  }

  if (targetBeneficiaryIds.length === 0) {
    throw new AppError(400, 'Aucun dossier bénéficiaire disponible pour associer le rendez-vous', 'BENEFICIAIRE_MANQUANT');
  }

  // Déterminer le type de format (Visio ou Présentiel) pour les emails
  const locLower = (data.location || '').toLowerCase();
  const isVideo = locLower.includes('http') || locLower.includes('meet') || locLower.includes('visio');
  const sessionType: 'video' | 'in_person' = isVideo ? 'video' : 'in_person';

  const formattedDate = new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(data.datetime));

  // Créer un enregistrement de rendez-vous pour chaque bénéficiaire concerné
  const createdAppointments = [];
  const deliveryStatusByBenId = new Map<string, { isDelivered: boolean; isSimulated: boolean; deliveryError: string | null }>();
  let coachDelivery: { isDelivered: boolean; isSimulated: boolean; deliveryError: string | null } = {
    isDelivered: false,
    isSimulated: false,
    deliveryError: null,
  };

  for (const bId of targetBeneficiaryIds) {
    // 1. Affecter formellement le coach au bénéficiaire pour lui donner accès au dossier et aux documents
    await prisma.assignment.upsert({
      where: {
        beneficiaryId_userId: {
          beneficiaryId: bId,
          userId: targetCoachId,
        }
      },
      create: {
        beneficiaryId: bId,
        userId: targetCoachId,
      },
      update: {},
    }).catch(() => {});

    // 2. Créer l'enregistrement du rendez-vous
    const appt = await prisma.appointment.create({
      data: {
        beneficiaryId: bId,
        datetime: data.datetime,
        duration: data.duration,
        location: data.location,
        userId: targetCoachId, // Le coach désigné reçoit le RDV dans son planning de la plateforme
      },
      include: {
        beneficiary: {
          select: {
            id: true,
            fileSeq: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            status: true,
            projects: { select: { name: true } },
            application: { select: { seqNumber: true, status: true, createdAt: true } },
          },
        },
        user: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    createdAppointments.push(appt);

    // Récupérer les documents du dossier pour les inclure dans le récapitulatif complet de l'e-mail
    const benDocs = await prisma.document.findMany({
      where: { ownerId: bId, ownerType: 'BENEFICIARY' },
      select: { title: true, category: true, status: true },
      orderBy: { createdAt: 'desc' },
    }).catch(() => []);

    const seqNum = appt.beneficiary?.application?.seqNumber || appt.beneficiary?.fileSeq || 1;
    const referenceCode = `IML-2026-${String(seqNum).padStart(4, '0')}`;
    const companyName = appt.beneficiary?.projects?.[0]?.name || undefined;
    const applicationStatus = appt.beneficiary?.application?.status || appt.beneficiary?.status || 'EN_COURS_EXAMEN';

    // 3. Envoi parallèle synchrone des deux e-mails (bénéficiaire + coach désigné)
    const isSmtpReady = isSmtpConfigured();
    const dbBenEmail = (appt.beneficiary?.email || '').trim();
    const hasDbBenEmail = Boolean(dbBenEmail && dbBenEmail.includes('@') && !dbBenEmail.endsWith('.local'));
    let recipientEmail = hasDbBenEmail ? dbBenEmail : (data.candidateEmail || dbBenEmail).trim();
    if (recipientEmail.toLowerCase().endsWith('@glail.com')) {
      recipientEmail = recipientEmail.replace(/@glail\.com$/i, '@gmail.com');
      prisma.beneficiary.update({
        where: { id: bId },
        data: { email: recipientEmail }
      }).catch(() => {});
    }

    let coachEmail = (coachUser?.email || '').trim();
    if (coachEmail.toLowerCase().endsWith('@glail.com')) {
      coachEmail = coachEmail.replace(/@glail\.com$/i, '@gmail.com');
    }

    const hasValidEmail = Boolean(recipientEmail && recipientEmail.includes('@') && !recipientEmail.endsWith('.local'));
    const hasValidCoachEmail = Boolean(coachEmail && coachEmail.includes('@') && !coachEmail.endsWith('.local'));

    let isDelivered = false;
    let isSimulated = !isSmtpReady && hasValidEmail;
    let deliveryError: string | null = !hasValidEmail
      ? 'Adresse e-mail manquante ou non valide'
      : isSimulated
      ? 'Serveur en mode simulation : aucun compte SMTP / Gmail configuré sur Render.'
      : null;

    const beneficiaryDisplayName = `${appt.beneficiary?.firstName || ''} ${appt.beneficiary?.lastName || ''}`.trim() || data.candidateName || 'Bénéficiaire';
    const planningAgentEmail = resolvePlanningAgentEmail(schedulingUser?.email);

    const benMailPromise = hasValidEmail
      ? (() => {
          console.log(`[ENVOI CONVOCATION COMPLÈTE] Déclenchement de l'envoi à ${recipientEmail} (Réf: ${referenceCode})`);
          return sendAppointmentNotificationEmail({
            recipientEmail,
            recipientName: beneficiaryDisplayName,
            coachName: coachFullName,
            coachEmail: coachEmail || undefined,
            agentEmail: planningAgentEmail,
            datetime: formattedDate,
            durationMinutes: data.duration,
            sessionType,
            locationOrUrl: data.location || 'Siège IML Digit - Espace PME, Libreville',
            notes: data.notes,
            referenceCode,
            companyName,
            applicationStatus,
            documents: benDocs,
          }).catch((err: any) => ({
            success: false,
            simulated: false,
            message: err?.message || 'Erreur lors de la remise e-mail au bénéficiaire',
          }));
        })()
      : Promise.resolve({
          success: false,
          simulated: false,
          message: 'Adresse e-mail du bénéficiaire manquante ou non valide',
        });

    const coachMailPromise = hasValidCoachEmail
      ? (() => {
          console.log(`[ENVOI BRIEFING COACH] Déclenchement de l'envoi à ${coachEmail} (Bénéficiaire: ${beneficiaryDisplayName})`);
          return sendCoachBriefingEmail({
            coachEmail,
            coachName: coachFullName,
            companyName,
            beneficiaryName: beneficiaryDisplayName,
            appointmentDatetime: formattedDate,
            appointmentLocation: data.location || (isVideo ? 'Visioconférence' : 'Immeuble Espace PME, Quartier Awendjé, Libreville'),
            beneficiaryPhone: appt.beneficiary?.phone || undefined,
            beneficiaryEmail: hasValidEmail ? recipientEmail : undefined,
            agentName: schedulingAgentName,
            agentEmail: planningAgentEmail,
            objectives: data.notes || "Entretien d'accompagnement et diagnostic initial",
          }).catch((err: any) => ({
            success: false,
            simulated: false,
            message: err?.message || 'Erreur lors de la remise e-mail au coach',
          }));
        })()
      : Promise.resolve({
          success: false,
          simulated: false,
          message: 'Adresse e-mail du coach manquante ou invalide (.local)',
        });

    const [mailRes, coachMailRes] = await Promise.all([benMailPromise, coachMailPromise]);

    if (hasValidEmail) {
      console.log(`[ENVOI CONVOCATION RÉSULTAT] ${recipientEmail}:`, mailRes);
      isDelivered = Boolean(mailRes.success && !mailRes.simulated);
      isSimulated = Boolean(mailRes.simulated);
      deliveryError = !mailRes.success
        ? (mailRes.message || 'Échec lors de la remise SMTP')
        : isSimulated
        ? (mailRes.message || 'Serveur en mode simulation SMTP')
        : null;
    }

    console.log(`[ENVOI BRIEFING COACH RÉSULTAT] ${coachEmail || '(aucun)'}:`, coachMailRes);
    coachDelivery = {
      isDelivered: Boolean(coachMailRes.success && !coachMailRes.simulated),
      isSimulated: Boolean(coachMailRes.simulated),
      deliveryError: coachMailRes.success
        ? (coachMailRes.simulated ? (coachMailRes.message || 'Mode simulation SMTP') : null)
        : (coachMailRes.message || 'Échec lors de la remise SMTP'),
    };

    deliveryStatusByBenId.set(appt.beneficiary.id, { isDelivered, isSimulated, deliveryError });
  }

  // Retourner le premier rendez-vous créé avec l'accusé de réception certifié (double délivrance synchrone)
  const firstAppt = createdAppointments[0];
  if (!firstAppt) {
    throw new AppError(500, 'CREATION_ECHEC', 'Erreur lors de la création du rendez-vous');
  }
  const nowIso = new Date().toISOString();
  const receiptNumber = `AR-IML-${new Date().getFullYear()}-${firstAppt.id.slice(0, 8).toUpperCase()}`;

  return {
    ...firstAppt,
    receipt: {
      receiptNumber,
      issuedAt: nowIso,
      coach: {
        id: coachUser?.id,
        name: coachFullName,
        email: coachUser?.email,
        channel: 'Plateforme IML Digit (Espace Coach & Agenda)',
        platformDelivered: true,
        emailDelivered: coachDelivery.isDelivered,
        emailSimulated: coachDelivery.isSimulated,
        deliveryError: coachDelivery.deliveryError,
        deliveredAt: nowIso,
      },
      beneficiaries: createdAppointments.map(a => {
        const phone = a.beneficiary.phone;
        const benName = `${a.beneficiary.firstName} ${a.beneficiary.lastName}`.trim();
        const dateStr = new Date(data.datetime).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
        const timeStr = new Date(data.datetime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const isVid = data.location && (data.location.includes('http') || data.location.toLowerCase().includes('visio'));
        const waMsg = `Bonjour ${benName},\nVotre séance d'accompagnement IML Digit avec votre coach ${coachFullName} est confirmée :\n📅 Date : ${dateStr} à ${timeStr} (${data.duration} min)\n📍 ${isVid ? 'Lien visio' : 'Lieu'} : ${data.location || 'Siège IML Digit, Libreville'}\n${data.notes ? `🎯 Objectif : ${data.notes}\n` : ''}\nPlateforme IML Digit`;
        
        let whatsAppUrl = null;
        if (phone) {
          let clean = phone.replace(/[^0-9+]/g, '');
          if (clean.startsWith('0')) {
            clean = '241' + clean.slice(1);
          } else if (!clean.startsWith('+') && !clean.startsWith('241') && clean.length <= 8) {
            clean = '241' + clean;
          }
          clean = clean.replace('+', '');
          whatsAppUrl = `https://wa.me/${clean}?text=${encodeURIComponent(waMsg)}`;
        }

        const benDelivery = deliveryStatusByBenId.get(a.beneficiary.id) || { isDelivered: false, isSimulated: false, deliveryError: null };

        return {
          id: a.beneficiary.id,
          name: benName,
          email: a.beneficiary.email,
          phone: a.beneficiary.phone,
          emailDelivered: benDelivery.isDelivered,
          emailSimulated: benDelivery.isSimulated,
          deliveryError: benDelivery.deliveryError,
          whatsAppUrl,
          deliveredAt: nowIso,
        };
      }),
      sessionType,
      locationOrUrl: data.location || 'Siège IML Digit',
      datetime: data.datetime,
      duration: data.duration,
      notes: data.notes,
    }
  };
}

export async function updateAppointment(id: string, data: z.infer<typeof updateAppointmentSchema>, auth: AuthContext) {
  const rdv = await prisma.appointment.findFirst({ where: { id, ...scopeWhere(auth) } });
  if (!rdv) throw new AppError(404, 'NON_TROUVE', 'RDV introuvable ou accès refusé');

  return prisma.appointment.update({
    where: { id },
    data,
  });
}

export async function deleteAppointment(id: string, auth: AuthContext) {
  const rdv = await prisma.appointment.findFirst({ where: { id, ...scopeWhere(auth) } });
  if (!rdv) throw new AppError(404, 'NON_TROUVE', 'RDV introuvable ou accès refusé');

  return prisma.appointment.delete({
    where: { id },
  });
}

export async function submitSession(appointmentId: string, data: z.infer<typeof createSessionSchema>, auth: AuthContext) {
  const rdv = await prisma.appointment.findFirst({ where: { id: appointmentId, ...scopeWhere(auth) }, include: { session: true } });
  if (!rdv) throw new AppError(404, 'NON_TROUVE', 'RDV introuvable ou accès refusé');
  if (rdv.session) throw new AppError(400, 'SESSION_EXISTE', 'Un compte rendu existe déjà pour ce RDV');

  // Met à jour le RDV en REALISE et crée la session
  return prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: 'REALISE' }
    });

    return tx.serviceSession.create({
      data: {
        appointmentId,
        ...data
      }
    });
  });
}
