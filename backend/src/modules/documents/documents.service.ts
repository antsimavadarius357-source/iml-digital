import fs from 'node:fs/promises';
import nodeFs from 'node:fs';
import path from 'node:path';
import { prisma } from '../../database/prisma';
import type { AuthContext } from '../../middleware/auth';
import type { z } from 'zod';
import type { documentUploadSchema, documentStatusSchema } from './documents.schemas';
import { AppError } from '../../middleware/error';
import { scopeWhere, fileNumber } from '../beneficiaries/beneficiaries.service';
import { sendDocumentStatusEmail } from '../email/email.service';
import {
  uploadToCloudStorage,
  ensureLocalFile,
  deleteFromCloudStorage,
  isCloudStorageEnabled,
} from '../../services/storage.service';
import { isProduction } from '../../config/env';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
if (!nodeFs.existsSync(UPLOAD_DIR)) {
  nodeFs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

type UploadedFile = { filename: string; originalname: string; mimetype: string; size: number };

/** Vérifie que l'utilisateur a accès au dossier (même périmètre que la fiche bénéficiaire). */
async function assertBeneficiaryAccess(beneficiaryId: string, auth: AuthContext) {
  const b = await prisma.beneficiary.findFirst({ where: { id: beneficiaryId, ...scopeWhere(auth) }, select: { id: true } });
  if (!b) throw new AppError(404, 'Dossier introuvable ou accès refusé', 'INTROUVABLE');
}

async function assertDocumentAccess(id: string, auth: AuthContext) {
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) throw new AppError(404, 'Document introuvable', 'INTROUVABLE');
  if (doc.ownerType === 'BENEFICIARY') await assertBeneficiaryAccess(doc.ownerId, auth);
  return doc;
}

/**
 * Liste les documents :
 *  - d'un dossier précis si ownerId est fourni,
 *  - sinon, de tous les dossiers accessibles à l'utilisateur (page « Documents »).
 */
export async function listDocuments(auth: AuthContext, ownerId?: string) {
  let ownerIds: string[];
  if (ownerId) {
    await assertBeneficiaryAccess(ownerId, auth);
    ownerIds = [ownerId];
  } else {
    const accessible = await prisma.beneficiary.findMany({ where: scopeWhere(auth), select: { id: true } });
    ownerIds = accessible.map((b) => b.id);
  }
  if (ownerIds.length === 0) return [];

  const docs = await prisma.document.findMany({
    where: { ownerType: 'BENEFICIARY', ownerId: { in: ownerIds } },
    include: { uploadedBy: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: 'desc' },
  });

  // Enrichissement avec l'identité du bénéficiaire
  const beneficiaries = await prisma.beneficiary.findMany({
    where: { id: { in: [...new Set(docs.map((d) => d.ownerId))] } },
    select: {
      id: true, fileSeq: true, createdAt: true, firstName: true, lastName: true, phone: true, email: true,
      projects: { select: { name: true }, take: 1, orderBy: { createdAt: 'asc' } },
    },
  });
  const byId = new Map(beneficiaries.map((b) => [b.id, b]));

  return docs.map((d) => {
    const b = byId.get(d.ownerId);
    return {
      ...d,
      beneficiary: b
        ? {
            id: b.id,
            fileNumber: fileNumber(b),
            firstName: b.firstName,
            lastName: b.lastName,
            phone: b.phone,
            email: b.email,
            companyName: b.projects[0]?.name ?? null,
          }
        : null,
    };
  });
}

export async function uploadDocument(data: z.infer<typeof documentUploadSchema>, file: UploadedFile, auth: AuthContext) {
  if (data.ownerType === 'BENEFICIARY') await assertBeneficiaryAccess(data.ownerId, auth);
  const localFilePath = path.join(UPLOAD_DIR, file.filename);
  try {
    if (isProduction && !isCloudStorageEnabled()) {
      throw new AppError(503, 'Le stockage permanent est indisponible. Le document n’a pas été enregistré.', 'STOCKAGE_INDISPONIBLE');
    }
    const buffer = await fs.readFile(localFilePath);
    const cloudKey = await uploadToCloudStorage(file.filename, buffer, file.mimetype);
    if (!cloudKey && isProduction) {
      throw new AppError(503, 'Le stockage permanent est indisponible. Le document n’a pas été enregistré.', 'STOCKAGE_INDISPONIBLE');
    }
  } catch (err) {
    await fs.unlink(localFilePath).catch(() => undefined);
    throw err;
  }

  const doc = await prisma.document.create({
    data: {
      ...data,
      filePath: file.filename,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      uploadedById: auth.userId,
    },
  });
  if (data.ownerType === 'BENEFICIARY') {
    await prisma.beneficiary.update({ where: { id: data.ownerId }, data: { lastActivityAt: new Date() } });
  }

  return doc;
}

