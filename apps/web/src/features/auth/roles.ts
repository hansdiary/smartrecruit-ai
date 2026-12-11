import type { RoleKey } from '@/lib/types';

/** Chaque rôle a son propre espace ; HIRING_MANAGER partage l'espace recrutement. */
export const ROLE_SPACES: Record<RoleKey, { path: string; label: string; roleLabel: string }> = {
  SUPER_ADMIN: { path: '/admin', label: 'Administration de la plateforme', roleLabel: 'Super administrateur' },
  COMPANY_ADMIN: { path: '/company', label: 'Administration de l’entreprise', roleLabel: 'Administrateur' },
  RECRUITER: { path: '/recruitment', label: 'Espace recrutement', roleLabel: 'Recruteur' },
  HIRING_MANAGER: { path: '/recruitment', label: 'Espace recrutement', roleLabel: 'Manager recruteur' },
  CANDIDATE: { path: '/candidate', label: 'Espace candidat', roleLabel: 'Candidat' },
};

export const homePathFor = (role: RoleKey) => ROLE_SPACES[role].path;
