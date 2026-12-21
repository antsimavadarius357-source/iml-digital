import nodemailer from 'nodemailer';

export interface SendEmailResult {
  success: boolean;
  simulated?: boolean;
  message?: string;
  messageId?: string;
  accepted?: string[];
  rejected?: string[];
  smtpResponse?: string;
  smtpHost?: string;
  from?: string;
}

const VERCEL_RELAY_URL = process.env.EMAIL_RELAY_URL || 'https://iml-digital.vercel.app/api/send-email';
const VERCEL_RELAY_SECRET = 'iml-digit-vercel-smtp-relay-2026-sec';

export const PLANNING_AGENT_EMAIL = (
  process.env.PLANNING_AGENT_EMAIL ||
  process.env.ADMIN_EMAIL ||
  'imlgabon2@gmail.com'
).trim().toLowerCase();

export function resolvePlanningAgentEmail(email?: string | null): string {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@') || clean.endsWith('@imldigit.com') || clean.endsWith('.local')) {
    return PLANNING_AGENT_EMAIL;
  }
  return clean;
}

function getAppBaseUrl(): string {
  const raw = (process.env.FRONTEND_URL || process.env.APP_URL || 'https://iml-digital.vercel.app').trim().replace(/\/+$/, '');
  if (raw.includes('localhost')) {
    return 'https://iml-digital.vercel.app';
  }
  return raw;
}

// Configuration du transporteur Nodemailer (secours local)
function getTransporter() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const rawPass = process.env.SMTP_PASS || process.env.GMAIL_PASS || '';
  const pass = rawPass.trim().replace(/\s+/g, '');

  if (!user || !pass) {
    return null;
  }

  if (process.env.SMTP_SERVICE === 'gmail' || user.endsWith('@gmail.com') || host.includes('gmail')) {
    return nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }

  return null;
}