/**
 * Ré-importe ou remplace le fichier binaire d'un document existant.
 * Utile pour réparer un document dont le fichier local a été effacé ou pour mettre à jour une pièce obsolète.
 */
export async function reuploadDocumentFile(id: string, file: UploadedFile, auth: AuthContext) {
  const existing = await assertDocumentAccess(id, auth);
  const canManage = ['ADMIN', 'DIRECTION', 'AGENT'].includes(auth.role) || existing.uploadedById === auth.userId;
  if (!canManage) {
    throw new AppError(403, 'Seul l’administrateur, la direction ou l’auteur peut remplacer ce document', 'INTERDIT');
  }

  const localFilePath = path.join(UPLOAD_DIR, file.filename);
  if (isProduction && !isCloudStorageEnabled()) {
    await fs.unlink(localFilePath).catch(() => undefined);
    throw new AppError(503, 'La copie permanente du document n’a pas pu être enregistrée. Réessayez plus tard.', 'STOCKAGE_INDISPONIBLE');
  }
  const buffer = await fs.readFile(localFilePath);
  const cloudKey = await uploadToCloudStorage(file.filename, buffer, file.mimetype);
  if (!cloudKey && isProduction) {
    await fs.unlink(localFilePath).catch(() => undefined);
    throw new AppError(503, 'La copie permanente du document n’a pas pu être enregistrée. Réessayez plus tard.', 'STOCKAGE_INDISPONIBLE');
  }

  // Mise à jour de la fiche du document
  try {
    const updated = await prisma.document.update({
      where: { id },
      data: {
        filePath: file.filename,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        uploadedById: auth.userId,
      },
    });

    if (existing.filePath && existing.filePath !== file.filename) {
      await fs.unlink(path.join(UPLOAD_DIR, path.basename(existing.filePath))).catch(() => undefined);
      await deleteFromCloudStorage(existing.filePath);
    }
    return updated;
  } catch (err) {
    await fs.unlink(localFilePath).catch(() => undefined);
    await deleteFromCloudStorage(file.filename);
    throw err;
  }
}

export async function updateDocumentStatus(id: string, data: z.infer<typeof documentStatusSchema>, auth: AuthContext) {
  const existing = await assertDocumentAccess(id, auth);
  const updated = await prisma.document.update({ where: { id }, data: { status: data.status } });

  if (existing.ownerType === 'BENEFICIARY') {
    prisma.beneficiary.findUnique({
      where: { id: existing.ownerId },
      include: { projects: { select: { name: true } } },
    }).then((ben) => {
      if (ben && ben.email && ben.email.includes('@') && !ben.email.endsWith('.local')) {
        sendDocumentStatusEmail({
          recipientEmail: ben.email,
          recipientName: `${ben.firstName} ${ben.lastName}`.trim(),
          companyName: ben.projects?.[0]?.name || undefined,
          referenceCode: fileNumber(ben),
          documentTitle: updated.title,
          documentCategory: updated.category,
          status: updated.status as 'VALIDE' | 'REFUSE' | 'EN_ATTENTE',
        }).catch((err) => console.error('[EMAIL DOCUMENT STATUS ERROR]', err));
      }
    }).catch(() => {});
  }

  return updated;
}

export async function getDocumentForDownload(id: string, auth: AuthContext) {
  return assertDocumentAccess(id, auth);
}

export async function deleteDocument(id: string, auth: AuthContext) {
  const doc = await assertDocumentAccess(id, auth);
  const canManage = ['ADMIN', 'DIRECTION', 'AGENT'].includes(auth.role) || doc.uploadedById === auth.userId;
  if (!canManage) throw new AppError(403, 'Seul l’auteur du dépôt ou un agent peut supprimer ce document', 'INTERDIT');
  await prisma.document.delete({ where: { id } });
  await fs.unlink(path.join(UPLOAD_DIR, path.basename(doc.filePath))).catch(() => undefined);
  await deleteFromCloudStorage(doc.filePath).catch(() => undefined);
}
