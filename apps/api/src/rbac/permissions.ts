import { RoleKey, RoleScope } from '@prisma/client';

/**
 * Catalogue unique des permissions ("ressource:action").
 * Source de vérité utilisée par le seed ET par le code (@RequirePermissions).
 * Les permissions des modules futurs sont déclarées dès maintenant pour figer le modèle RBAC.
 */
export const PERMISSIONS = {
  // Profil & sessions (Module A)
  PROFILE_READ: 'profile:read',
  PROFILE_UPDATE: 'profile:update',
  SESSIONS_MANAGE: 'sessions:manage',

  // Organisation (Module B)
  ORGANIZATION_READ: 'organization:read',
  ORGANIZATION_UPDATE: 'organization:update',
  MEMBERS_READ: 'members:read',
  MEMBERS_INVITE: 'members:invite',
  MEMBERS_MANAGE: 'members:manage',
  SUBSCRIPTION_READ: 'subscription:read',

  // Offres (Module C)
  JOBS_READ: 'jobs:read',
  JOBS_CREATE: 'jobs:create',
  JOBS_UPDATE: 'jobs:update',
  JOBS_PUBLISH: 'jobs:publish',
  JOBS_ARCHIVE: 'jobs:archive',

  // Candidatures (Module D)
  APPLICATIONS_READ: 'applications:read',
  APPLICATIONS_UPDATE_STATUS: 'applications:update_status',
  APPLICATIONS_COMMENT: 'applications:comment',

  // IA (Modules E/F)
  AI_MATCHING_READ: 'ai_matching:read',
  AI_EXTRACTION_CORRECT: 'ai_extraction:correct',
  AI_ASSISTANT_USE: 'ai_assistant:use',

  // Entretiens (Module G)
  INTERVIEWS_READ: 'interviews:read',
  INTERVIEWS_MANAGE: 'interviews:manage',
  INTERVIEWS_EVALUATE: 'interviews:evaluate',

  // Statistiques (Module H)
  ANALYTICS_READ: 'analytics:read',

  // Espace candidat (Module D)
  CANDIDATE_PROFILE_MANAGE: 'candidate_profile:manage',
  CANDIDATE_APPLY: 'candidate:apply',
  CANDIDATE_APPLICATIONS_READ: 'candidate_applications:read',

  // Plateforme (Module J)
  PLATFORM_ORGANIZATIONS_MANAGE: 'platform_organizations:manage',
  PLATFORM_USERS_MANAGE: 'platform_users:manage',
  PLATFORM_PLANS_MANAGE: 'platform_plans:manage',
  PLATFORM_SUBSCRIPTIONS_READ: 'platform_subscriptions:read',
  PLATFORM_ANALYTICS_READ: 'platform_analytics:read',
  PLATFORM_AUDIT_READ: 'platform_audit:read',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;
const SELF = [P.PROFILE_READ, P.PROFILE_UPDATE, P.SESSIONS_MANAGE];

export const ROLE_DEFINITIONS: Record<
  RoleKey,
  { name: string; scope: RoleScope; description: string; permissions: PermissionKey[] }
> = {
  SUPER_ADMIN: {
    name: 'Super administrateur',
    scope: RoleScope.PLATFORM,
    description: 'Administration globale de la plateforme',
    permissions: [
      ...SELF,
      P.PLATFORM_ORGANIZATIONS_MANAGE,
      P.PLATFORM_USERS_MANAGE,
      P.PLATFORM_PLANS_MANAGE,
      P.PLATFORM_SUBSCRIPTIONS_READ,
      P.PLATFORM_ANALYTICS_READ,
      P.PLATFORM_AUDIT_READ,
    ],
  },
  COMPANY_ADMIN: {
    name: "Administrateur d'entreprise",
    scope: RoleScope.ORGANIZATION,
    description: "Administration complète de l'organisation",
    permissions: [
      ...SELF,
      P.ORGANIZATION_READ,
      P.ORGANIZATION_UPDATE,
      P.MEMBERS_READ,
      P.MEMBERS_INVITE,
      P.MEMBERS_MANAGE,
      P.SUBSCRIPTION_READ,
      P.JOBS_READ,
      P.JOBS_CREATE,
      P.JOBS_UPDATE,
      P.JOBS_PUBLISH,
      P.JOBS_ARCHIVE,
      P.APPLICATIONS_READ,
      P.APPLICATIONS_UPDATE_STATUS,
      P.APPLICATIONS_COMMENT,
      P.AI_MATCHING_READ,
      P.AI_EXTRACTION_CORRECT,
      P.AI_ASSISTANT_USE,
      P.INTERVIEWS_READ,
      P.INTERVIEWS_MANAGE,
      P.INTERVIEWS_EVALUATE,
      P.ANALYTICS_READ,
    ],
  },
  RECRUITER: {
    name: 'Recruteur',
    scope: RoleScope.ORGANIZATION,
    description: 'Gestion des offres et des candidatures',
    permissions: [
      ...SELF,
      P.ORGANIZATION_READ,
      P.MEMBERS_READ,
      P.JOBS_READ,
      P.JOBS_CREATE,
      P.JOBS_UPDATE,
      P.JOBS_PUBLISH,
      P.JOBS_ARCHIVE,
      P.APPLICATIONS_READ,
      P.APPLICATIONS_UPDATE_STATUS,
      P.APPLICATIONS_COMMENT,
      P.AI_MATCHING_READ,
      P.AI_EXTRACTION_CORRECT,
      P.AI_ASSISTANT_USE,
      P.INTERVIEWS_READ,
      P.INTERVIEWS_MANAGE,
      P.INTERVIEWS_EVALUATE,
      P.ANALYTICS_READ,
    ],
  },
  HIRING_MANAGER: {
    name: 'Manager recruteur',
    scope: RoleScope.ORGANIZATION,
    description: 'Consultation et évaluation des candidats',
    permissions: [
      ...SELF,
      P.ORGANIZATION_READ,
      P.JOBS_READ,
      P.APPLICATIONS_READ,
      P.APPLICATIONS_COMMENT,
      P.AI_MATCHING_READ,
      P.AI_ASSISTANT_USE,
      P.INTERVIEWS_READ,
      P.INTERVIEWS_EVALUATE,
    ],
  },
  CANDIDATE: {
    name: 'Candidat',
    scope: RoleScope.PLATFORM,
    description: 'Consultation des offres et suivi de ses candidatures',
    permissions: [...SELF, P.CANDIDATE_PROFILE_MANAGE, P.CANDIDATE_APPLY, P.CANDIDATE_APPLICATIONS_READ],
  },
};
