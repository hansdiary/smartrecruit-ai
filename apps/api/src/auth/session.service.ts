import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, Session } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/types/request-context';
import { generateOpaqueToken, safeEqualHex, sha256 } from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

/** Délai pendant lequel l'ancien refresh token reste accepté (requêtes concurrentes, plusieurs onglets). */
export const ROTATION_GRACE_MS = 30_000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RevokeReason = 'LOGOUT' | 'LOGOUT_ALL' | 'REVOKED_BY_USER' | 'TOKEN_REUSE' | 'PASSWORD_CHANGED' | 'ACCESS_LOST';

export interface IssuedSession {
  session: Session;
  /** Format "<sessionId>.<secret>" — seul le hash du secret est stocké. */
  refreshToken: string;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly refreshTtlMs: number;
  private readonly accessTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.refreshTtlMs = config.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS') * 24 * 3600 * 1000;
    this.accessTtlSeconds = config.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS');
  }

  async create(
    params: { userId: string; organizationId: string | null; ctx: RequestContext },
  ): Promise<IssuedSession> {
    const secret = generateOpaqueToken();
    const session = await this.prisma.session.create({
      data: {
        userId: params.userId,
        organizationId: params.organizationId,
        refreshTokenHash: sha256(secret),
        userAgent: params.ctx.userAgent,
        ipAddress: params.ctx.ipAddress,
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
      },
    });
    return { session, refreshToken: `${session.id}.${secret}` };
  }

  /**
   * Rotation du refresh token. Si un jeton déjà utilisé est présenté hors délai de grâce,
   * on considère qu'il a été volé : la session entière est révoquée.
   */
  async rotate(rawToken: string | undefined, ctx: RequestContext): Promise<IssuedSession> {
    const invalid = () =>
      new UnauthorizedException({ message: 'Session invalide ou expirée', code: 'SESSION_INVALID' });

    if (!rawToken) throw invalid();
    const [sessionId, secret] = rawToken.split('.');
    if (!sessionId || !secret || !UUID_REGEX.test(sessionId)) throw invalid();

    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) throw invalid();

    const presentedHash = sha256(secret);
    const matchesCurrent = safeEqualHex(presentedHash, session.refreshTokenHash);
    const matchesPreviousInGrace =
      !!session.previousTokenHash &&
      !!session.rotatedAt &&
      Date.now() - session.rotatedAt.getTime() < ROTATION_GRACE_MS &&
      safeEqualHex(presentedHash, session.previousTokenHash);

    if (!matchesCurrent && !matchesPreviousInGrace) {
      await this.revoke(session.id, 'TOKEN_REUSE');
      await this.audit.log({
        action: 'auth.refresh_token_reuse',
        actorId: session.userId,
        organizationId: session.organizationId,
        entityType: 'session',
        entityId: session.id,
        ipAddress: ctx.ipAddress,
      });
      this.logger.warn({ sessionId: session.id }, 'Réutilisation de refresh token détectée');
      throw new UnauthorizedException({ message: 'Session révoquée', code: 'TOKEN_REUSE' });
    }

    const newSecret = generateOpaqueToken();
    const data: Prisma.SessionUpdateInput = {
      refreshTokenHash: sha256(newSecret),
      lastUsedAt: new Date(),
      expiresAt: new Date(Date.now() + this.refreshTtlMs),
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    };
    if (matchesCurrent) {
      data.previousTokenHash = session.refreshTokenHash;
      data.rotatedAt = new Date();
    }
    const updated = await this.prisma.session.update({ where: { id: session.id }, data });
    return { session: updated, refreshToken: `${updated.id}.${newSecret}` };
  }

  async revoke(sessionId: string, reason: RevokeReason): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await this.markRevoked([sessionId]);
  }

  async revokeAllForUser(userId: string, reason: RevokeReason, exceptSessionId?: string): Promise<number> {
    const where: Prisma.SessionWhereInput = {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    };
    const active = await this.prisma.session.findMany({ where, select: { id: true } });
    if (active.length === 0) return 0;
    await this.prisma.session.updateMany({
      where: { id: { in: active.map((s) => s.id) } },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await this.markRevoked(active.map((s) => s.id));
    return active.length;
  }

  listActive(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true, expiresAt: true },
    });
  }

  /** Consulté à chaque requête par le JwtAuthGuard. */
  async isRevoked(sessionId: string): Promise<boolean> {
    return (await this.redis.client.exists(this.revokedKey(sessionId))) === 1;
  }

  /**
   * Les JWT d'accès restent valides jusqu'à expiration : on garde donc en Redis la liste
   * des sessions révoquées pendant la durée de vie d'un jeton d'accès.
   */
  private async markRevoked(sessionIds: string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    const pipeline = this.redis.client.pipeline();
    for (const id of sessionIds) pipeline.set(this.revokedKey(id), '1', 'EX', this.accessTtlSeconds);
    await pipeline.exec();
  }

  private revokedKey(sessionId: string): string {
    return `auth:revoked-session:${sessionId}`;
  }
}
