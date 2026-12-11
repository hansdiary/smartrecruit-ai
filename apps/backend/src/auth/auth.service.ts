import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable,
  NotFoundException, UnauthorizedException,
} from '@nestjs/common';
import { LoginFailureReason, Prisma, RoleKey, TokenPurpose, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { RbacService } from '../rbac/rbac.service';
import { APP_CONFIG, AppConfig } from '../config/configuration';
import { generateOpaqueToken, sha256 } from '../common/utils/crypto';
import { slugify, withRandomSuffix } from '../common/utils/slug';
import { ClientInfoData } from '../common/decorators/current-user.decorator';
import { RegisterCandidateDto, RegisterCompanyDto } from './dto/auth.dto';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  accountType: string;
  role: RoleKey;
  organization: { id: string; name: string; slug: string } | null;
  permissions: string[];
  emailVerified: boolean;
}

interface LoginContext {
  role: RoleKey;
  organizationId: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly rbac: RbacService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  // ───────────────────────── Inscription ─────────────────────────

  async registerCompany(dto: RegisterCompanyDto, client: ClientInfoData) {
    await this.assertEmailFree(dto.email);
    const passwordHash = await this.passwords.hash(dto.password);

    const [adminRole, plan] = await Promise.all([
      this.prisma.role.findUnique({ where: { key: 'COMPANY_ADMIN' } }),
      this.prisma.plan.findUnique({ where: { code: 'FREE' } }),
    ]);
    if (!adminRole || !plan) throw new Error('Données de référence manquantes : lancez `npm run prisma:seed`');

    const slug = await this.uniqueSlug(dto.companyName);

    let user: User;
    let organizationId: string;
    try {
      ({ user, organizationId } = await this.prisma.$transaction(async (tx) => {
        const org = await tx.organization.create({ data: { name: dto.companyName, slug } });
        const u = await tx.user.create({
          data: {
            email: dto.email, passwordHash, firstName: dto.firstName, lastName: dto.lastName,
            accountType: 'COMPANY',
          },
        });
        await tx.organizationMember.create({
          data: { organizationId: org.id, userId: u.id, roleId: adminRole.id },
        });
        await tx.subscription.create({ data: { organizationId: org.id, planId: plan.id } });
        return { user: u, organizationId: org.id };
      }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Cette adresse email est déjà utilisée' });
      }
      throw e;
    }

    await this.issueEmailVerification(user);
    await this.audit.log({
      action: 'auth.register_company', actorUserId: user.id, organizationId,
      entityType: 'organization', entityId: organizationId, ipAddress: client.ipAddress,
    });
    return { message: 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse.' };
  }

  async registerCandidate(dto: RegisterCandidateDto, client: ClientInfoData) {
    await this.assertEmailFree(dto.email);
    const passwordHash = await this.passwords.hash(dto.password);
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email, passwordHash, firstName: dto.firstName, lastName: dto.lastName,
          accountType: 'CANDIDATE',
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Cette adresse email est déjà utilisée' });
      }
      throw e;
    }
    await this.issueEmailVerification(user);
    await this.audit.log({
      action: 'auth.register_candidate', actorUserId: user.id,
      entityType: 'user', entityId: user.id, ipAddress: client.ipAddress,
    });
    return { message: 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse.' };
  }

  // ───────────────────────── Connexion ─────────────────────────

  async login(email: string, password: string, client: ClientInfoData): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      await this.passwords.verifyDummy(password); // anti timing-attack / énumération
      await this.recordLogin(null, email, false, 'UNKNOWN_USER', client);
      throw this.badCredentials();
    }

    const valid = await this.passwords.verify(user.passwordHash, password);
    if (!valid) {
      await this.recordLogin(user.id, email, false, 'BAD_PASSWORD', client);
      throw this.badCredentials();
    }

