import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { createAppointmentSchema, idParam, listAppointmentsSchema, updateAppointmentSchema, createSessionSchema } from './appointments.schemas';
import { createAppointment, listAppointments, updateAppointment, submitSession, deleteAppointment } from './appointments.service';
import { runDailyAppointmentReminders, sendManualAppointmentReminder } from './appointments-reminder.service';
import { prisma } from '../../database/prisma';
import { resolvePlanningAgentEmail, sendAppointmentNotificationEmail, sendCoachBriefingEmail } from '../email/email.service';

export const appointmentsRouter = Router();

appointmentsRouter.use(requireAuth, requirePermission('appointments:manage'));

appointmentsRouter.post('/reminders/run', async (req, res, next) => {
  try {
    const force = req.query.force === 'true';
    const result = await runDailyAppointmentReminders(force);
    res.json(result);
  } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/reminder', async (req, res, next) => {
  try {
    const id = idParam.parse(req.params.id);
    const result = await sendManualAppointmentReminder(id);
    res.json(result);
  } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/resend-convocation', async (req, res, next) => {
  try {
    const id = idParam.parse(req.params.id);
    const appt = await prisma.appointment.findUnique({
      where: { id },
      include: {
        beneficiary: {
          include: {
            projects: { select: { name: true } },
            application: { select: { seqNumber: true, status: true } },
          },
        },
        user: true,
      }
    });
    if (!appt || !appt.beneficiary) {
      return res.status(404).json({ success: false, message: 'Rendez-vous introuvable' });
    }
    const locLower = (appt.location || '').toLowerCase();
    const isVideo = locLower.includes('http') || locLower.includes('meet') || locLower.includes('visio');
    const formattedDate = new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date(appt.datetime));

    let targetEmail = (appt.beneficiary.email || '').trim();
    if (targetEmail.toLowerCase().endsWith('@glail.com')) {
      targetEmail = targetEmail.replace(/@glail\.com$/i, '@gmail.com');
      prisma.beneficiary.update({
        where: { id: appt.beneficiary.id },
        data: { email: targetEmail },
      }).catch(() => {});
    }

    const benDocs = await prisma.document.findMany({
      where: { ownerId: appt.beneficiary.id, ownerType: 'BENEFICIARY' },
      select: { title: true, category: true, status: true },
      orderBy: { createdAt: 'desc' },
    }).catch(() => []);

    const seqNum = appt.beneficiary.application?.seqNumber || appt.beneficiary.fileSeq || 1;
    const referenceCode = `IML-2026-${String(seqNum).padStart(4, '0')}`;
    const beneficiaryName = `${appt.beneficiary.firstName} ${appt.beneficiary.lastName}`.trim();
    const coachName = `${appt.user?.firstName || ''} ${appt.user?.lastName || ''}`.trim() || 'Coach IML Digit';
    const companyName = appt.beneficiary.projects?.[0]?.name || undefined;

    let coachEmail = (appt.user?.email || '').trim();
    if (coachEmail.toLowerCase().endsWith('@glail.com')) {
      coachEmail = coachEmail.replace(/@glail\.com$/i, '@gmail.com');
    }

    const hasValidBenEmail = Boolean(targetEmail && targetEmail.includes('@') && !targetEmail.endsWith('.local'));
    const hasValidCoachEmail = Boolean(coachEmail && coachEmail.includes('@') && !coachEmail.endsWith('.local'));

    const schedulingUser = req.auth?.userId
      ? await prisma.user.findUnique({
          where: { id: req.auth.userId },
          select: { firstName: true, lastName: true, email: true },
        }).catch(() => null)
      : null;
    const agentName = schedulingUser
      ? `${schedulingUser.firstName} ${schedulingUser.lastName}`.trim()
      : 'Agent IML Digit';
    const planningAgentEmail = resolvePlanningAgentEmail(schedulingUser?.email);

    const benMailPromise = hasValidBenEmail
      ? sendAppointmentNotificationEmail({
          recipientEmail: targetEmail,
          recipientName: beneficiaryName,
          coachName,
          coachEmail: hasValidCoachEmail ? coachEmail : undefined,
          agentEmail: planningAgentEmail,
          datetime: formattedDate,
          durationMinutes: appt.duration,
          sessionType: isVideo ? 'video' : 'in_person',
          locationOrUrl: appt.location || 'Siège IML Digit - Espace PME, Libreville',
          referenceCode,
          companyName,
          applicationStatus: appt.beneficiary.application?.status || appt.beneficiary.status,
          documents: benDocs,
        }).catch((err: any) => ({
          success: false,
          simulated: false,
          message: err?.message || "Échec d'envoi au bénéficiaire",
        }))
      : Promise.resolve({
          success: false,
          simulated: false,
          message: 'Adresse e-mail du bénéficiaire manquante ou non valide',
        });

    const coachMailPromise = hasValidCoachEmail
      ? sendCoachBriefingEmail({
          coachEmail,
          coachName,
          companyName,
          beneficiaryName,
          appointmentDatetime: formattedDate,
          appointmentLocation: appt.location || (isVideo ? 'Visioconférence' : 'Siège IML Digit - Espace PME, Libreville'),
          beneficiaryPhone: appt.beneficiary.phone || undefined,
          beneficiaryEmail: hasValidBenEmail ? targetEmail : undefined,
          agentName,
          agentEmail: planningAgentEmail,
          objectives: "Entretien d'accompagnement et suivi personnalisé",
        }).catch((err: any) => ({
          success: false,
          simulated: false,
          message: err?.message || "Échec d'envoi au coach",
        }))
      : Promise.resolve({
          success: false,
          simulated: false,
          message: 'Adresse e-mail du coach manquante ou non valide (.local)',
        });

    const [benResult, coachResult] = await Promise.all([benMailPromise, coachMailPromise]);

    const benDelivered = Boolean(benResult.success && !benResult.simulated);
    const coachDelivered = Boolean(coachResult.success && !coachResult.simulated);
    const anySimulated = Boolean(benResult.simulated || coachResult.simulated);
    const overallSuccess = Boolean(benResult.success && coachResult.success);

    let message = '';
    if (anySimulated) {
      message = 'Serveur en mode simulation : configurez SMTP_USER et SMTP_PASS sur Render pour expédier les e-mails réels.';
    } else if (benDelivered && coachDelivered) {
      message = `E-mails envoyés avec succès au bénéficiaire (${targetEmail}) et au coach (${coachEmail}).`;
    } else {
      const benSummary = `Bénéficiaire (${targetEmail || 'manquant'}) : ${benDelivered ? 'envoyé ✓' : (benResult.message || 'échec')}`;
      const coachSummary = `Coach (${coachEmail || 'manquant'}) : ${coachDelivered ? 'envoyé ✓' : (coachResult.message || 'échec')}`;
      message = `${benSummary} | ${coachSummary}`;
    }

    res.json({
      success: overallSuccess,
      simulated: anySimulated,
      message,
      beneficiary: { email: targetEmail, ...benResult },
      coach: { email: coachEmail, ...coachResult },
    });
  } catch (e) { next(e); }
});

appointmentsRouter.get('/', async (req, res, next) => {
  try { res.json({ items: await listAppointments(listAppointmentsSchema.parse(req.query), req.auth!) }); }
  catch (e) { next(e); }
});

appointmentsRouter.post('/', async (req, res, next) => {
  try {
    const appt = await createAppointment(createAppointmentSchema.parse(req.body), req.auth!);
    res.status(201).json({ appointment: appt, receipt: (appt as any).receipt });
  }
  catch (e) { next(e); }
});

appointmentsRouter.patch('/:id', async (req, res, next) => {
  try { res.json({ appointment: await updateAppointment(idParam.parse(req.params.id), updateAppointmentSchema.parse(req.body), req.auth!) }); }
  catch (e) { next(e); }
});

appointmentsRouter.delete('/:id', async (req, res, next) => {
  try { 
    await deleteAppointment(idParam.parse(req.params.id), req.auth!);
    res.json({ success: true, message: 'RDV supprimé avec succès' });
  } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/session', async (req, res, next) => {
  try { res.status(201).json({ session: await submitSession(idParam.parse(req.params.id), createSessionSchema.parse(req.body), req.auth!) }); }
  catch (e) { next(e); }
});
