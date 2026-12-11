import { RoleKey } from '@prisma/client';
import { PERMISSIONS, ROLE_DEFINITIONS } from './permissions';

describe('Matrice RBAC', () => {
  const all = new Set<string>(Object.values(PERMISSIONS));

  it('définit chaque rôle du schéma', () => {
    expect(Object.keys(ROLE_DEFINITIONS).sort()).toEqual(Object.values(RoleKey).sort());
  });

  it("n'attribue que des permissions déclarées, sans doublon", () => {
    for (const def of Object.values(ROLE_DEFINITIONS)) {
      expect(def.permissions.every((p) => all.has(p))).toBe(true);
      expect(new Set(def.permissions).size).toBe(def.permissions.length);
    }
  });

  it('isole les permissions plateforme du rôle COMPANY_ADMIN', () => {
    expect(ROLE_DEFINITIONS.COMPANY_ADMIN.permissions.some((p) => p.startsWith('platform_'))).toBe(false);
  });

  it("ne donne pas au HIRING_MANAGER le droit de changer le statut d'une candidature", () => {
    expect(ROLE_DEFINITIONS.HIRING_MANAGER.permissions).not.toContain(PERMISSIONS.APPLICATIONS_UPDATE_STATUS);
  });
});
