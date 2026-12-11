import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthUser } from '../decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { Inject } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AccessTokenPayload } from '../../auth/token.service';

/**
 * Vérifie l'access token (Bearer) puis recharge l'état réel en base
 * (compte / membership / organisation suspendus => accès coupé immédiatement,
 * sans attendre l'expiration du token).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Token manquant');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(header.slice(7), {
        secret: this.config.jwt.accessSecret,
      });
    } catch {
      throw new UnauthorizedException('Token invalide ou expiré');
    }
    if (payload.typ !== 'access') throw new UnauthorizedException('Token invalide');

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, status: true, accountType: true },
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Compte indisponible');

    if (user.accountType === 'COMPANY') {
      if (!payload.org) throw new UnauthorizedException('Token invalide');
      const member = await this.prisma.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId: payload.org, userId: user.id } },
        select: { status: true, role: { select: { key: true } }, organization: { select: { status: true } } },
      });
      if (!member || member.status !== 'ACTIVE' || member.organization.status !== 'ACTIVE') {
        throw new UnauthorizedException('Accès à l’organisation indisponible');
      }
      // Le rôle fait foi en base (changement de rôle effectif immédiatement).
      req.user = {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        role: member.role.key,
        organizationId: payload.org,
        sessionFamilyId: payload.fam,
      };
    } else {
      req.user = {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        role: user.accountType === 'PLATFORM' ? 'SUPER_ADMIN' : 'CANDIDATE',
        organizationId: null,
        sessionFamilyId: payload.fam,
      };
    }
    return true;
  }
}
