import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { SessionService } from '../../auth/session.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AccessTokenPayload, AuthenticatedUser } from '../types/auth-user';

/**
 * Guard global : toute route est protégée sauf si elle est marquée @Public().
 * Vérifie la signature du JWT d'accès puis que sa session n'a pas été révoquée (liste Redis).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException({ message: 'Authentification requise', code: 'UNAUTHENTICATED' });
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException({ message: 'Jeton invalide ou expiré', code: 'TOKEN_INVALID' });
    }

    if (await this.sessions.isRevoked(payload.sid)) {
      throw new UnauthorizedException({ message: 'Session révoquée', code: 'SESSION_REVOKED' });
    }

    request.user = {
      userId: payload.sub,
      sessionId: payload.sid,
      organizationId: payload.org,
      role: payload.role,
    };
    return true;
  }
}