function getSender(label: string = 'IML Digit'): string {
  const cleanLabel = label.replace(/"/g, '');
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  if (user) {
    return `"${cleanLabel}" <${user}>`;
  }
  if (process.env.SMTP_FROM) return process.env.SMTP_FROM;
  return `"${cleanLabel}" <no-reply@imldigit.com>`;
}

export function isBrevoConfigured(): boolean {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  return Boolean(apiKey && senderEmail);
}

export function isSmtpConfigured(): boolean {
  if (isBrevoConfigured()) return true;
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const rawPass = process.env.SMTP_PASS || process.env.GMAIL_PASS || '';
  return Boolean(user && rawPass.trim());
}

export function getSmtpInfo() {
  if (isBrevoConfigured()) {
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
    const maskedSender = senderEmail ? senderEmail.replace(/^(.)(.*)(@.*)$/, (_, a, _b, c) => `${a}***${c}`) : null;
    return {
      isConfigured: true,
      mode: 'real',
      host: 'api.brevo.com (HTTPS)',
      port: 443,
      user: maskedSender,
      from: `"IML Digit" <${senderEmail}>`,
      relay: 'https://api.brevo.com/v3/smtp/email',
    };
  }
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const rawPass = process.env.SMTP_PASS || process.env.GMAIL_PASS || '';
  const isConfigured = Boolean(user && rawPass.trim());
  const maskedUser = user ? user.replace(/^(.)(.*)(@.*)$/, (_, a, _b, c) => `${a}***${c}`) : null;
  const host = (process.env.SMTP_HOST || '').trim() || (user.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : 'non défini');
  const port = Number(process.env.SMTP_PORT) || 465;
  return {
    isConfigured,
    mode: isConfigured ? 'real' : 'simulation',
    host,
    port,
    user: maskedUser,
    from: user ? `"IML Digit" <${user}>` : (process.env.SMTP_FROM || 'IML Digit <no-reply@imldigit.com>'),
    relay: VERCEL_RELAY_URL,
  };
}

/**
 * Envoi centralisé d'e-mail :
 * 0) Utilise l'API HTTPS Brevo si BREVO_API_KEY est configurée (délivrance SPF/DKIM/DMARC).
 * 1) Passe par le relais HTTPS Vercel (port 443) pour contourner le blocage des ports SMTP 465/587 sur Render Free Tier.
 * 2) Repli sur Nodemailer direct en cas d'exécution locale hors-ligne.
 */
async function deliverMail(opts: {
  fromLabel?: string;
  replyTo?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<SendEmailResult> {
  const fromLabel = opts.fromLabel || 'IML Digit';

  if (isBrevoConfigured()) {
    const brevoKey = (process.env.BREVO_API_KEY || '').trim();
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'api-key': brevoKey,
        },
        body: JSON.stringify({
          sender: { name: fromLabel, email: senderEmail },
          replyTo: { email: opts.replyTo || senderEmail },
          to: [{ email: opts.to }],
          subject: opts.subject,
          htmlContent: opts.html,
          textContent: opts.text,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const json: any = await brevoRes.json().catch(() => ({}));
      if (brevoRes.ok) {
        console.log(`[EMAIL BREVO HTTPS OK] Expédié avec succès à ${opts.to} (${opts.subject})`);
        return {
          success: true,
          simulated: false,
          messageId: json?.messageId,
          accepted: [opts.to],
          rejected: [],
          smtpResponse: '201 Created (Brevo HTTPS API)',
          smtpHost: 'api.brevo.com',
          from: senderEmail,
          message: `E-mail expédié via Brevo à ${opts.to}`,
        };
      }
      const errMsg = json?.message || `Brevo HTTP ${brevoRes.status}`;
      console.error(`[EMAIL BREVO ERROR] ${opts.to}:`, errMsg);
      return {
        success: false,
        simulated: false,
        smtpHost: 'api.brevo.com',
        from: senderEmail,
        message: errMsg,
      };
    } catch (brevoErr: any) {
      const msg = brevoErr?.message || 'Erreur réseau lors de l’appel à l’API Brevo';
      console.error(`[EMAIL BREVO NETWORK ERROR] ${opts.to}:`, msg);
      return {
        success: false,
        simulated: false,
        smtpHost: 'api.brevo.com',
        from: senderEmail,
        message: msg,
      };
    }
  }

  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const rawPass = process.env.SMTP_PASS || process.env.GMAIL_PASS || '';
  const pass = rawPass.trim().replace(/\s+/g, '');

  if (!user || !pass) {
    return {
      success: true,
      simulated: true,
      message: "Serveur SMTP non configuré (mode simulation).",
    };
  }

  const sender = getSender(fromLabel);
  const rawHost = (process.env.SMTP_HOST || '').trim() || 'smtp.gmail.com';
  const isGmail = rawHost.toLowerCase().includes('gmail.com') || user.toLowerCase().endsWith('@gmail.com');
  const relayPort = isGmail ? 465 : (Number(process.env.SMTP_PORT) || 465);

  // 1. Tentative prioritaire via le Relais HTTPS Vercel (port 443 jamais bloqué par Render)
  let lastRelayError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const relayRes = await fetch(VERCEL_RELAY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-iml-relay-secret': VERCEL_RELAY_SECRET,
        },
        body: JSON.stringify({
          smtpUser: user,
          smtpPass: pass,
          smtpHost: rawHost,
          smtpPort: relayPort,
          fromLabel,
          replyTo: opts.replyTo || user,
          from: sender,
          to: opts.to,
          subject: opts.subject,
          text: opts.text,
          html: opts.html,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const rawText = await relayRes.text().catch(() => '');
      let parsed: any = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }
      const relayMsg = parsed?.message || parsed?.error || rawText || `HTTP ${relayRes.status}`;

      if (relayRes.ok && parsed && parsed.success) {
        console.log(`[EMAIL RELAIS HTTPS VERCEL OK] Expédié avec succès à ${opts.to} (${opts.subject})`);
        return {
          success: true,
          simulated: false,
          messageId: parsed.messageId,
          accepted: parsed.accepted,
          rejected: parsed.rejected,
          smtpResponse: parsed.smtpResponse,
          smtpHost: parsed.smtpHost,
          from: parsed.from,
          message: parsed.message || `E-mail expédié avec succès à ${opts.to}`,
        };
      }

      lastRelayError = relayMsg;
      console.warn(`[EMAIL RELAIS HTTPS AVERTISSEMENT] Tentative ${attempt}/2 HTTP ${relayRes.status}: ${relayMsg}`);

      // Ne jamais masquer une vraie erreur client/SMTP (ex: 535 BadCredentials, 550, Identifiants manquants) derrière un timeout SMTP direct
      const isExplicitSmtpOrClientError =
        (relayRes.status >= 400 && relayRes.status < 500 && relayRes.status !== 429) ||
        /SMTP Error|Identifiants SMTP|Destinataire refusé|535|550|Invalid|BadCredentials/i.test(relayMsg);

      if (isExplicitSmtpOrClientError) {
        return {
          success: false,
          simulated: false,
          accepted: parsed?.accepted,
          rejected: parsed?.rejected,
          smtpResponse: parsed?.smtpResponse,
          smtpHost: parsed?.smtpHost,
          from: parsed?.from,
          message: relayMsg,
        };
      }

      const isTransientStatus = relayRes.status === 429 || relayRes.status === 502 || relayRes.status === 503 || relayRes.status === 504;
      if (isTransientStatus && attempt === 1) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      break;
    } catch (relayErr: any) {
      lastRelayError = relayErr?.message || 'Erreur réseau vers le relais HTTPS Vercel';
      console.warn(`[EMAIL RELAIS HTTPS FALLBACK] Tentative ${attempt}/2:`, lastRelayError);
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
    }
  }

  // 2. Secours : connexion SMTP directe (utile en développement local)
  const transporter = getTransporter();
  if (!transporter) {
    return {
      success: false,
      simulated: true,
      message: lastRelayError || 'Transporteur SMTP indisponible',
    };
  }

  try {
    const info = await transporter.sendMail({
      from: sender,
      replyTo: opts.replyTo || user,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    console.log(`[EMAIL SMTP DIRECT OK] Expédié avec succès à ${opts.to}`);
    return {
      success: true,
      simulated: false,
      messageId: info.messageId,
      accepted: Array.isArray(info.accepted) ? info.accepted.map(String) : undefined,
      rejected: Array.isArray(info.rejected) ? info.rejected.map(String) : undefined,
      smtpResponse: info.response,
      smtpHost: rawHost,
      from: user,
      message: `E-mail expédié avec succès à ${opts.to}`,
    };
  } catch (err: any) {
    console.error(`[ERREUR ENVOI EMAIL] Échec à ${opts.to}:`, err?.message);
    const directMsg = err?.message || "Erreur lors de l'envoi de l'e-mail";
    return {
      success: false,
      simulated: false,
      message: lastRelayError ? `Relais HTTPS: ${lastRelayError} | SMTP direct: ${directMsg}` : directMsg,
    };
  }
}

function wrapCleanEmailHtml(bodyHtml: string): string {
  return `<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.65; color: #1e293b; max-width: 600px;">${bodyHtml}<p style="margin-top: 24px; color: #475569;">Cordialement,<br/><strong>Coordination IML Digit</strong><br/>Incubateur Multisectoriel de Libreville</p></div>`;
}

function escapeEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] || char);
}

export async function sendTestEmail(toEmail: string): Promise<SendEmailResult> {
  if (!isSmtpConfigured()) {
    return {
      success: false,
      simulated: true,
      message: "Serveur SMTP non configuré. Renseignez GMAIL_USER et GMAIL_PASS sur Render pour activer l'envoi réel.",
    };
  }

  return deliverMail({
    fromLabel: 'IML Digit',
    to: toEmail,
    subject: 'Test de messagerie IML Digit',
    text: `Bonjour,\n\nLa messagerie de la plateforme IML Digit est bien configurée.\nLes convocations, validations de documents et décisions d'admission sont expédiées automatiquement aux bénéficiaires et aux coachs.\n\nCordialement,\nCoordination IML Digit`,
    html: wrapCleanEmailHtml(`
      <p>Bonjour,</p>
      <p>La messagerie de la plateforme IML Digit est bien configurée.</p>
      <p>Les convocations d'entretien, validations de documents et suivis de dossier seront désormais transmis automatiquement aux bénéficiaires et aux coachs.</p>
    `),
  });
}

export function extractVideoUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(/(https?:\/\/[^\s\]>"')]+)/i);
  return match && match[1] ? match[1].trim() : null;
}

/**
 * Envoie un code OTP à 6 chiffres par email
 */
export async function sendOtpEmail(toEmail: string, code: string): Promise<SendEmailResult> {
  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL OTP] Destinataire: ${toEmail} | Code: ${code}`);
    return {
      success: true,
      simulated: true,
      message: 'SMTP non configuré dans .env : code simulé en console.',
    };
  }

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour,</p>
    <p>Voici votre code de connexion à 6 chiffres pour accéder à votre espace sur IML Digit :</p>
    <p style="font-size: 24px; font-weight: bold; letter-spacing: 6px; color: #0f172a; margin: 16px 0;">${code}</p>
    <p>Ce code est valable pendant <strong>10 minutes</strong>. Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.</p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    to: toEmail,
    subject: `${code} est votre code de vérification IML Digit`,
    text: `Votre code de vérification IML Digit est : ${code}. Il expire dans 10 minutes.`,
    html: htmlContent,
  });
}

export interface CoachBriefingData {
  coachEmail: string;
  coachName: string;
  beneficiaryName: string;
  companyName?: string;
  sectorName?: string;
  projectStage?: string;
  objectives?: string;
  beneficiaryPhone?: string;
  beneficiaryEmail?: string;
  agentName: string;
  agentEmail?: string;
  appointmentDatetime?: string;
  appointmentLocation?: string;
}

/**
 * Envoie un dossier de cadrage/briefing complet à un coach ou expert externe
 */
export async function sendCoachBriefingEmail(data: CoachBriefingData): Promise<SendEmailResult> {
  const subject = `Accompagnement IML Digit - ${data.companyName || data.beneficiaryName}`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL MISSION COACH] Destinataire: ${data.coachEmail} | Sujet: ${subject}`);
    return {
      success: true,
      simulated: true,
      message: 'SMTP non configuré : briefing coach simulé avec succès.',
    };
  }

  const loginUrl = `${getAppBaseUrl()}/connexion-coach?email=${encodeURIComponent(data.coachEmail)}`;
  const extractedVideo = extractVideoUrl(data.appointmentLocation);
  const safeAgentEmail = resolvePlanningAgentEmail(data.agentEmail);

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${data.coachName}</strong>,</p>
    <p>Vous avez été désigné(e) par la coordination IML Digit pour accompagner le projet suivant :</p>
    <ul style="padding-left: 18px; margin: 14px 0;">
      <li><strong>Structure / Entreprise :</strong> ${data.companyName || data.beneficiaryName}</li>
      <li><strong>Porteur de projet :</strong> ${data.beneficiaryName}</li>
      ${data.sectorName ? `<li><strong>Secteur d'activité :</strong> ${data.sectorName}</li>` : ''}
      ${data.projectStage ? `<li><strong>Stade d'avancement :</strong> ${data.projectStage}</li>` : ''}
      ${data.beneficiaryPhone || data.beneficiaryEmail ? `<li><strong>Contact bénéficiaire :</strong> ${data.beneficiaryPhone || ''} ${data.beneficiaryEmail ? `(${data.beneficiaryEmail})` : ''}</li>` : ''}
    </ul>
    ${data.objectives ? `<p><strong>Objectifs et besoins prioritaires :</strong><br/>${data.objectives}</p>` : ''}
    ${data.appointmentDatetime ? `
      <p>
        <strong>Séance planifiée :</strong> ${data.appointmentDatetime}<br/>
        ${extractedVideo
          ? `<strong>Lien visioconférence :</strong> <a href="${extractedVideo}">${extractedVideo}</a><br/><span style="color:#475569; font-size:13px;">Compatible iPhone (Safari), Android et ordinateur sans application à installer.</span>`
          : `<strong>Lieu :</strong> ${data.appointmentLocation || 'Siège IML Digit - Espace PME, Libreville'}`
        }
      </p>
    ` : ''}
    <p>Votre conseiller référent IML est <strong>${data.agentName}</strong> (<a href="mailto:${safeAgentEmail}">${safeAgentEmail}</a>).</p>
    <p>Accéder à votre espace Coach (connexion sécurisée par code à 6 chiffres envoyé par e-mail) : <a href="${loginUrl}">${loginUrl}</a></p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    replyTo: safeAgentEmail,
    to: data.coachEmail,
    subject,
    text: `Bonjour ${data.coachName},\n\nVous avez été désigné pour accompagner ${data.companyName || data.beneficiaryName}.\nSéance: ${data.appointmentDatetime || 'À planifier'}\n${extractedVideo ? `Lien vidéo direct: ${extractedVideo}\n` : `Lieu: ${data.appointmentLocation || 'Siège IML Digit'}\n`}Objectifs: ${data.objectives || 'Non renseignés'}\nRéférent: ${data.agentName} (${safeAgentEmail})\n\nAccéder à votre espace Coach (connexion par code e-mail) : ${loginUrl}\n\nÉquipe IML Digit`,
    html: htmlContent,
  });
}

export interface UserAccessEmailData {
  email: string;
  firstName: string;
  lastName: string;
  roleLabel?: string;
  temporaryPassword: string;
  isReset?: boolean;
}

