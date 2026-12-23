import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { isProduction } from '../../config/env';
import { createApplicationSchema, idParam, listApplicationsSchema, updateApplicationSchema } from './applications.schemas';
import { createApplication, getApplication, listApplications, updateApplication, trackApplicationPublic, resendDossierSummaryEmail, addDocumentPublic } from './applications.service';
import { uploadToCloudStorage, ensureLocalFile, isCloudStorageEnabled } from '../../services/storage.service';

export const applicationsRouter = Router();

// Emplacement robuste et garanti du dossier de téléversement
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Types de fichiers autorisés pour les pièces jointes de candidature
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

const attachmentUpload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }, // 10 Mo, 1 fichier par requête
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) cb(null, true);
    else cb(new Error('FORMAT_NON_AUTORISE'));
  },
});

// Route publique : téléversement d'une pièce jointe avant soumission de la candidature
applicationsRouter.post('/public/attachments', (req, res) => {
  attachmentUpload.single('file')(req, res, async (err: any) => {
    if (err) {
      const message = err?.code === 'LIMIT_FILE_SIZE'
        ? 'Le fichier dépasse la taille maximale autorisée (10 Mo).'
        : 'Format non autorisé. Formats acceptés : PDF, images, Word, Excel, PowerPoint.';
      return res.status(400).json({ error: { code: 'FICHIER_INVALIDE', message } });
    }
    if (!req.file) {
      return res.status(400).json({ error: { code: 'FICHIER_MANQUANT', message: 'Aucun fichier reçu.' } });
    }

    try {
      const localFilePath = path.join(UPLOAD_DIR, req.file.filename);
      if (isProduction && !isCloudStorageEnabled()) {
        await fs.promises.unlink(localFilePath).catch(() => undefined);
        return res.status(503).json({
          error: {
            code: 'STOCKAGE_INDISPONIBLE',
            message: 'Le stockage permanent est indisponible. Le document n’a pas été enregistré. Réessayez plus tard.',
          },
        });
      }

      const buffer = await fs.promises.readFile(localFilePath);
      const cloudKey = await uploadToCloudStorage(req.file.filename, buffer, req.file.mimetype);
      if (isCloudStorageEnabled() && !cloudKey) {
        await fs.promises.unlink(localFilePath).catch(() => undefined);
        return res.status(503).json({
          error: {
            code: 'STOCKAGE_INDISPONIBLE',
            message: 'Le stockage permanent est indisponible. Le document n’a pas été enregistré. Réessayez plus tard.',
          },
        });
      }
    } catch (err) {
      console.warn('[STORAGE] Impossible de synchroniser la pièce de candidature :', err);
      if (isProduction && isCloudStorageEnabled()) {
        await fs.promises.unlink(path.join(UPLOAD_DIR, req.file.filename)).catch(() => undefined);
        return res.status(503).json({
          error: {
            code: 'STOCKAGE_INDISPONIBLE',
            message: 'La copie permanente du document n’a pas pu être enregistrée. Réessayez plus tard.',
          },
        });
      }
    }

    res.status(201).json({
      attachment: {
        fileId: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
      },
    });
  });
});

// Route publique pour soumettre une candidature (ex: depuis le portail public ou landing page)
applicationsRouter.post('/submit', async (req, res, next) => {
  try {
    const data = createApplicationSchema.parse(req.body);
    const app = await createApplication(data, req.ip);
    res.status(201).json({ application: app });
  } catch (e) { next(e); }
});

// Route publique pour le suivi d'un dossier candidat par numéro ou email
applicationsRouter.get('/public/track', async (req, res, next) => {
  try {
    const q = String(req.query.q || req.query.query || req.query.code || '');
    const tracked = await trackApplicationPublic(q);
    res.json({ application: tracked });
  } catch (e) { next(e); }
});

// Route publique : ajouter une pièce justificative complémentaire à la candidature
applicationsRouter.post('/public/add-document', async (req, res, next) => {
  try {
    const q = String(req.body?.q || req.body?.code || '');
    const attachment = req.body?.attachment;
    if (!q || !attachment || !attachment.fileId) {
      return res.status(400).json({ error: { code: 'DONNEES_MANQUANTES', message: 'Référence du dossier ou fichier manquant.' } });
    }
    const result = await addDocumentPublic(q, attachment);
    res.status(201).json(result);
  } catch (e) { next(e); }
});

