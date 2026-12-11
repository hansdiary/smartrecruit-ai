import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AccountType, RoleKey } from '@prisma/client';

/** Contexte authentifié attaché à la requête par JwtAuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  accountType: AccountType;
  role: RoleKey;
  /** Organisation active (null pour SUPER_ADMIN et CANDIDATE). */
  organizationId: string | null;
  /** Famille de refresh token = identifiant de la session courante. */
  sessionFamilyId: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);

export const ClientInfo = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();
    return {
      ipAddress: (req.ip as string | undefined) ?? null,
      userAgent: ((req.headers['user-agent'] as string | undefined) ?? null)?.slice(0, 255) ?? null,
    };
  },
);

export interface ClientInfoData {
  ipAddress: string | null;
  userAgent: string | null;
}