/**
 * Envoie un e-mail officiel d'activation ou de réinitialisation d'accès.
 * - Pour un Coach : lien direct vers /connexion-coach?email=... (connexion par code à 6 chiffres).
 * - Pour un Agent / Direction : lien vers /connexion avec identifiant + mot de passe provisoire.
 */
export async function sendUserAccessEmail(data: UserAccessEmailData): Promise<SendEmailResult> {
  const roleDisplay = data.roleLabel || 'Coach';
  const isCoach = !data.roleLabel || /coach/i.test(data.roleLabel);
  const subject = data.isReset
    ? 'Accès mis à jour sur votre espace IML Digit'
    : `Accès à votre espace ${roleDisplay} IML Digit`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL ACCÈS UTILISATEUR] Destinataire: ${data.email} | Sujet: ${subject}`);
    return {
      success: true,
      simulated: true,
      message: 'SMTP non configuré : e-mail d\'accès simulé avec succès.',
    };
  }

  const fullName = `${data.firstName} ${data.lastName}`.trim();

  if (isCoach) {
    const loginUrl = `${getAppBaseUrl()}/connexion-coach?email=${encodeURIComponent(data.email)}`;
    const htmlContent = wrapCleanEmailHtml(`
      <p>Bonjour <strong>${fullName}</strong>,</p>
      <p>
        ${data.isReset
          ? `Vos accès à la plateforme IML Digit (${roleDisplay}) viennent d'être actualisés par la coordination.`
          : `Votre compte ${roleDisplay} sur la plateforme IML Digit vient d'être enregistré par la coordination de l'Incubateur Multisectoriel de Libreville.`
        }
      </p>
      <ul style="padding-left: 18px; margin: 14px 0;">
        <li><strong>Adresse e-mail autorisée :</strong> ${data.email}</li>
        <li><strong>Mode de connexion :</strong> Code unique à 6 chiffres envoyé directement sur votre boîte e-mail (aucun mot de passe à retenir)</li>
      </ul>
      <p>Accéder à votre espace Coach : <a href="${loginUrl}">${loginUrl}</a></p>
    `);

    return deliverMail({
      fromLabel: 'IML Digit',
      to: data.email,
      subject,
      text: `Bonjour ${fullName},\n\n${data.isReset ? `Vos accès IML Digit (${roleDisplay}) ont été mis à jour.` : `Votre compte ${roleDisplay} sur la plateforme IML Digit vient d'être enregistré.`}\n\nAdresse e-mail autorisée : ${data.email}\nConnexion sécurisée par code unique à 6 chiffres envoyé par e-mail (aucun mot de passe à retenir).\n\nAccéder à votre espace Coach : ${loginUrl}\n\nL'équipe IML Digit`,
      html: htmlContent,
    });
  }

  const loginUrl = `${getAppBaseUrl()}/connexion`;
  const safePassword = data.temporaryPassword
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${fullName}</strong>,</p>
    <p>
      ${data.isReset
        ? 'La coordination IML Digit vient de réinitialiser votre mot de passe temporaire afin de vous permettre d\'accéder à votre espace.'
        : `Votre compte ${roleDisplay} sur la plateforme IML Digit vient d'être préparé par la coordination de l'Incubateur Multisectoriel de Libreville.`
      }
    </p>
    <ul style="padding-left: 18px; margin: 14px 0;">
      <li><strong>Adresse e-mail (identifiant) :</strong> ${data.email}</li>
      <li><strong>Mot de passe provisoire :</strong> <code>${safePassword}</code></li>
    </ul>
    <p>Ce mot de passe est provisoire : dès votre première connexion, il vous sera demandé de choisir votre propre mot de passe personnel (minimum 12 caractères).</p>
    <p>Connexion à la plateforme : <a href="${loginUrl}">${loginUrl}</a></p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.email,
    subject,
    text: `Bonjour ${fullName},\n\n${data.isReset ? 'Vos accès IML Digit ont été réinitialisés.' : `Votre espace ${roleDisplay} IML Digit a été créé.`}\n\nIdentifiant (e-mail) : ${data.email}\nMot de passe temporaire : ${data.temporaryPassword}\n\nPour des raisons de sécurité, vous devrez choisir votre mot de passe personnel dès votre première connexion.\nConnexion : ${loginUrl}\n\nL'équipe IML Digit`,
    html: htmlContent,
  });
}

export async function sendBeneficiaryWelcomeEmail(data: {
  recipientEmail: string;
  recipientName: string;
  projectName?: string;
  referenceCode?: string;
}): Promise<SendEmailResult> {
  const refBadge = data.referenceCode ? ` (${data.referenceCode})` : '';
  const subject = `Bienvenue chez IML Digit${refBadge} - Confirmation de votre dossier bénéficiaire`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL BIENVENUE BÉNÉFICIAIRE] Destinataire: ${data.recipientEmail} | Sujet: ${subject}`);
    return {
      success: true,
      simulated: true,
      message: 'SMTP non configuré : e-mail de bienvenue simulé.',
    };
  }

  const appBase = getAppBaseUrl();
  const trackUrl = `${appBase}/suivi?code=${encodeURIComponent(data.referenceCode || data.recipientEmail)}`;

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${data.recipientName}</strong>,</p>
    <p>Votre dossier bénéficiaire vient d'être enregistré par la coordination de l'Incubateur Multisectoriel de Libreville (IML Digit).</p>
    <ul style="padding-left: 18px; margin: 14px 0;">
      ${data.referenceCode ? `<li><strong>N° de dossier :</strong> ${data.referenceCode}</li>` : ''}
      ${data.projectName ? `<li><strong>Projet / Structure :</strong> ${data.projectName}</li>` : ''}
      <li><strong>E-mail de suivi :</strong> ${data.recipientEmail}</li>
    </ul>
    <p>Vous recevrez prochainement vos convocations d'entretien et le suivi de votre accompagnement à cette adresse.</p>
    <p>Suivre mon dossier en ligne : <a href="${trackUrl}">${trackUrl}</a></p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: `Bonjour ${data.recipientName},\n\nVotre dossier bénéficiaire IML Digit est enregistré${data.referenceCode ? ` (Réf: ${data.referenceCode})` : ''}.${data.projectName ? `\nProjet : ${data.projectName}` : ''}\n\nSuivi en ligne : ${trackUrl}\n\nL'équipe IML Digit`,
    html: htmlContent,
  });
}

export interface AppointmentNotificationData {
  recipientEmail: string;
  recipientName: string;
  coachName: string;
  coachEmail?: string;
  agentEmail?: string;
  datetime: string;
  durationMinutes: number;
  sessionType: 'video' | 'in_person';
  locationOrUrl: string;
  videoUrl?: string;
  notes?: string;
  referenceCode?: string;
  companyName?: string;
  applicationStatus?: string;
  documents?: Array<{ title: string; category?: string; status?: string }>;
}

/**
 * Envoie au bénéficiaire l'E-mail Officiel Complet de A à Z :
 * - Statut d'admission & N° de dossier
 * - État des documents déposés
 * - Convocation au rendez-vous d'entretien
 * - Lien vidéo direct cliquable en 1 clic (si en ligne) OU Adresse physique & pièces à fournir (si sur place)
 */
