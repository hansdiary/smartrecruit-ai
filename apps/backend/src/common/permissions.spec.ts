import { PERMISSIONS, ROLE_PERMISSIONS } from './permissions';

describe('matrice RBAC', () => {
  const catalogue = new Set<string>(Object.values(PERMISSIONS));

  it('ne référence que des permissions existantes', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      for (const p of perms) expect(catalogue.has(p)).toBe(true);
    }
  });
  it("seul SUPER_ADMIN gère la plateforme", () => {
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      expect(perms.includes('platform:manage')).toBe(role === 'SUPER_ADMIN');
    }
  });
  it('un candidat ne lit pas les utilisateurs ni les candidatures des autres', () => {
    expect(ROLE_PERMISSIONS.CANDIDATE).not.toContain('users:read');
    expect(ROLE_PERMISSIONS.CANDIDATE).not.toContain('applications:read');
  });
  it("le hiring manager ne peut pas modifier les offres", () => {
    expect(ROLE_PERMISSIONS.HIRING_MANAGER).not.toContain('jobs:write');
  });
});
