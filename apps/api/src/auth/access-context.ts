import { OrganizationStatus, Prisma, RoleKey } from '@prisma/client';

/** Relations nécessaires pour déterminer le rôle et l'organisation active d'un utilisateur. */
export const ACCESS_INCLUDE = {
  platformRole: true,
  memberships: {
    where: { status: 'ACTIVE' },
    include: { organization: true, role: true },
    orderBy: { joinedAt: 'asc' },
  },
} satisfies Prisma.UserInclude;

export type UserWithAccess = Prisma.UserGetPayload<{ include: typeof ACCESS_INCLUDE }>;

export type AccessContext =
  | {
      ok: true;
      role: RoleKey;
      organization: { id: string; name: string; slug: string } | null;
    }
  | { ok: false; reason: 'ORGANIZATION_SUSPENDED' | 'NO_ACCESS' };

/**
 * Détermine le contexte d'accès :
 * - rôle plateforme (SUPER_ADMIN, CANDIDATE) → pas d'organisation ;
 * - sinon, l'adhésion à l'organisation préférée (session existante) ou la plus ancienne active.
 */
export function resolveAccessContext(user: UserWithAccess, preferredOrganizationId?: string | null): AccessContext {
  if (user.platformRole) {
    return { ok: true, role: user.platformRole.key, organization: null };
  }

  const memberships = preferredOrganizationId
    ? user.memberships.filter((m) => m.organizationId === preferredOrganizationId)
    : user.memberships;

  if (memberships.length === 0) return { ok: false, reason: 'NO_ACCESS' };

  const active = memberships.find((m) => m.organization.status === OrganizationStatus.ACTIVE);
  if (!active) return { ok: false, reason: 'ORGANIZATION_SUSPENDED' };

  const { id, name, slug } = active.organization;
  return { ok: true, role: active.role.key, organization: { id, name, slug } };
}
