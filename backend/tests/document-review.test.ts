import { describe, expect, it } from 'vitest';
import { canTransmitApplicationToPlanning } from '../src/modules/applications/document-review.service';

describe('Contrôle documentaire : accès à la planification', () => {
  it.each(['AUTORISE_A_PROGRAMMER', 'VERIFIE_PAR_AGENT'])('autorise le statut %s', (status) => {
    expect(canTransmitApplicationToPlanning({
      projectData: { documentReview: { status } },
    })).toBe(true);
  });

  it.each(['A_COMPLETER', 'A_VERIFIER_HUMAIN', 'ERREUR_TECHNIQUE', undefined])(
    'bloque le statut %s',
    (status) => {
      expect(canTransmitApplicationToPlanning({
        projectData: status ? { documentReview: { status } } : {},
      })).toBe(false);
    },
  );
});