export async function sendAppointmentNotificationEmail(data: AppointmentNotificationData): Promise<SendEmailResult> {
  const isVideo = data.sessionType === 'video' || Boolean(extractVideoUrl(data.locationOrUrl)) || Boolean(data.videoUrl);
  const extractedUrl = data.videoUrl || extractVideoUrl(data.locationOrUrl);
  const safeRef = (data.referenceCode || 'Session').replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
  const effectiveVideoUrl = isVideo
    ? (extractedUrl || `${getAppBaseUrl()}/visio/iml-${safeRef}`)
    : null;

  // Nettoyer l'affichage du lieu présentiel (enlever la note si elle a été concaténée avec " - ")
  let cleanInPersonLocation = (data.locationOrUrl || 'Siège IML Digit - Immeuble Espace PME, Quartier Awendjé, Libreville, Gabon').trim();
  if (!isVideo && data.notes && cleanInPersonLocation.endsWith(` - ${data.notes}`)) {
    cleanInPersonLocation = cleanInPersonLocation.slice(0, -(` - ${data.notes}`.length)).trim();
  }

  const refBadge = data.referenceCode ? ` (${data.referenceCode})` : '';
  const subject = isVideo
    ? `Convocation IML Digit${refBadge} - Entretien vidéo (${data.datetime})`
    : `Convocation IML Digit${refBadge} - Entretien sur place (${data.datetime})`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL CONVOCATION COMPLÈTE] Destinataire: ${data.recipientEmail} | Format: ${isVideo ? 'VISIO' : 'SUR PLACE'} | Lien/Lieu: ${effectiveVideoUrl || cleanInPersonLocation}`);
    return { success: true, simulated: true };
  }

  const appBase = getAppBaseUrl();
  const trackUrl = data.referenceCode
    ? `${appBase}/suivi?code=${encodeURIComponent(data.referenceCode)}`
    : `${appBase}/suivi?code=${encodeURIComponent(data.recipientEmail)}`;

  const statusLabel =
    data.applicationStatus === 'ACCEPTEE' || data.applicationStatus === 'ACTIF'
      ? 'Dossier admis en programme d’accompagnement'
      : 'Dossier enregistré — Entretien d’évaluation et cadrage';

  const docsListHtml =
    data.documents && data.documents.length > 0
      ? data.documents
          .map((d) => {
            const isVal = d.status === 'VALIDE';
            const badge = isVal ? 'Validé' : 'Reçu / En revue';
            return `<li style="margin-bottom:4px;"><strong>${d.title}</strong>${d.category ? ` (${d.category})` : ''} — ${badge}</li>`;
          })
          .join('')
      : `<li>Dossier administratif et fiche projet enregistrés auprès de la coordination IML Digit — Enregistré</li>`;

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${data.recipientName}</strong>,</p>
    <p>Vous trouverez ci-dessous la convocation à votre entretien d'accompagnement IML Digit ainsi que le récapitulatif de votre dossier.</p>

    <p><strong>1. Détails de l'entretien (${isVideo ? 'Visioconférence en ligne' : 'Entretien sur place'}) :</strong></p>
    <ul style="padding-left: 18px; margin: 10px 0;">
      <li><strong>Date et heure :</strong> ${data.datetime} (${data.durationMinutes} min)</li>
      <li><strong>Coach / Expert référent :</strong> ${data.coachName}${data.coachEmail ? ` (${data.coachEmail})` : ''}</li>
      ${isVideo
        ? `<li><strong>Lien direct visioconférence :</strong> <a href="${effectiveVideoUrl}">${effectiveVideoUrl}</a><br/><span style="color:#475569; font-size:13px;">Compatible iPhone (Safari), Android et ordinateur sans application ni mot de passe requis.</span></li>`
        : `<li><strong>Lieu exact :</strong> ${cleanInPersonLocation}</li>`
      }
      ${data.notes ? `<li><strong>Objectifs et ordre du jour :</strong> ${data.notes}</li>` : ''}
    </ul>

    ${!isVideo ? `
      <p><strong>Pièces à présenter le jour du rendez-vous :</strong></p>
      <ul style="padding-left: 18px; margin: 8px 0;">
        <li>Votre pièce d'identité en cours de validité</li>
        <li>Vos documents de projet (Business Plan, présentation ou statuts si disponibles)</li>
        <li>Cette convocation (sur téléphone ou imprimée)</li>
      </ul>
    ` : ''}

    <p><strong>2. État de votre dossier et pièces déposées :</strong></p>
    <ul style="padding-left: 18px; margin: 10px 0;">
      ${data.referenceCode ? `<li><strong>N° de dossier :</strong> ${data.referenceCode}</li>` : ''}
      ${data.companyName ? `<li><strong>Projet / Structure :</strong> ${data.companyName}</li>` : ''}
      <li><strong>Statut du dossier :</strong> ${statusLabel}</li>
    </ul>
    <p><strong>Pièces rattachées :</strong></p>
    <ul style="padding-left: 18px; margin: 8px 0;">
      ${docsListHtml}
    </ul>

    <p>Consulter l'avancement de votre dossier en ligne : <a href="${trackUrl}">${trackUrl}</a></p>
    <p style="font-size:13px; color:#475569;">En cas d'empêchement, répondez simplement à cet e-mail ou écrivez à <a href="mailto:${resolvePlanningAgentEmail(data.agentEmail)}">${resolvePlanningAgentEmail(data.agentEmail)}</a>.</p>
  `);

  const replyEmail = resolvePlanningAgentEmail(data.agentEmail);

  const plainText = [
    `Bonjour ${data.recipientName},`,
    ``,
    `Voici la convocation officielle et le récapitulatif complet de votre dossier IML Digit :`,
    data.referenceCode ? `- N° de Dossier : ${data.referenceCode}` : '',
    data.companyName ? `- Projet / Structure : ${data.companyName}` : '',
    `- Statut : ${statusLabel}`,
    `- Date & Heure de l'entretien : ${data.datetime} (${data.durationMinutes} min)`,
    `- Coach référent : ${data.coachName}`,
    isVideo
      ? `- ENTRETIEN VIDÉO EN LIGNE — Cliquez sur ce lien direct à l'heure du RDV : ${effectiveVideoUrl}`
      : `- ENTRETIEN SUR PLACE — Lieu : ${cleanInPersonLocation}`,
    data.notes ? `- Objectifs de la séance : ${data.notes}` : '',
    ``,
    `Suivi en ligne de votre dossier : ${trackUrl}`,
    `Contact planification : ${replyEmail}`,
    ``,
    `Équipe IML Digit`,
  ].filter(Boolean).join('\n');

  return deliverMail({
    fromLabel: 'IML Digit',
    replyTo: replyEmail,
    to: data.recipientEmail,
    subject,
    text: plainText,
    html: htmlContent,
  });
}

export interface AppointmentReminderData {
  recipientEmail: string;
  recipientName: string;
  isCoach: boolean;
  partnerName: string;
  partnerRole: string; // 'Coach Référent' ou 'Porteur de projet'
  datetime: string;
  formattedDateOnly: string;
  formattedTimeOnly: string;
  durationMinutes: number;
  sessionType: 'video' | 'in_person';
  locationOrUrl: string;
  videoUrl?: string;
  daysRemaining: number; // 0 = Aujourd'hui, 1 = Demain, 2 = Dans 2 jours...
  projectName?: string;
}

/**
 * Envoie un e-mail officiel de rappel automatisé (J-X, J-1 ou Jour J) au porteur de projet ou au coach
 */