// Route publique : renvoyer par e-mail le récapitulatif complet du dossier et le lien d'entretien (visio ou sur place)
applicationsRouter.post('/public/resend-summary', async (req, res, next) => {
  try {
    const q = String(req.body?.q || req.body?.code || req.query.q || '');
    const email = req.body?.email ? String(req.body.email) : undefined;
    const result = await resendDossierSummaryEmail(q, email);
    res.json(result);
  } catch (e) { next(e); }
});

// Route pour consulter / télécharger une pièce jointe de dossier candidat
applicationsRouter.get('/attachments/:fileId', async (req, res, next) => {
  try {
    const fileId = path.basename(req.params.fileId);
    const resolvedPath = await ensureLocalFile(fileId, UPLOAD_DIR);
    const filePath = resolvedPath || path.join(UPLOAD_DIR, fileId);
    const filename = String(req.query.filename || fileId);
    const isInline = req.query.inline === 'true';
    const extension = path.extname(filename).toLowerCase();

    if (isInline && extension === '.docx') {
      const mammoth = require('mammoth');
      const result = await mammoth.convertToHtml({ path: filePath });
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      return res.type('html').send(`<!doctype html>
        <html lang="fr">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Aperçu du document</title>
            <style>
              body { margin: 0; padding: 32px 16px; background: #f8fafc; color: #1e293b; font: 16px/1.6 Arial, sans-serif; }
              main { max-width: 900px; margin: 0 auto; padding: 40px; background: white; border: 1px solid #e2e8f0; border-radius: 12px; }
              img { max-width: 100%; height: auto; }
              table { max-width: 100%; border-collapse: collapse; }
              td, th { padding: 6px 10px; border: 1px solid #cbd5e1; }
              @media (max-width: 640px) { main { padding: 20px; } }
            </style>
          </head>
          <body><main>${result.value || '<p>Ce document ne contient pas de texte à afficher.</p>'}</main></body>
        </html>`);
    }

    const inlineMimeTypes: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };

    if (isInline && !inlineMimeTypes[extension]) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      return res.type('html').send(`<!doctype html>
        <html lang="fr">
          <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Aperçu indisponible</title></head>
          <body style="font: 16px Arial, sans-serif; max-width: 640px; margin: 48px auto; padding: 24px; color: #334155;">
            <h1 style="font-size: 20px;">Aperçu indisponible</h1>
            <p>Ce format de fichier ne peut pas être affiché dans le navigateur. Utilisez le bouton « Télécharger » pour l’ouvrir.</p>
          </body>
        </html>`);
    }

    res.sendFile(filePath, {
      headers: {
        'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(filename)}"`,
        ...(isInline ? { 'Content-Type': inlineMimeTypes[extension] } : {}),
      }
    }, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: { code: 'FICHIER_INTROUVABLE', message: 'Fichier introuvable sur le serveur.' } });
      }
    });
  } catch (e) { next(e); }
});

// Routes protégées pour la consultation et la gestion interne
applicationsRouter.use(requireAuth);

applicationsRouter.get('/', async (req, res, next) => {
  try {
    if (!['ADMIN', 'DIRECTION', 'AGENT', 'COACH'].includes(req.auth!.role)) {
      throw new AppError(403, 'Accès non autorisé aux candidatures', 'INTERDIT');
    }
    res.json(await listApplications(listApplicationsSchema.parse(req.query), req.auth!));
  } catch (e) { next(e); }
});

applicationsRouter.get('/:id', async (req, res, next) => {
  try {
    if (!['ADMIN', 'DIRECTION', 'AGENT', 'COACH'].includes(req.auth!.role)) {
      throw new AppError(403, 'Accès non autorisé aux candidatures', 'INTERDIT');
    }
    res.json({ application: await getApplication(idParam.parse(req.params.id), req.auth!) });
  } catch (e) { next(e); }
});

applicationsRouter.patch('/:id', async (req, res, next) => {
  try {
    if (!['ADMIN', 'AGENT', 'DIRECTION'].includes(req.auth!.role)) {
      throw new AppError(403, 'Évaluation et modification des candidatures réservées aux administrateurs et agents IML.', 'INTERDIT');
    }
    const data = updateApplicationSchema.parse(req.body);
    const application = await updateApplication(idParam.parse(req.params.id), data, req.auth!, req.ip);
    res.json({ application });
  } catch (e) { next(e); }
});
