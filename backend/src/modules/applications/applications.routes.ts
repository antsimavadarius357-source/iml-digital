import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { requireAuth, requirePermission } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { logger } from '../../utils/logger';
import { createApplicationSchema, idParam, listApplicationsSchema, updateApplicationSchema } from './applications.schemas';
import { createApplication, getApplication, listApplications, updateApplication, trackApplicationPublic, resendDossierSummaryEmail, addDocumentPublic } from './applications.service';
import { auditApplicationAutomatically, auditApplicationWithAi, auditPendingApplicationsWithAi } from './ai-audit.service';
import { uploadToCloudStorage, ensureLocalFile } from '../../services/storage.service';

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

    // Sauvegarde vers Supabase Storage en tâche de fond
    try {
      const localFilePath = path.join(UPLOAD_DIR, req.file.filename);
      const buffer = await fs.promises.readFile(localFilePath);
      uploadToCloudStorage(req.file.filename, buffer, req.file.mimetype).catch(() => undefined);
    } catch {
      // Ignorer si lecture échoue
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
    void auditApplicationAutomatically(app.id, req.ip).catch((error) => {
      logger.error({ err: error, applicationId: app.id }, 'Échec de l’analyse IA après soumission');
    });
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

// Route publique : ajouter une pièce justificative complémentaire au dossier
applicationsRouter.post('/public/add-document', async (req, res, next) => {
  try {
    const q = String(req.body?.q || req.body?.code || '');
    const attachment = req.body?.attachment;
    if (!q || !attachment || !attachment.fileId) {
      return res.status(400).json({ error: { code: 'DONNEES_MANQUANTES', message: 'Référence du dossier ou fichier manquant.' } });
    }
    const result = await addDocumentPublic(q, attachment);
    res.status(201).json(result);
    void auditApplicationAutomatically(result.applicationId, req.ip).catch((error) => {
      logger.error({ err: error, applicationId: result.applicationId }, 'Échec de la réanalyse IA après ajout de document');
    });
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
    res.sendFile(filePath, {
      headers: {
        'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(filename)}"`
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

applicationsRouter.post('/ai-audit-pending', async (req, res, next) => {
  try {
    if (!['ADMIN', 'AGENT', 'DIRECTION'].includes(req.auth!.role)) {
      throw new AppError(403, 'L’audit IA des candidatures est réservé aux agents et administrateurs IML.', 'INTERDIT');
    }
    const autoApprove = req.body?.autoApprove !== false;
    res.json(await auditPendingApplicationsWithAi(req.auth!, { autoApprove, ip: req.ip }));
  } catch (e) { next(e); }
});

applicationsRouter.post('/:id/ai-audit', async (req, res, next) => {
  try {
    if (!['ADMIN', 'AGENT', 'DIRECTION'].includes(req.auth!.role)) {
      throw new AppError(403, 'L’audit IA des candidatures est réservé aux agents et administrateurs IML.', 'INTERDIT');
    }
    const id = idParam.parse(req.params.id);
    const autoApprove = Boolean(req.body?.autoApprove);
    const forceApprove = Boolean(req.body?.forceApprove);
    res.json({
      audit: await auditApplicationWithAi(id, req.auth!, { autoApprove, forceApprove, ip: req.ip }),
    });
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
    if (data.applicantData || data.projectData || data.status === 'SOUMISE') {
      void auditApplicationAutomatically(application.id, req.ip).catch((error) => {
        logger.error({ err: error, applicationId: application.id }, 'Échec de la réanalyse IA après modification du dossier');
      });
    }
  } catch (e) { next(e); }
});