export async function sendAppointmentReminderEmail(data: AppointmentReminderData): Promise<SendEmailResult> {
  const isVideo = data.sessionType === 'video' || Boolean(extractVideoUrl(data.locationOrUrl)) || Boolean(data.videoUrl);
  const effectiveVideoUrl = data.videoUrl || extractVideoUrl(data.locationOrUrl) || (isVideo ? `${getAppBaseUrl()}/visio/iml-session` : null);

  let countdownText = `dans ${data.daysRemaining} jours`;
  let countdownBadge = `<span style="background:#e0f2fe; color:#0369a1; font-weight:800; font-size:12px; padding:6px 14px; border-radius:999px;">📅 DANS ${data.daysRemaining} JOURS</span>`;
  let urgencyTitle = `Rappel : votre entretien d'accompagnement IML Digit approche`;

  if (data.daysRemaining === 0) {
    countdownText = `aujourd'hui à ${data.formattedTimeOnly}`;
    countdownBadge = `<span style="background:#fee2e2; color:#b91c1c; font-weight:800; font-size:12px; padding:6px 14px; border-radius:999px;">Aujourd'hui à ${data.formattedTimeOnly}</span>`;
    urgencyTitle = `Rappel : votre entretien a lieu aujourd'hui à ${data.formattedTimeOnly}`;
  } else if (data.daysRemaining === 1) {
    countdownText = `demain à ${data.formattedTimeOnly}`;
    countdownBadge = `<span style="background:#fef3c7; color:#b45309; font-weight:800; font-size:12px; padding:6px 14px; border-radius:999px;">Demain à ${data.formattedTimeOnly}</span>`;
    urgencyTitle = `Rappel : votre entretien a lieu demain à ${data.formattedTimeOnly}`;
  }

  const subject = data.daysRemaining === 0
    ? `Rappel : votre entretien IML Digit aujourd'hui à ${data.formattedTimeOnly}`
    : data.daysRemaining === 1
      ? `Rappel : votre entretien IML Digit demain à ${data.formattedTimeOnly}`
      : `Rappel : votre entretien IML Digit le ${data.formattedDateOnly}`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL RAPPEL AUTOMATIQUE] Destinataire: ${data.recipientEmail} | Sujet: ${subject}`);
    return { success: true, simulated: true };
  }

  const loginUrl = data.isCoach
    ? `${getAppBaseUrl()}/connexion-coach?email=${encodeURIComponent(data.recipientEmail)}`
    : `${getAppBaseUrl()}/suivi`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <title>${subject}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
          .header { border-bottom: 2px solid #f1f5f9; padding-bottom: 18px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; }
          .logo { font-size: 22px; font-weight: 900; color: #0f172a; }
          h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 0; line-height: 1.35; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; margin: 22px 0; }
          .detail-row { margin-bottom: 10px; font-size: 14px; display: flex; justify-content: space-between; }
          .label { color: #64748b; font-weight: 500; }
          .val { color: #0f172a; font-weight: 700; text-align: right; }
          .btn-visio { display: inline-block; background-color: #f06553; color: #ffffff !important; font-weight: 800; font-size: 15px; padding: 14px 32px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 14px rgba(240, 101, 83, 0.35); }
          .btn-portal { display: inline-block; background-color: #0f172a; color: #ffffff !important; font-weight: 700; font-size: 13px; padding: 10px 22px; border-radius: 10px; text-decoration: none; margin-top: 10px; }
          .checklist { background: #ecfdf5; border-left: 4px solid #10b981; padding: 16px; border-radius: 8px; font-size: 13px; color: #065f46; margin: 20px 0; line-height: 1.6; }
          .footer { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 18px; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo">iml digit<span style="color:#f06553;">.</span></div>
            <div>${countdownBadge}</div>
          </div>

          <h1>${urgencyTitle}</h1>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Bonjour <strong>${data.recipientName}</strong>,<br/>
            Ceci est un rappel automatique de l'incubateur IML Digit pour vous rappeler la tenue de votre entretien fixé <strong>${countdownText}</strong>.
          </p>

          <div class="card">
            <div class="detail-row">
              <span class="label">📅 Date de l'entretien :</span>
              <span class="val" style="color: #0f172a;">${data.formattedDateOnly}</span>
            </div>
            <div class="detail-row">
              <span class="label">⏰ Heure précise :</span>
              <span class="val" style="color: #f06553; font-size: 16px;">${data.formattedTimeOnly}</span>
            </div>
            <div class="detail-row">
              <span class="label">⏱ Durée prévue :</span>
              <span class="val">${data.durationMinutes} minutes</span>
            </div>
            <div class="detail-row">
              <span class="label">👤 ${data.partnerRole} :</span>
              <span class="val">${data.partnerName}</span>
            </div>
            ${data.projectName ? `
            <div class="detail-row">
              <span class="label">🚀 Projet concerné :</span>
              <span class="val">${data.projectName}</span>
            </div>` : ''}
            <div class="detail-row" style="margin-bottom:0;">
              <span class="label">🌐 Modalité :</span>
              <span class="val">${isVideo ? 'Visioconférence en ligne' : data.locationOrUrl}</span>
            </div>
          </div>

          ${isVideo ? `
            <div style="text-align:center; margin: 26px 0;">
              <a href="${effectiveVideoUrl}" target="_blank" class="btn-visio">
                📹 Rejoindre directement la visioconférence →
              </a>
              <p style="font-size: 12px; color: #64748b; margin-top: 10px;">
                Lien direct : <a href="${effectiveVideoUrl}" style="color:#f06553; font-weight:700;">${effectiveVideoUrl}</a>
              </p>
            </div>
          ` : `
            <div style="text-align:center; margin: 26px 0;">
              <div style="font-size:14px; font-weight:700; color:#0f172a; margin-bottom:8px;">
                📍 Lieu du rendez-vous : ${data.locationOrUrl}
              </div>
              <p style="font-size:12px; color:#64748b;">
                Merci de vous présenter 10 minutes avant l'heure à l'accueil d'IML Digit.
              </p>
            </div>
          `}

          <div class="checklist">
            <strong>✅ Conseils pour votre entretien :</strong><br/>
            • Connectez-vous 5 minutes avant l'heure prévue pour tester votre caméra et votre micro.<br/>
            • Installez-vous dans un endroit calme avec une bonne connexion internet.<br/>
            • Gardez à portée de main vos documents de projet et de quoi prendre des notes.
          </div>

          <div style="text-align: center; margin-top: 16px;">
            <a href="${loginUrl}" target="_blank" class="btn-portal">Consulter le suivi de mon dossier →</a>
          </div>

          <div class="footer">
            <strong>Incubateur & Accélérateur d'Entreprises IML Digit</strong><br/>
            Ceci est une notification automatique de rappel envoyée à toutes les parties prenantes.<br/>
            En cas d'empêchement majeur, prévenez immédiatement votre conseiller IML.
          </div>
        </div>
      </body>
    </html>
  `;

  return deliverMail({
    fromLabel: 'IML Digit',
    replyTo: PLANNING_AGENT_EMAIL,
    to: data.recipientEmail,
    subject,
    text: `Bonjour ${data.recipientName},\n\nRappel : votre entretien avec ${data.partnerName} a lieu ${countdownText} (${data.datetime}).\nModalité: ${isVideo ? 'Visioconférence (' + effectiveVideoUrl + ')' : data.locationOrUrl}\n\nÉquipe IML Digit`,
    html: htmlContent,
  });
}

export interface StepValidationAlertData {
  agentEmail: string;
  agentName: string;
  coachName: string;
  beneficiaryName: string;
  companyName?: string;
  stepNumber: number;
  stepName: string;
  statusText: string;
  comment?: string;
  beneficiaryId: string;
}

/**
 * Envoie une alerte immédiate à l'agent de planification lorsqu'une étape du circuit d'accompagnement est validée par le coach
 */
export async function sendStepValidationAlertEmail(data: StepValidationAlertData): Promise<SendEmailResult> {
  const dossierUrl = `${getAppBaseUrl()}/beneficiaires/${data.beneficiaryId}`;
  const subject = `Suivi IML Digit : étape ${data.stepNumber} (${data.stepName}) validée pour ${data.companyName || data.beneficiaryName}`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL ALERTE ÉTAPE AGENT] Destinataire: ${data.agentEmail} | Étape ${data.stepNumber}`);
    return { success: true, simulated: true };
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <title>${subject}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
          .header { border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
          .logo { font-size: 22px; font-weight: 900; color: #0f172a; }
          .badge { background: #ecfdf5; color: #065f46; font-weight: 800; font-size: 11px; padding: 5px 12px; border-radius: 9999px; }
          h1 { font-size: 19px; font-weight: 800; color: #0f172a; margin-top: 0; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0; }
          .detail-row { margin-bottom: 8px; font-size: 13.5px; }
          .label { color: #64748b; font-weight: 500; display: inline-block; width: 150px; }
          .val { color: #0f172a; font-weight: 700; }
          .btn-primary { display: inline-block; background-color: #23c3b1; color: #ffffff !important; font-weight: 800; font-size: 14px; padding: 12px 28px; border-radius: 10px; text-decoration: none; margin: 16px 0; }
          .footer { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo">iml digit<span style="color:#23c3b1;">.</span></div>
            <span class="badge">CIRCUIT D'ACCOMPAGNEMENT</span>
          </div>

          <h1>Progression du dossier : Étape ${data.stepNumber} validée</h1>
          <p style="font-size:14px; color:#334155; line-height:1.6;">
            Bonjour <strong>${data.agentName}</strong>,<br/>
            Le coach <strong>${data.coachName}</strong> vient de valider une étape majeure sur le parcours d'accompagnement de l'entrepreneur :
          </p>

          <div class="card">
            <div class="detail-row">
              <span class="label">Étape validée :</span>
              <span class="val" style="color:#0f766e;">${data.stepNumber}. ${data.stepName}</span>
            </div>
            <div class="detail-row">
              <span class="label">Statut :</span>
              <span class="val" style="color:#16a34a;">${data.statusText} ✓</span>
            </div>
            <div class="detail-row">
              <span class="label">Bénéficiaire :</span>
              <span class="val">${data.beneficiaryName}</span>
            </div>
            ${data.companyName ? `
            <div class="detail-row">
              <span class="label">Structure / Entreprise :</span>
              <span class="val">${data.companyName}</span>
            </div>` : ''}
            <div class="detail-row">
              <span class="label">Coach référent :</span>
              <span class="val">${data.coachName}</span>
            </div>
          </div>

          ${data.stepNumber === 3 ? `
            <div style="background:#ecfdf5; border-left:4px solid #10b981; padding:14px; border-radius:8px; font-size:13px; color:#065f46; margin:16px 0;">
              <strong>🎯 Action attendue de l'Agent de planification / Direction :</strong><br/>
              Les livrables de mentorat sont certifiés par le coach. Le dossier est désormais prêt pour la finalisation de l'<strong>Étape 4 (Bilan & Sortie)</strong> et la délivrance de l'attestation officielle de fin d'accompagnement.
            </div>
          ` : ''}

          <div style="text-align:center; margin: 24px 0;">
            <a href="${dossierUrl}" class="btn-primary">Consulter le dossier d'accompagnement →</a>
          </div>

          <div class="footer">
            Plateforme IML Digit • Coordination & Planification de l'accompagnement
          </div>
        </div>
      </body>
    </html>
  `;

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.agentEmail,
    subject,
    text: `Bonjour ${data.agentName},\n\nLe coach ${data.coachName} a validé l'étape ${data.stepNumber} (${data.stepName}) pour ${data.beneficiaryName} (${data.companyName || ''}).\nAccéder au dossier: ${dossierUrl}\n\nÉquipe IML Digit`,
    html: htmlContent,
  });
}