    if (user.status !== 'ACTIVE') {
      await this.recordLogin(user.id, email, false, 'ACCOUNT_SUSPENDED', client);
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Ce compte est suspendu' });
    }
    if (!user.emailVerifiedAt) {
      await this.recordLogin(user.id, email, false, 'EMAIL_NOT_VERIFIED', client);
      throw new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: 'Veuillez confirmer votre adresse email' });
    }

    const ctx = await this.resolveLoginContext(user, client);
    const familyId = this.tokens.newId();
    const result = await this.createSession(user, ctx, familyId, client);

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.recordLogin(user.id, email, true, null, client);
    return result;
  }

  // ───────────────────────── Refresh (rotation) ─────────────────────────

  async refresh(refreshToken: string, client: ClientInfoData): Promise<AuthResult> {
    const payload = await this.tokens.verifyRefresh(refreshToken);
    const session = await this.prisma.session.findUnique({ where: { id: payload.jti } });
    if (!session || session.userId !== payload.sub) throw new UnauthorizedException('Session invalide');

    // Token déjà utilisé/révoqué => rejeu probable : on coupe toute la famille.
    if (session.revokedAt) {
      await this.revokeFamily(session.familyId);
      await this.audit.log({
        action: 'auth.refresh_reuse_detected', actorUserId: session.userId,
        entityType: 'session', entityId: session.id, ipAddress: client.ipAddress,
      });
      throw new UnauthorizedException('Session expirée, veuillez vous reconnecter');
    }
    if (session.tokenHash !== sha256(refreshToken) || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session invalide');
    }

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Compte indisponible');

    const ctx = await this.resolveLoginContext(user, client, false);
    return this.createSession(user, ctx, session.familyId, client, session.id);
  }

  // ───────────────────────── Déconnexion ─────────────────────────

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    try {
      const payload = await this.tokens.verifyRefresh(refreshToken);
      await this.revokeFamily(payload.fam);
    } catch {
      /* token déjà invalide : rien à révoquer */
    }
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ───────────────────────── Sessions & historique ─────────────────────────

  async listSessions(userId: string, currentFamilyId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, familyId: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    });
    return rows.map((r) => ({ ...r, current: r.familyId === currentFamilyId }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const session = await this.prisma.session.findFirst({ where: { id: sessionId, userId } });
    if (!session) throw new NotFoundException('Session introuvable');
    await this.revokeFamily(session.familyId);
  }

  listLoginHistory(userId: string, limit = 50) {
    return this.prisma.loginHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      select: { id: true, success: true, reason: true, ipAddress: true, userAgent: true, createdAt: true },
    });
  }

  // ───────────────────────── Email & mot de passe ─────────────────────────

  async verifyEmail(token: string): Promise<{ message: string }> {
    const record = await this.consumeToken(token, 'EMAIL_VERIFICATION');
    await this.prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
    await this.audit.log({ action: 'auth.email_verified', actorUserId: record.userId, entityType: 'user', entityId: record.userId });
    return { message: 'Adresse email confirmée' };
  }

  async resendVerification(email: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt && user.status === 'ACTIVE') await this.issueEmailVerification(user);
    return { message: 'Si un compte non confirmé existe pour cette adresse, un email a été envoyé.' };
  }

  async forgotPassword(email: string, client: ClientInfoData): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.status === 'ACTIVE') {
      const token = await this.createAuthToken(user.id, 'PASSWORD_RESET', this.config.tokens.passwordResetTtlMinutes * 60_000);
      await this.mail.sendPasswordResetEmail(user.email, user.firstName, token);
      await this.audit.log({ action: 'auth.password_reset_requested', actorUserId: user.id, ipAddress: client.ipAddress });
    }
    // Réponse identique que le compte existe ou non (pas d'énumération).
    return { message: 'Si un compte existe pour cette adresse, un email de réinitialisation a été envoyé.' };
  }

  async resetPassword(token: string, newPassword: string, client: ClientInfoData): Promise<{ message: string }> {
    const record = await this.consumeToken(token, 'PASSWORD_RESET');
    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      // Toutes les sessions sont révoquées après un changement de mot de passe.
      this.prisma.session.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ action: 'auth.password_reset', actorUserId: record.userId, ipAddress: client.ipAddress });
    return { message: 'Mot de passe mis à jour. Vous pouvez vous connecter.' };
  }

  // ───────────────────────── Profil courant ─────────────────────────

  async me(userId: string, role: RoleKey, organizationId: string | null): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return this.toSessionUser(user, { role, organizationId });
  }

  // ───────────────────────── Interne ─────────────────────────

  private badCredentials() {
    return new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email ou mot de passe incorrect' });
  }

  private async assertEmailFree(email: string) {
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Cette adresse email est déjà utilisée' });
  }

  private async uniqueSlug(name: string): Promise<string> {
    const base = slugify(name);
    const taken = await this.prisma.organization.findUnique({ where: { slug: base }, select: { id: true } });
    return taken ? withRandomSuffix(base) : base;
  }

  private async resolveLoginContext(user: User, client: ClientInfoData, record = true): Promise<LoginContext> {
    if (user.accountType === 'PLATFORM') return { role: 'SUPER_ADMIN', organizationId: null };
    if (user.accountType === 'CANDIDATE') return { role: 'CANDIDATE', organizationId: null };

    const member = await this.prisma.organizationMember.findFirst({
      where: { userId: user.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { organizationId: true, role: { select: { key: true } }, organization: { select: { status: true } } },
    });
    if (!member || member.organization.status !== 'ACTIVE') {
      if (record) await this.recordLogin(user.id, user.email, false, 'ORGANIZATION_SUSPENDED', client);
      throw new ForbiddenException({ code: 'ORGANIZATION_UNAVAILABLE', message: 'Organisation suspendue ou accès retiré' });
    }
    return { role: member.role.key, organizationId: member.organizationId };
  }

  /** Crée une session (nouveau refresh token) ; si `previousSessionId`, l'ancienne est révoquée (rotation). */
  private async createSession(
    user: User, ctx: LoginContext, familyId: string, client: ClientInfoData, previousSessionId?: string,
  ): Promise<AuthResult> {
    const sessionId = this.tokens.newId();
    const refreshToken = await this.tokens.signRefresh(user.id, familyId, sessionId);
    const accessToken = await this.tokens.signAccess({ sub: user.id, role: ctx.role, org: ctx.organizationId, fam: familyId });

    const create = this.prisma.session.create({
      data: {
        id: sessionId, familyId, userId: user.id, tokenHash: sha256(refreshToken),
        userAgent: client.userAgent, ipAddress: client.ipAddress,
        expiresAt: new Date(Date.now() + this.tokens.refreshTtlMs),
      },
    });
    if (previousSessionId) {
      // updateMany + condition revokedAt:null => une seule requête concurrente peut consommer l'ancien token.
      const [, consumed] = await this.prisma.$transaction([
        create,
        this.prisma.session.updateMany({
          where: { id: previousSessionId, revokedAt: null },
          data: { revokedAt: new Date(), replacedById: sessionId },
        }),
      ]);
      if (consumed.count === 0) {
        await this.revokeFamily(familyId);
        throw new UnauthorizedException('Session expirée, veuillez vous reconnecter');
      }
    } else {
      await create;
    }
    return { accessToken, refreshToken, user: await this.toSessionUser(user, ctx) };
  }

  private async toSessionUser(user: User, ctx: LoginContext): Promise<SessionUser> {
    const [perms, org] = await Promise.all([
      this.rbac.getPermissions(ctx.role),
      ctx.organizationId
        ? this.prisma.organization.findUnique({
            where: { id: ctx.organizationId }, select: { id: true, name: true, slug: true },
          })
        : null,
    ]);
    return {
      id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
      accountType: user.accountType, role: ctx.role, organization: org,
      permissions: [...perms].sort(), emailVerified: !!user.emailVerifiedAt,
    };
  }

  private revokeFamily(familyId: string) {
    return this.prisma.session.updateMany({
      where: { familyId, revokedAt: null }, data: { revokedAt: new Date() },
    });
  }

  private async recordLogin(
    userId: string | null, email: string, success: boolean, reason: LoginFailureReason | null, client: ClientInfoData,
  ) {
    await this.prisma.loginHistory.create({
      data: { userId, email, success, reason, ipAddress: client.ipAddress, userAgent: client.userAgent },
    });
  }

  private async issueEmailVerification(user: User) {
    const token = await this.createAuthToken(user.id, 'EMAIL_VERIFICATION', this.config.tokens.emailVerificationTtlHours * 3_600_000);
    await this.mail.sendVerificationEmail(user.email, user.firstName, token);
  }

  /** Invalide les anciens tokens du même type puis en crée un nouveau (seul le hash est stocké). */
  private async createAuthToken(userId: string, purpose: TokenPurpose, ttlMs: number): Promise<string> {
    const token = generateOpaqueToken();
    await this.prisma.$transaction([
      this.prisma.authToken.updateMany({ where: { userId, purpose, consumedAt: null }, data: { consumedAt: new Date() } }),
      this.prisma.authToken.create({
        data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
      }),
    ]);
    return token;
  }

  /** Consomme atomiquement un token à usage unique (anti double-utilisation). */
  private async consumeToken(token: string, purpose: TokenPurpose) {
    const record = await this.prisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
    const invalid = new BadRequestException({ code: 'INVALID_TOKEN', message: 'Lien invalide ou expiré' });
    if (!record || record.purpose !== purpose || record.consumedAt || record.expiresAt < new Date()) throw invalid;
    const res = await this.prisma.authToken.updateMany({
      where: { id: record.id, consumedAt: null }, data: { consumedAt: new Date() },
    });
    if (res.count === 0) throw invalid;
    return record;
  }
}
