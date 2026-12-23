import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'production';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.DATABASE_URL = 'postgresql://test';
process.env.SESSION_SECRET = 'x'.repeat(40);

const storage = vi.hoisted(() => ({
  uploadToCloudStorage: vi.fn(),
  ensureLocalFile: vi.fn(),
  isCloudStorageEnabled: vi.fn(),
}));

vi.mock('../src/config/env', () => ({ env: { NODE_ENV: 'production' }, isProduction: true }));
vi.mock('../src/services/storage.service', () => storage);
vi.mock('../src/modules/applications/applications.service', () => ({
  createApplication: vi.fn(),
  getApplication: vi.fn(),
  listApplications: vi.fn(),
  updateApplication: vi.fn(),
  trackApplicationPublic: vi.fn(),
  resendDossierSummaryEmail: vi.fn(),
  addDocumentPublic: vi.fn(),
}));
vi.mock('../src/middleware/auth', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requirePermission: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

describe('Téléversement des pièces de candidature', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.isCloudStorageEnabled.mockReturnValue(false);
  });

  it('refuse en production un dépôt sans stockage permanent', async () => {
    const { applicationsRouter } = await import('../src/modules/applications/applications.routes');
    const app = express();
    app.use('/api/v1/applications', applicationsRouter);

    const response = await request(app)
      .post('/api/v1/applications/public/attachments')
      .attach('file', Buffer.from('pdf test'), { filename: 'piece.pdf', contentType: 'application/pdf' });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('STOCKAGE_INDISPONIBLE');
    expect(storage.uploadToCloudStorage).not.toHaveBeenCalled();
  });
});