export interface ApplicationDecisionEmailData {
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  referenceCode: string;
  decision: 'ACCEPTEE' | 'REFUSEE';
  notes?: string;
  coachName?: string;
  appointmentDatetime?: string;
  appointmentLocation?: string;
  documents?: Array<{ title: string; status?: string }>;
}

/**
 * Envoie un email officiel au candidat pour l'informer de l'admission ou du refus de son dossier
 */
export async function sendApplicationDecisionEmail(data: ApplicationDecisionEmailData): Promise<SendEmailResult> {
  const isAccepted = data.decision === 'ACCEPTEE';
  const appBaseUrl = getAppBaseUrl();
  const trackUrl = `${appBaseUrl}/suivi?code=${encodeURIComponent(data.referenceCode)}`;
  const extractedVideo = extractVideoUrl(data.appointmentLocation);

  const subject = isAccepted
    ? `Admission IML Digit - Dossier ${data.referenceCode} retenu`
    : `Suite donnée à votre candidature IML Digit (${data.referenceCode})`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL DÉCISION CANDIDATURE] Destinataire: ${data.recipientEmail} | Décision: ${data.decision}`);
    return { success: true, simulated: true };
  }

  const docsHtml =
    data.documents && data.documents.length > 0
      ? `<p><strong>Pièces et documents au dossier :</strong></p>
         <ul style="padding-left: 18px; margin: 8px 0;">
           ${data.documents.map((d) => `<li><strong>${d.title}</strong> — Enregistré</li>`).join('')}
         </ul>`
      : '';

  const htmlContent = wrapCleanEmailHtml(
    isAccepted
      ? `
        <p>Bonjour <strong>${data.recipientName}</strong>,</p>
        <p>Après vérification de la conformité de votre dossier aux critères du programme, nous avons le plaisir de vous informer qu'il a été <strong>retenu</strong> par l'incubateur IML Digit.</p>
        <ul style="padding-left: 18px; margin: 12px 0;">
          <li><strong>N° de dossier :</strong> ${data.referenceCode}</li>
          <li><strong>Structure / Projet :</strong> ${data.companyName}</li>
          ${data.coachName ? `<li><strong>Coach référent :</strong> ${data.coachName}</li>` : ''}
          <li><strong>Décision :</strong> Admis en cohorte d'accompagnement</li>
        </ul>
        ${docsHtml}
        ${data.appointmentDatetime ? `
          <p>
            <strong>Votre prochain entretien :</strong> ${data.appointmentDatetime}<br/>
            ${extractedVideo
              ? `<strong>Lien visioconférence :</strong> <a href="${extractedVideo}">${extractedVideo}</a>`
              : `<strong>Lieu :</strong> ${data.appointmentLocation || 'Siège IML Digit - Espace PME, Libreville'}`
            }
          </p>
        ` : ''}
        ${data.notes ? `<p><strong>Résultat de l'examen :</strong><br/>${data.notes}</p>` : ''}
        <p>Consulter l'état de votre dossier : <a href="${trackUrl}">${trackUrl}</a></p>
      `
      : `
        <p>Bonjour <strong>${data.recipientName}</strong>,</p>
        <p>Nous vous remercions pour l'intérêt porté à l'incubateur IML Digit et pour la présentation de votre projet <strong>${data.companyName}</strong> (Dossier ${data.referenceCode}).</p>
        <p>Après examen de votre dossier pour cette cohorte, votre candidature n'a malheureusement pas pu être retenue pour cette session.</p>
        <p>Nous vous encourageons à poursuivre la maturation de votre projet et à candidater lors de la prochaine session.</p>
        ${data.notes ? `<p><strong>Résultat de l'examen :</strong><br/>${data.notes}</p>` : ''}
        <p>Consulter votre espace de suivi : <a href="${trackUrl}">${trackUrl}</a></p>
      `
  );

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: isAccepted
      ? `Bonjour ${data.recipientName},\n\nAprès vérification de sa conformité aux critères du programme, votre candidature ${data.referenceCode} pour ${data.companyName} a été retenue par l'incubateur IML Digit.${extractedVideo ? `\nLien vidéo direct d'entretien : ${extractedVideo}` : ''}\nSuivi : ${trackUrl}`
      : `Bonjour ${data.recipientName}, après examen de votre dossier, votre candidature ${data.referenceCode} n'a pas pu être retenue pour cette session. Suivi: ${trackUrl}`,
    html: htmlContent,
  });
}

export interface ApplicationSubmittedEmailData {
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  referenceCode: string;
  interviewPreference?: string;
  documents?: Array<{ title: string; category?: string }>;
}

/**
 * Envoie un e-mail immédiat au porteur dès le dépôt de son dossier avec son numéro de référence et la liste de ses documents
 */
export async function sendApplicationSubmittedEmail(data: ApplicationSubmittedEmailData): Promise<SendEmailResult> {
  if (!isSmtpConfigured()) {
    return { success: true, simulated: true };
  }

  const appBaseUrl = getAppBaseUrl();
  const trackUrl = `${appBaseUrl}/suivi?code=${encodeURIComponent(data.referenceCode)}`;
  const isVideoPref = data.interviewPreference === 'VIDEO';
  const subject = `Accusé de réception IML Digit - Dossier ${data.referenceCode} (${data.companyName})`;

  const docsHtml =
    data.documents && data.documents.length > 0
      ? data.documents.map((d) => `<li><strong>${d.title}</strong> (${d.category || 'Document projet'}) — Reçu</li>`).join('')
      : `<li>Fiche projet et formulaire de candidature — Enregistrés</li>`;

  const htmlContent = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${data.recipientName}</strong>,</p>
    <p>Votre dossier de candidature pour <strong>${data.companyName}</strong> a bien été réceptionné par l'incubateur IML Digit.</p>
    <ul style="padding-left: 18px; margin: 12px 0;">
      <li><strong>Numéro de dossier :</strong> ${data.referenceCode}</li>
      <li><strong>Structure / Projet :</strong> ${data.companyName}</li>
      <li><strong>Format d'entretien souhaité :</strong> ${isVideoPref ? 'En ligne (Visioconférence)' : 'Sur place (Siège IML Digit - Espace PME)'}</li>
    </ul>
    <p><strong>Documents réceptionnés :</strong></p>
    <ul style="padding-left: 18px; margin: 8px 0;">${docsHtml}</ul>
    <p>Dès que notre équipe fixera votre entretien ou mettra à jour votre dossier, vous recevrez vos informations directement à cette adresse e-mail.</p>
    <p>Suivre mon dossier en ligne : <a href="${trackUrl}">${trackUrl}</a></p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: `Bonjour ${data.recipientName},\n\nVotre dossier ${data.referenceCode} pour ${data.companyName} est bien enregistré chez IML Digit.\nVous recevrez directement par e-mail votre convocation d'entretien (avec le lien vidéo ou le lieu sur place) et votre décision d'admission.\nSuivi : ${trackUrl}`,
    html: htmlContent,
  });
}

export interface ApplicationMissingInformationEmailData {
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  referenceCode: string;
  missingItems: string[];
}

export async function sendApplicationMissingInformationEmail(
  data: ApplicationMissingInformationEmailData,
): Promise<SendEmailResult> {
  const subject = `Informations à compléter - Candidature IML Digit (${data.referenceCode})`;

  if (!isSmtpConfigured()) {
    console.log(`[SIMULATION EMAIL COMPLÉMENTS CANDIDATURE] Destinataire: ${data.recipientEmail} | Référence: ${data.referenceCode}`);
    return { success: true, simulated: true, message: 'SMTP non configuré : e-mail de compléments simulé.' };
  }

  const trackUrl = `${getAppBaseUrl()}/suivi?code=${encodeURIComponent(data.referenceCode)}`;
  const safeName = escapeEmailHtml(data.recipientName);
  const safeCompany = escapeEmailHtml(data.companyName);
  const safeReference = escapeEmailHtml(data.referenceCode);
  const missingItemsHtml = data.missingItems
    .map((item) => `<li>${escapeEmailHtml(item)}</li>`)
    .join('');
  const html = wrapCleanEmailHtml(`
    <p>Bonjour <strong>${safeName}</strong>,</p>
    <p>Après une première vérification de votre candidature pour <strong>${safeCompany}</strong> (${safeReference}), certains éléments doivent être complétés avant de pouvoir statuer.</p>
    <ul style="padding-left: 18px; margin: 12px 0;">${missingItemsHtml}</ul>
    <p>Pour corriger les informations de votre profil, répondez à cet e-mail. Pour ajouter une pièce justificative, consultez le suivi de votre dossier :
      <a href="${trackUrl}">${trackUrl}</a>.
    </p>
    <p>Votre candidature reste en cours d’examen. Elle sera vérifiée à nouveau après l’ajout de nouveaux éléments.</p>
  `);

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: `Bonjour ${data.recipientName},\n\nVotre candidature ${data.referenceCode} pour ${data.companyName} doit être complétée :\n${data.missingItems.map((item) => `- ${item}`).join('\n')}\n\nPour corriger les informations du profil, répondez à cet e-mail. Pour ajouter une pièce justificative, consultez le suivi : ${trackUrl}\nVotre candidature sera vérifiée à nouveau après l'ajout de nouveaux éléments.`,
    html,
  });
}

