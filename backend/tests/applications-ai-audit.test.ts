import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, updateApplicationMock, sendMissingInfoEmailMock } = vi.hoisted(() => ({
  prismaMock: {
    application: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
  updateApplicationMock: vi.fn(),
  sendMissingInfoEmailMock: vi.fn(),
}));

vi.mock('../src/database/prisma', () => ({ prisma: prismaMock }));
vi.mock('../src/modules/applications/applications.service', () => ({
  getApplication: vi.fn(),
  updateApplication: updateApplicationMock,
}));
vi.mock('../src/modules/email/email.service', () => ({
  sendApplicationMissingInformationEmail: sendMissingInfoEmailMock,
}));

import { auditApplicationWithAi } from '../src/modules/applications/ai-audit.service';

function makeApplication(overrides: Record<string, unknown> = {}) {
  return {
    id: 'application-id',
    seqNumber: 12,
    status: 'SOUMISE',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    beneficiaryId: null,
    evaluationNotes: null,
    applicantData: {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.org',
      phone: '+241 060000000',
      structureType: 'PME',
      companyName: 'Analytical Engines',
      rccm: 'RCCM-12345',
      nif: 'NIF-12345',
    },
    projectData: {
      title: 'Analytical Engines',
      description: 'Un projet détaillé de développement et de commercialisation.',
      sector: 'Technologie',
      stage: 'DEMARRAGE',
      needs: ['financement'],
      documents: [{
        originalName: 'statuts.pdf',
        fileId: 'https://storage.example/statuts.pdf',
        size: 1024,
      }],
    },
    ...overrides,
  };
}

describe('Contrôle automatique de complétude des candidatures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.application.findMany.mockResolvedValue([]);
    prismaMock.application.update.mockResolvedValue({});
    prismaMock.auditLog.create.mockResolvedValue({});
    updateApplicationMock.mockResolvedValue({ status: 'ACCEPTEE' });
    sendMissingInfoEmailMock.mockResolvedValue({ success: true, simulated: false });
  });

  it('ne transforme pas une candidature complète en admission automatique', async () => {
    prismaMock.application.findUnique.mockResolvedValue(makeApplication());

    const result = await auditApplicationWithAi('application-id', null);

    expect(result.approved).toBe(false);
    expect(result.autoApproveEligible).toBe(false);
    expect(result.verdict).toBe('A_EVALUER');
    expect(result.newStatus).toBe('EN_COURS_EXAMEN');
    expect(updateApplicationMock).not.toHaveBeenCalled();
    expect(sendMissingInfoEmailMock).not.toHaveBeenCalled();
  });

  it('demande par e-mail les réponses obligatoires manquantes dans la candidature', async () => {
    prismaMock.application.findUnique.mockResolvedValue(makeApplication({
      projectData: {
        title: 'Analytical Engines',
        description: '',
        sector: 'Technologie',
        stage: 'DEMARRAGE',
        needs: ['financement'],
        documents: [],
      },
    }));

    const result = await auditApplicationWithAi('application-id', null);

    expect(result.approved).toBe(false);
    expect(result.verdict).toBe('A_COMPLETER');
    expect(result.newStatus).toBe('EN_COURS_EXAMEN');
    expect(sendMissingInfoEmailMock).toHaveBeenCalledWith(expect.objectContaining({
      recipientEmail: 'ada@example.org',
      missingItems: expect.arrayContaining([expect.stringContaining('Présentation des activités et défis')]),
    }));
    expect(updateApplicationMock).not.toHaveBeenCalled();
  });

  it('n’évalue pas l’identité ni les coordonnées comme critères de candidature', async () => {
    prismaMock.application.findUnique.mockResolvedValue(makeApplication({
      applicantData: {
        structureType: 'PME',
        companyName: 'Analytical Engines',
      },
    }));

    const result = await auditApplicationWithAi('application-id', null);

    expect(result.verdict).toBe('A_EVALUER');
    expect(result.checks.map((check) => check.id)).not.toContain('identity_name');
    expect(result.checks.map((check) => check.id)).not.toContain('contact_valid');
    expect(sendMissingInfoEmailMock).not.toHaveBeenCalled();
  });
});
