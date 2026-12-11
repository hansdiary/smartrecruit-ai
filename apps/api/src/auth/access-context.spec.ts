import { OrganizationStatus, RoleKey } from '@prisma/client';
import { resolveAccessContext, UserWithAccess } from './access-context';

function membership(orgId: string, status: OrganizationStatus, role: RoleKey) {
  return {
    organizationId: orgId,
    organization: { id: orgId, name: `Org ${orgId}`, slug: `org-${orgId}`, status },
    role: { key: role },
  };
}

function user(partial: Partial<UserWithAccess>): UserWithAccess {
  return { platformRole: null, memberships: [], ...partial } as unknown as UserWithAccess;
}

describe('resolveAccessContext', () => {
  it('donne le rôle plateforme sans organisation', () => {
    const ctx = resolveAccessContext(user({ platformRole: { key: RoleKey.CANDIDATE } as never }));
    expect(ctx).toEqual({ ok: true, role: RoleKey.CANDIDATE, organization: null });
  });

  it('choisit la première organisation active', () => {
    const ctx = resolveAccessContext(
      user({
        memberships: [
          membership('a', OrganizationStatus.SUSPENDED, RoleKey.RECRUITER),
          membership('b', OrganizationStatus.ACTIVE, RoleKey.HIRING_MANAGER),
        ] as never,
      }),
    );
    expect(ctx).toEqual({
      ok: true,
      role: RoleKey.HIRING_MANAGER,
      organization: { id: 'b', name: 'Org b', slug: 'org-b' },
    });
  });

  it("respecte l'organisation de la session et refuse si elle est suspendue", () => {
    const u = user({
      memberships: [
        membership('a', OrganizationStatus.SUSPENDED, RoleKey.RECRUITER),
        membership('b', OrganizationStatus.ACTIVE, RoleKey.RECRUITER),
      ] as never,
    });
    expect(resolveAccessContext(u, 'a')).toEqual({ ok: false, reason: 'ORGANIZATION_SUSPENDED' });
  });

  it("refuse l'accès sans adhésion ni rôle plateforme", () => {
    expect(resolveAccessContext(user({}))).toEqual({ ok: false, reason: 'NO_ACCESS' });
  });
});
