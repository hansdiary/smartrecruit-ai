import { RoleKey } from '@prisma/client';

export interface AuthUserView {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleKey;
  organization: { id: string; name: string; slug: string } | null;
  permissions: string[];
}

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  user: AuthUserView;
  /** Jamais renvoyé dans le corps de la réponse : posé en cookie httpOnly par le contrôleur. */
  refreshToken: string;
}

export type AuthResponse = Omit<AuthResult, 'refreshToken'>;
