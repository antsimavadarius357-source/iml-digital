/**
 * ============================================================================
 * MATRICE DES RÔLES ET PERMISSIONS — RBAC (permissions.ts)
 * ============================================================================
 * C'est ici que sont définis les droits exacts de chaque profil utilisateur.
 * Pour donner ou retirer un droit à un rôle (ex: COACH, AGENT, DIRECTION) :
 * modifier simplement le tableau correspondant dans `ROLE_PERMISSIONS` ci-dessous.
 * Les permissions sont vérifiées côté serveur (middleware `requirePermission`)
 * ET renvoyées au frontend dans `user.permissions`.
 * ============================================================================
 */
export const ROLE_CODES = ['ADMIN', 'DIRECTION', 'AGENT', 'COACH', 'FORMATEUR', 'BENEFICIAIRE'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

/**
 * Source de vérité des permissions (appliquées côté serveur par requirePermission).
 * Étendue module par module en phase 4.
 */
export const PERMISSIONS = [
  'dashboard:read',
  'dashboard:global',
  'users:manage',
  'audit:read',
  'beneficiaries:read',
  'beneficiaries:write',
  'beneficiaries:export',
  'applications:review',
  'pathways:manage',
  'appointments:manage',
  'documents:read',
  'training:manage',
  'contacts:read',
  'reports:read',
  'settings:manage',
  'portal:access',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<RoleCode, readonly Permission[]> = {
  ADMIN: [
    'dashboard:read', 'dashboard:global', 'users:manage', 'audit:read', 'settings:manage',
    'beneficiaries:read', 'beneficiaries:write', 'beneficiaries:export', 'applications:review',
    'pathways:manage', 'appointments:manage', 'documents:read', 'contacts:read', 'reports:read', 'training:manage',
  ],
  DIRECTION: [
    'dashboard:read',
    'dashboard:global',
    'users:manage',
    'reports:read',
    'audit:read',
    'beneficiaries:read',
    'beneficiaries:write',
    'beneficiaries:export',
    'applications:review',
    'pathways:manage',
    'appointments:manage',
    'documents:read',
    'contacts:read',
    'training:manage',
  ],
  AGENT: [
    'dashboard:read', 'dashboard:global', 'users:manage', 'beneficiaries:read', 'beneficiaries:write', 'beneficiaries:export',
    'applications:review', 'pathways:manage', 'appointments:manage', 'documents:read', 'contacts:read', 'settings:manage',
    'audit:read',
  ],
  COACH: ['dashboard:read', 'beneficiaries:read', 'beneficiaries:write', 'pathways:manage', 'appointments:manage', 'documents:read', 'contacts:read'],
  FORMATEUR: ['dashboard:read', 'training:manage', 'documents:read'],
  BENEFICIAIRE: ['dashboard:read', 'portal:access'],
};

export function permissionsFor(role: string): readonly Permission[] {
  return ROLE_PERMISSIONS[role as RoleCode] ?? [];
}
