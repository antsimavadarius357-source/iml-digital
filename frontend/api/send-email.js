import nodemailer from 'nodemailer';

const RELAY_SECRET = 'iml-digit-vercel-smtp-relay-2026-sec';

function extractAddress(raw) {
  const str = String(raw || '').trim();
  const m = str.match(/<([^>]+)>/);
  return (m ? m[1] : str).trim();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secret = req.headers['x-iml-relay-secret'] || req.body?.relaySecret;
  if (secret !== RELAY_SECRET) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const {
    smtpUser,
    smtpPass,
    smtpHost,
    smtpPort,
    fromLabel,
    replyTo,
    to,
    subject,
    text,
    html,
  } = req.body || {};

  const user = String(smtpUser || process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const rawPass = String(smtpPass || process.env.SMTP_PASS || process.env.GMAIL_PASS || '');
  const pass = rawPass.trim().replace(/\s+/g, '');

  if (!user || !pass) {
    return res.status(400).json({ success: false, message: 'Identifiants SMTP manquants' });
  }

  const cleanTo = extractAddress(to);
  const cleanSubject = String(subject || '').replace(/[\r\n]+/g, ' ').trim();
  if (!cleanTo || !cleanSubject) {
    return res.status(400).json({ success: false, message: 'Destinataire ou sujet manquant' });
  }

  const rawHost = String(smtpHost || process.env.SMTP_HOST || 'smtp.gmail.com').trim() || 'smtp.gmail.com';
  const isGmail = rawHost.toLowerCase().includes('gmail.com') || user.toLowerCase().endsWith('@gmail.com');
  const resolvedHost = isGmail ? 'smtp.gmail.com' : rawHost;
  const resolvedPort = isGmail ? 465 : (Number(smtpPort || process.env.SMTP_PORT) || 465);

  const cleanFromLabel = String(fromLabel || 'IML Digit').replace(/[\r\n"]/g, '').trim() || 'IML Digit';
  const cleanReplyTo = extractAddress(replyTo || '');
  const includeReplyTo = cleanReplyTo && cleanReplyTo.toLowerCase() !== user.toLowerCase();

  const transporter = nodemailer.createTransport(
    isGmail
      ? {
          service: 'gmail',
          auth: { user, pass },
          connectionTimeout: 10000,
          greetingTimeout: 8000,
          socketTimeout: 12000,
        }
      : {
          host: resolvedHost,
          port: resolvedPort,
          secure: resolvedPort === 465,
          auth: { user, pass },
          connectionTimeout: 10000,
          greetingTimeout: 8000,
          socketTimeout: 12000,
        }
  );

  try {
    const info = await transporter.sendMail({
      from: { name: cleanFromLabel, address: user },
      ...(includeReplyTo ? { replyTo: cleanReplyTo } : {}),
      to: cleanTo,
      subject: cleanSubject,
      text: text || cleanSubject,
      html: html || undefined,
      textEncoding: 'quoted-printable',
    });

    if (Array.isArray(info.rejected) && info.rejected.length > 0) {
      return res.status(500).json({
        success: false,
        simulated: false,
        accepted: info.accepted || [],
        rejected: info.rejected,
        smtpResponse: info.response,
        smtpHost: resolvedHost,
        from: user,
        message: `Destinataire refusé par le serveur SMTP : ${info.rejected.join(', ')} (${info.response || 'rejeté'})`,
      });
    }

    return res.status(200).json({
      success: true,
      simulated: false,
      messageId: info.messageId,
      accepted: info.accepted || [cleanTo],
      rejected: info.rejected || [],
      smtpResponse: info.response,
      smtpHost: resolvedHost,
      from: user,
      message: `E-mail accepté par le serveur SMTP pour ${cleanTo}`,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      simulated: false,
      smtpHost: resolvedHost,
      from: user,
      message: err?.message || 'Erreur SMTP lors de l’envoi via le relais Vercel',
    });
  } finally {
    try {
      transporter.close();
    } catch {}
  }
}
