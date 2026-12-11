import { RoleKey } from '@prisma/client';

/** Catalogue unique des permissions (utilisé par le seed ET par les décorateurs). */
export const PERMISSIONS = {
  PLATFORM_MANAGE: 'platform:manage',
  AUDIT_READ: 'audit:read',
  USERS_READ: 'users:read',
  USERS_WRITE: 'users:write',
  ORG_READ: 'organization:read',
  ORG_WRITE: 'organization:write',
  MEMBERS_INVITE: 'members:invite',
  JOBS_READ: 'jobs:read',
  JOBS_WRITE: 'jobs:write',
  JOBS_PUBLISH: 'jobs:publish',
  APPLICATIONS_READ: 'applications:read',
  APPLICATIONS_WRITE: 'applications:write',
  APPLICATIONS_OWN: 'applications:own',
  INTERVIEWS_READ: 'interviews:read',
  INTERVIEWS_WRITE: 'interviews:write',
  INTERVIEWS_EVALUATE: 'interviews:evaluate',
  ANALYTICS_READ: 'analytics:read',
  AI_USE: 'ai:use',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

/** Matrice rôle -> permissions. Source de vérité synchronisée en base par le seed. */
export const ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  SUPER_ADMIN: [P.PLATFORM_MANAGE, P.AUDIT_READ, P.USERS_READ, P.USERS_WRITE, P.ORG_READ],
  COMPANY_ADMIN: [
    P.USERS_READ, P.USERS_WRITE, P.ORG_READ, P.ORG_WRITE, P.MEMBERS_INVITE,
    P.JOBS_READ, P.JOBS_WRITE, P.JOBS_PUBLISH,
    P.APPLICATIONS_READ, P.APPLICATIONS_WRITE,
    P.INTERVIEWS_READ, P.INTERVIEWS_WRITE, P.INTERVIEWS_EVALUATE,
    P.ANALYTICS_READ, P.AI_USE, P.AUDIT_READ,
  ],
  RECRUITER: [
    P.USERS_READ, P.ORG_READ,
    P.JOBS_READ, P.JOBS_WRITE, P.JOBS_PUBLISH,
    P.APPLICATIONS_READ, P.APPLICATIONS_WRITE,
    P.INTERVIEWS_READ, P.INTERVIEWS_WRITE, P.INTERVIEWS_EVALUATE,
    P.ANALYTICS_READ, P.AI_USE,
  ],
  HIRING_MANAGER: [
    P.ORG_READ, P.JOBS_READ, P.APPLICATIONS_READ,
    P.INTERVIEWS_READ, P.INTERVIEWS_EVALUATE, P.AI_USE,
  ],
  CANDIDATE: [P.JOBS_READ, P.APPLICATIONS_OWN],
};

export const ROLE_LABELS: Record<RoleKey, string> = {
  SUPER_ADMIN: 'Administrateur global',
  COMPANY_ADMIN: "Administrateur d'entreprise",
  RECRUITER: 'Recruteur',
  HIRING_MANAGER: 'Responsable du recrutement',
  CANDIDATE: 'Candidat',
};