export interface DocumentStatusEmailData {
  recipientEmail: string;
  recipientName: string;
  companyName?: string;
  referenceCode?: string;
  documentTitle: string;
  documentCategory?: string;
  status: 'VALIDE' | 'REFUSE' | 'EN_ATTENTE';
}

/**
 * Envoie un e-mail au bénéficiaire lorsqu'un document de son dossier est validé ou mis à jour
 */
export async function sendDocumentStatusEmail(data: DocumentStatusEmailData): Promise<SendEmailResult> {
  if (!isSmtpConfigured()) {
    return { success: true, simulated: true };
  }

  const isVal = data.status === 'VALIDE';
  const isRef = data.status === 'REFUSE';
  const subject = isVal
    ? `Document validé sur votre dossier IML Digit : ${data.documentTitle}`
    : isRef
      ? `Document à mettre à jour sur votre dossier IML Digit : ${data.documentTitle}`
      : `Document enregistré sur votre dossier IML Digit : ${data.documentTitle}`;

  const appBaseUrl = getAppBaseUrl();
  const trackUrl = `${appBaseUrl}/suivi?code=${encodeURIComponent(data.referenceCode || data.recipientEmail)}`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="fr">
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">
        <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 30px; border: 1px solid #e2e8f0;">
          <div style="border-bottom: 2px solid #f1f5f9; padding-bottom: 14px; margin-bottom: 18px;">
            <span style="float:right; background:${isVal ? '#dcfce7' : isRef ? '#fee2e2' : '#fef3c7'}; color:${isVal ? '#15803d' : isRef ? '#b91c1c' : '#b45309'}; font-weight:800; font-size:11px; padding:4px 10px; border-radius:99px;">
              ${isVal ? '✓ DOCUMENT VALIDÉ' : isRef ? 'À CORRIGER' : 'EN EXAMEN'}
            </span>
            <div style="font-size: 22px; font-weight: 900; color: #0f172a;">iml digit<span style="color:#23c3b1;">.</span></div>
          </div>

          <h2 style="margin-top:0; color:#0f172a; font-size:19px;">Mise à jour documentaire de votre dossier</h2>
          <p style="font-size:14px; line-height:1.6; color:#334155;">
            Bonjour <strong>${data.recipientName}</strong>,<br/>
            L'équipe d'accompagnement IML Digit vient de mettre à jour le statut d'une pièce justificative de votre dossier :
          </p>

          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin:18px 0; font-size:13.5px;">
            ${data.referenceCode ? `<div style="margin-bottom:6px;"><strong>📁 Dossier :</strong> ${data.referenceCode}</div>` : ''}
            ${data.companyName ? `<div style="margin-bottom:6px;"><strong>🏢 Structure :</strong> ${data.companyName}</div>` : ''}
            <div style="margin-bottom:6px;"><strong>📄 Document :</strong> ${data.documentTitle}</div>
            <div><strong>📌 Nouveau statut :</strong> <strong style="color:${isVal ? '#15803d' : isRef ? '#b91c1c' : '#b45309'};">${isVal ? 'Validé & Conforme ✓' : isRef ? 'Refusé / À remplacer' : 'En attente de revue'}</strong></div>
          </div>

          <div style="text-align:center; margin-top:20px;">
            <a href="${trackUrl}" style="display:inline-block; background:#0f172a; color:#ffffff !important; font-weight:700; font-size:13px; padding:10px 22px; border-radius:10px; text-decoration:none;">
              Consulter le récapitulatif de mon dossier →
            </a>
          </div>
        </div>
      </body>
    </html>
  `;

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: `Bonjour ${data.recipientName},\n\nLe document "${data.documentTitle}" de votre dossier IML Digit est désormais au statut : ${isVal ? 'Validé & Conforme' : isRef ? 'À remplacer' : 'En attente de revue'}.\nSuivi : ${trackUrl}`,
    html: htmlContent,
  });
}

export interface RoomBookingNotificationData {
  recipientEmail: string;
  recipientName: string;
  organization?: string | null;
  reference: string;
  action: 'CONFIRMED' | 'RESCHEDULED' | 'REJECTED';
  startAt: Date;
  endAt: Date;
  eventType: string;
  attendees: number;
  notes?: string | null;
  reason?: string | null;
}

/**
 * Envoie un email officiel de confirmation, report ou refus d'une réservation de salle
 */
export async function sendRoomBookingNotificationEmail(data: RoomBookingNotificationData): Promise<SendEmailResult> {
  const isRescheduled = data.action === 'RESCHEDULED';
  const isRejected = data.action === 'REJECTED';

  const dateStr = data.startAt.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = `${String(data.startAt.getHours()).padStart(2, '0')}:${String(data.startAt.getMinutes()).padStart(2, '0')} à ${String(data.endAt.getHours()).padStart(2, '0')}:${String(data.endAt.getMinutes()).padStart(2, '0')}`;
  const durationHours = Math.max(1, Math.round((data.endAt.getTime() - data.startAt.getTime()) / 3600_000));

  let subject = `Confirmation de réservation de salle IML Digit (${data.reference})`;
  let statusBadge = `<span style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; padding:6px 14px; border-radius:999px; font-weight:700; font-size:13px;">Salle Verrouillée & Confirmée ✓</span>`;
  let title = `Votre réservation de salle est confirmée`;
  let intro = `Bonjour <strong>${data.recipientName}</strong>,<br/><br/>Nous avons le plaisir de vous informer que votre demande de réservation de la salle de formation IML Digit a été <strong>validée avec succès</strong>. La salle est désormais verrouillée pour votre événement aux dates et horaires convenus.`;

  if (isRescheduled) {
    subject = `Mise à jour de votre réservation IML Digit (${data.reference})`;
    statusBadge = `<span style="background:#eff6ff; color:#1e40af; border:1px solid #bfdbfe; padding:6px 14px; border-radius:999px; font-weight:700; font-size:13px;">Créneau Reprogrammé</span>`;
    title = `Votre réservation a été décalée / reprogrammée`;
    intro = `Bonjour <strong>${data.recipientName}</strong>,<br/><br/>Suite aux impératifs d'organisation, votre réservation de salle IML Digit a été <strong>reprogrammée sur un nouveau créneau</strong> comme convenu.`;
  } else if (isRejected) {
    subject = `Information concernant votre réservation IML Digit (${data.reference})`;
    statusBadge = `<span style="background:#fef2f2; color:#991b1b; border:1px solid #fecaca; padding:6px 14px; border-radius:999px; font-weight:700; font-size:13px;">Demande Non Retenue</span>`;
    title = `Demande de réservation non retenue`;
    intro = `Bonjour <strong>${data.recipientName}</strong>,<br/><br/>Nous vous remercions pour votre intérêt. Nous sommes au regret de vous informer que la salle n'est pas disponible pour le créneau sollicité ou que votre demande n'a pas pu être retenue.`;
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 24px; }
          .container { max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 36px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
          .logo { font-size: 24px; font-weight: 800; color: #1e3a5f; margin-bottom: 24px; }
          .logo span { color: #f06553; }
          h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin: 16px 0 12px 0; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0; }
          .field { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13.5px; }
          .field:last-child { border-bottom: none; }
          .field-label { color: #64748b; font-weight: 500; }
          .field-value { color: #0f172a; font-weight: 700; text-align: right; }
          .equipment-list { margin: 12px 0 0 0; padding-left: 20px; font-size: 13px; color: #475569; }
          .footer { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 36px; border-top: 1px solid #f1f5f9; padding-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 20px;">
            <div class="logo">iml digit<span>.</span></div>
            <div>${statusBadge}</div>
          </div>

          <h1>${title}</h1>
          <p style="font-size: 14.5px; color: #334155;">${intro}</p>

          <div class="card">
            <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #f06553; letter-spacing: 0.5px; margin-bottom: 12px;">
              Récapitulatif de la réservation
            </div>
            <div class="field">
              <span class="field-label">Référence officielle</span>
              <span class="field-value">${data.reference}</span>
            </div>
            <div class="field">
              <span class="field-label">Organisateur</span>
              <span class="field-value">${data.recipientName} ${data.organization ? `(${data.organization})` : ''}</span>
            </div>
            <div class="field">
              <span class="field-label">Date de l'événement</span>
              <span class="field-value" style="color:#0f172a;">${dateStr}</span>
            </div>
            <div class="field">
              <span class="field-label">Créneau horaire</span>
              <span class="field-value">${timeStr} (${durationHours}h)</span>
            </div>
            <div class="field">
              <span class="field-label">Type d'événement</span>
              <span class="field-value">${data.eventType}</span>
            </div>
            <div class="field">
              <span class="field-label">Nombre de participants</span>
              <span class="field-value">${data.attendees} personnes</span>
            </div>
            <div class="field">
              <span class="field-label">Lieu & Adresse</span>
              <span class="field-value" style="color:#0f172a;">Hub IML Digit - Awendjé, Libreville</span>
            </div>
          </div>

          ${data.reason ? `
            <div style="background:#fffbeb; border:1px solid #fef3c7; border-radius:10px; padding:14px; font-size:13px; color:#92400e; margin-bottom:18px;">
              <strong>Note de l'équipe IML Digit :</strong><br/>
              ${data.reason}
            </div>
          ` : ''}

          ${!isRejected ? `
            <div style="background:#f1f5f9; border-radius:10px; padding:16px; margin-bottom:20px;">
              <strong style="font-size:13px; color:#1e293b;">Équipements inclus sans supplément :</strong>
              <ul class="equipment-list">
                <li>Vidéoprojecteur HD & connexion sans-fil / HDMI</li>
                <li>Système de visioconférence HD (Zoom, Meet, Teams)</li>
                <li>Wifi fibre optique très haut débit dédié</li>
                <li>Climatisation silencieuse réversible</li>
                <li>Paperboard, marqueurs et multiprises pour tous les participants</li>
              </ul>
            </div>

            <p style="font-size:13px; color:#64748b;">
              Pour toute question ou aménagement spécifique, vous pouvez joindre la conciergerie IML Digit au <strong>+241 077 00 00 00</strong> ou répondre directement à ce message.
            </p>
          ` : ''}

          <div class="footer">
            <strong>IML Digit - Espace Entrepreneuriat & Formations</strong><br/>
            Awendjé, Libreville, Gabon • imlgabon2@gmail.com<br/>
            Ceci est un document officiel de réservation de salle.
          </div>
        </div>
      </body>
    </html>
  `;

  if (!isSmtpConfigured()) {
    return { success: true, simulated: true };
  }

  return deliverMail({
    fromLabel: 'IML Digit',
    to: data.recipientEmail,
    subject,
    text: `${title} - Réf: ${data.reference}. Date: ${dateStr} de ${timeStr}. Lieu: Hub IML Digit, Awendjé, Libreville.`,
    html: htmlContent,
  });
}

export interface RoomBookingAdminAlertData {
  booking: {
    id: string;
    reference: string;
    organizerName: string;
    organization?: string | null;
    email: string;
    phone: string;
    eventType: string;
    attendees: number;
    startAt: Date;
    endAt: Date;
    notes?: string | null;
    source?: string;
  };
}

/**
 * Alerte immédiatement la direction par e-mail lorsqu'une nouvelle réservation de salle est soumise
 */
export async function sendRoomBookingAdminAlertEmail(data: RoomBookingAdminAlertData): Promise<SendEmailResult> {
  const b = data.booking;
  const adminEmail = process.env.DIRECTION_EMAIL || process.env.ADMIN_EMAIL || 'direction@imldigit.ga';

  const dateStr = new Date(b.startAt).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = `${String(new Date(b.startAt).getHours()).padStart(2, '0')}:${String(new Date(b.startAt).getMinutes()).padStart(2, '0')} à ${String(new Date(b.endAt).getHours()).padStart(2, '0')}:${String(new Date(b.endAt).getMinutes()).padStart(2, '0')}`;

  const subject = `Nouvelle demande de réservation de salle (${b.reference}) - ${b.organizerName}`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 24px; }
          .container { max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 36px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
          .badge { display: inline-block; background: #fff7ed; color: #ea580c; border: 1px solid #fed7aa; padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: 13px; margin-bottom: 16px; }
          h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin: 8px 0 16px 0; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0; }
          .field { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13.5px; }
          .field:last-child { border-bottom: none; }
          .btn { display: inline-block; background: #FF5B37; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: 700; font-size: 14px; margin-top: 20px; }
          .footer { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 32px; border-top: 1px solid #f1f5f9; padding-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="badge">Direction IML Digit</div>
          <h1>Nouvelle réservation de salle à traiter</h1>
          <p>Une nouvelle demande de réservation de la salle de formation vient d'être enregistrée et nécessite le suivi de la direction.</p>

          <div class="card">
            <div class="field"><span>Référence :</span> <strong>${b.reference}</strong></div>
            <div class="field"><span>Organisateur :</span> <strong>${b.organizerName} ${b.organization ? `(${b.organization})` : ''}</strong></div>
            <div class="field"><span>Téléphone :</span> <strong>${b.phone}</strong></div>
            <div class="field"><span>Email :</span> <strong>${b.email}</strong></div>
            <div class="field"><span>Type d'activité :</span> <strong>${b.eventType}</strong></div>
            <div class="field"><span>Date & Horaires :</span> <strong>${dateStr} (${timeStr})</strong></div>
            <div class="field"><span>Nombre de participants :</span> <strong>${b.attendees} personnes</strong></div>
            <div class="field"><span>Canal de réservation :</span> <strong>${b.source || 'Formulaire web public'}</strong></div>
            ${b.notes ? `<div style="padding-top:10px; font-size:12.5px; color:#475569;"><strong>Notes / Besoins :</strong> ${b.notes}</div>` : ''}
          </div>

          <p style="font-size:13px; color:#64748b;">
            Veuillez vous connecter à la plateforme pour valider et verrouiller la salle ou contacter l'organisateur.
          </p>

          <div style="text-align:center;">
            <a href="${getAppBaseUrl()}/dashboard?tab=salle" class="btn">
              Accéder au suivi dans le tableau de bord →
            </a>
          </div>

          <div class="footer">
            <strong>Plateforme IML Digit - Direction & Administration</strong><br/>
            Notification automatique instantanée
          </div>
        </div>
      </body>
    </html>
  `;

  if (!isSmtpConfigured()) {
    return { success: true, simulated: true };
  }

  return deliverMail({
    fromLabel: 'IML Digit',
    to: adminEmail,
    subject,
    text: `Nouvelle réservation de salle IML - Réf: ${b.reference}. Organisateur: ${b.organizerName} (${b.phone}). Date: ${dateStr} de ${timeStr}.`,
    html: htmlContent,
  });
}

/**
 * Envoi d'un e-mail direct rédigé sur mesure par un agent ou la direction
 * depuis la modale de messagerie rapide de la plateforme.
 */
export async function sendDirectCustomEmail(data: {
  recipientEmail: string;
  recipientName: string;
  subject: string;
  body: string;
  senderName?: string;
  senderEmail?: string;
}): Promise<SendEmailResult> {
  const htmlBody = data.body
    .split('\n')
    .map(line => line.trim() ? `<p style="margin: 0 0 12px 0; color: #334155; font-size: 14px; line-height: 1.6;">${line.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>` : `<div style="height: 10px;"></div>`)
    .join('');

  return deliverMail({
    fromLabel: data.senderName ? `${data.senderName} • IML Digit` : 'IML Digit Incubateur',
    to: data.recipientEmail,
    subject: data.subject,
    text: data.body,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
        <div style="padding-bottom: 20px; border-bottom: 2px solid #f1f5f9; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between;">
          <h2 style="color: #0f766e; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">iml digit<span style="color: #f06553;">.</span></h2>
          <span style="font-size: 11px; font-weight: 700; color: #64748b; background: #f8fafc; padding: 4px 10px; border-radius: 20px; border: 1px solid #e2e8f0;">Courrier officiel</span>
        </div>
        
        <div style="margin-bottom: 24px;">
          ${htmlBody}
        </div>

        <div style="padding-top: 20px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #94a3b8; line-height: 1.5;">
          <p style="margin: 0;">Ce message vous a été adressé par <strong>${data.senderName || "L'équipe d'accompagnement IML Digit"}</strong> via la plateforme sécurisée IML Digit.</p>
          <p style="margin: 4px 0 0 0;">Incubateur Multisectoriel de Libreville • Immeuble Espace PME, Quartier Awendjé, Libreville, Gabon.</p>
        </div>
      </div>
    `,
  });
}

