import { Router } from 'express';
import { prisma } from '../../database/prisma';
import { ensureBucket, isCloudStorageEnabled } from '../../services/storage.service';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const storageConfigured = isCloudStorageEnabled();
    const storageReady = storageConfigured ? await ensureBucket() : false;
    res.json({
      status: storageReady ? 'ok' : 'degraded',
      database: 'ok',
      storage: storageReady ? 'ok' : storageConfigured ? 'bucket_indisponible' : 'non_configure',
    });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'indisponible' });
  }
});
