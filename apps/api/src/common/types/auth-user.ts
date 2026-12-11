import { RoleKey } from '@prisma/client';

/** Identité attachée à la requête après validation du JWT d'accès. */
export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
  /** Organisation active : toutes les requêtes métier sont filtrées sur cette valeur. */
  organizationId: string | null;
  role: RoleKey;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  org: string | null;
  role: RoleKey;
}
