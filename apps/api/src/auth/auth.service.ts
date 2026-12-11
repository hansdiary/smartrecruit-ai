import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginResult, RoleKey, SubscriptionStatus, User, UserStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/types/auth-user';
import { RequestContext } from '../common/types/request-context';
import { generateOpaqueToken, sha256 } from '../common/utils/crypto.util';
import { passwordChangedTemplate, resetPasswordTemplate, verifyEmailTemplate } from '../mail/mail.templates';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { ACCESS_INCLUDE, AccessContext, resolveAccessContext, UserWithAccess } from './access-context';
import { AuthResult, AuthUserView } from './auth.types';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterCandidateDto,
  RegisterCompanyDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

export const DEFAULT_PLAN_CODE = 'STARTER';
export const TRIAL_DAYS = 14;
const EMAIL_VERIFICATION_TTL_MS = 24 * 3600 * 1000;
const PASSWORD_RESET_TTL_MS = 3600 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly appUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly rbac: RbacService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.appUrl = config.getOrThrow<string>('APP_URL').replace(/\/$/, '');
  }

  // ---------------------------------------------------------------- Inscription

  /** Crée en une transaction : utilisateur, organisation, adhésion COMPANY_ADMIN et abonnement d'essai. */
  async registerCompany(dto: RegisterCompanyDto, ctx: RequestContext): Promise<{ userId: string; organizationId: string }> {
    await this.assertEmailAvailable(dto.email);

    const [plan, adminRole] = await Promise.all([
      this.prisma.plan.findUnique({ where: { code: DEFAULT_PLAN_CODE } }),
      this.prisma.role.findUnique({ where: { key: RoleKey.COMPANY_ADMIN } }),
    ]);
    if (!plan || !adminRole) {
      this.logger.error('Plan par défaut ou rôle COMPANY_ADMIN absent : lancer `npm run prisma:seed`');
      throw new InternalServerErrorException();
    }

    const passwordHash = await this.passwords.hash(dto.password);
    const { user, organization } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, passwordHash, firstName: dto.firstName, lastName: dto.lastName },
      });
      const organization = await tx.organization.create({
        data: { name: dto.companyName, slug: this.buildSlug(dto.companyName), industry: dto.industry },
      });
      await tx.organizationMember.create({
        data: { organizationId: organization.id, userId: user.id, roleId: adminRole.id },
      });
      await tx.subscription.create({
        data: {
          organizationId: organization.id,
          planId: plan.id,
          status: SubscriptionStatus.TRIALING,
          currentPeriodEnd: new Date(Date.now() + TRIAL_DAYS * 24 * 3600 * 1000),
        },
      });
      await this.audit.log(
        {
          action: 'auth.register_company',
          actorId: user.id,
          organizationId: organization.id,
          entityType: 'organization',
          entityId: organization.id,
          ipAddress: ctx.ipAddress,
        },
        tx,
      );
      return { user, organization };
    });

    await this.sendVerificationEmail(user);
    return { userId: user.id, organizationId: organization.id };
  }

  async registerCandidate(dto: RegisterCandidateDto, ctx: RequestContext): Promise<{ userId: string }> {
    await this.assertEmailAvailable(dto.email);
    const candidateRole = await this.prisma.role.findUnique({ where: { key: RoleKey.CANDIDATE } });
    if (!candidateRole) {
      this.logger.error('Rôle CANDIDATE absent : lancer `npm run prisma:seed`');
      throw new InternalServerErrorException();
    }

    const passwordHash = await this.passwords.hash(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          platformRoleId: candidateRole.id,
        },
      });
      await this.audit.log(
        { action: 'auth.register_candidate', actorId: user.id, entityType: 'user', entityId: user.id, ipAddress: ctx.ipAddress },
        tx,
      );
      return user;
    });

    await this.sendVerificationEmail(user);
    return { userId: user.id };
  }

  // ---------------------------------------------------------------- Connexion

  async login(dto: LoginDto, ctx: RequestContext): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }, include: ACCESS_INCLUDE });

    if (!user) {
      await this.passwords.verifyDummy(dto.password);
      await this.recordLogin(null, dto.email, LoginResult.INVALID_CREDENTIALS, ctx);
      throw this.invalidCredentials();
    }
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) {
      await this.recordLogin(user.id, dto.email, LoginResult.INVALID_CREDENTIALS, ctx);
      throw this.invalidCredentials();
    }
    // Les états suivants ne sont révélés qu'après un mot de passe correct.
    if (user.status === UserStatus.SUSPENDED) {
      await this.recordLogin(user.id, dto.email, LoginResult.ACCOUNT_SUSPENDED, ctx);
      throw new ForbiddenException({ message: 'Ce compte est suspendu', code: 'ACCOUNT_SUSPENDED' });
    }
    if (!user.emailVerifiedAt) {
      await this.recordLogin(user.id, dto.email, LoginResult.EMAIL_NOT_VERIFIED, ctx);
      throw new ForbiddenException({
        message: 'Confirmez votre adresse email avant de vous connecter',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    const access = resolveAccessContext(user);
    if (!access.ok) {
      const result = access.reason === 'NO_ACCESS' ? LoginResult.NO_ACCESS : LoginResult.ORGANIZATION_SUSPENDED;
      await this.recordLogin(user.id, dto.email, result, ctx);
      throw this.accessDenied(access.reason);
    }

    const { session, refreshToken } = await this.sessions.create({
      userId: user.id,
      organizationId: access.organization?.id ?? null,
      ctx,
    });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.recordLogin(user.id, dto.email, LoginResult.SUCCESS, ctx);

    return this.buildAuthResult(user, access, session.id, refreshToken);
  }

  /** Échange un refresh token valide contre une nouvelle paire de jetons (rotation). */
  async refresh(rawRefreshToken: string | undefined, ctx: RequestContext): Promise<AuthResult> {
    const { session, refreshToken } = await this.sessions.rotate(rawRefreshToken, ctx);
    const user = await this.prisma.user.findUnique({ where: { id: session.userId }, include: ACCESS_INCLUDE });

    const access = user ? resolveAccessContext(user, session.organizationId) : null;
    if (!user || user.status !== UserStatus.ACTIVE || !access?.ok) {
      await this.sessions.revoke(session.id, 'ACCESS_LOST');
      throw new UnauthorizedException({ message: 'Accès révoqué', code: 'ACCESS_LOST' });
    }
    return this.buildAuthResult(user, access, session.id, refreshToken);
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.revoke(sessionId, 'LOGOUT');
  }

  async logoutAll(user: AuthenticatedUser, ctx: RequestContext): Promise<number> {
    const count = await this.sessions.revokeAllForUser(user.userId, 'LOGOUT_ALL');
    await this.audit.log({
      action: 'auth.logout_all',
      actorId: user.userId,
      organizationId: user.organizationId,
      metadata: { revokedSessions: count },
      ipAddress: ctx.ipAddress,
    });
    return count;
  }

  async revokeSession(user: AuthenticatedUser, sessionId: string, ctx: RequestContext): Promise<void> {
    const owned = await this.prisma.session.findFirst({ where: { id: sessionId, userId: user.userId } });
    // Même réponse 404 qu'elle n'existe pas ou appartienne à un autre utilisateur.
    if (!owned) throw new NotFoundException({ message: 'Session introuvable', code: 'SESSION_NOT_FOUND' });
    await this.sessions.revoke(sessionId, 'REVOKED_BY_USER');
    await this.audit.log({
      action: 'auth.session_revoked',
      actorId: user.userId,
      organizationId: user.organizationId,
      entityType: 'session',
      entityId: sessionId,
      ipAddress: ctx.ipAddress,
    });
  }

  async me(user: AuthenticatedUser): Promise<AuthUserView> {
    const found = await this.prisma.user.findUnique({ where: { id: user.userId }, include: ACCESS_INCLUDE });
    if (!found) throw new UnauthorizedException({ message: 'Utilisateur introuvable', code: 'UNAUTHENTICATED' });
    const access = resolveAccessContext(found, user.organizationId);
    if (!access.ok) throw this.accessDenied(access.reason);
    return this.toView(found, access, await this.rbac.getPermissionsForRole(access.role));
  }

  // ---------------------------------------------------------------- Vérification email

  async verifyEmail(rawToken: string, ctx: RequestContext): Promise<void> {
    const record = await this.prisma.emailVerificationToken.findUnique({ where: { tokenHash: sha256(rawToken) } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new ForbiddenException({ message: 'Lien de vérification invalide ou expiré', code: 'TOKEN_INVALID' });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
      await this.audit.log(
        { action: 'auth.email_verified', actorId: record.userId, entityType: 'user', entityId: record.userId, ipAddress: ctx.ipAddress },
        tx,
      );
    });
  }

  /** Réponse identique que l'email existe ou non (anti-énumération). */
  async resendVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt && user.status === UserStatus.ACTIVE) {
      await this.sendVerificationEmail(user);
    }
  }

  // ---------------------------------------------------------------- Mot de passe

  async forgotPassword(email: string, ctx: RequestContext): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== UserStatus.ACTIVE) return;

    const token = generateOpaqueToken();
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS) },
      }),
    ]);
    await this.audit.log({ action: 'auth.password_reset_requested', actorId: user.id, ipAddress: ctx.ipAddress });
    const url = `${this.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await this.mail.send({ to: user.email, ...resetPasswordTemplate(user.firstName, url) });
  }

  async resetPassword(dto: ResetPasswordDto, ctx: RequestContext): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(dto.token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new ForbiddenException({ message: 'Lien de réinitialisation invalide ou expiré', code: 'TOKEN_INVALID' });
    }

    const passwordHash = await this.passwords.hash(dto.password);
    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      await tx.user.update({
        where: { id: record.userId },
        // Le lien a été reçu par email : il prouve aussi la possession de l'adresse.
        data: { passwordHash, emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
      });
      await this.audit.log(
        { action: 'auth.password_reset', actorId: record.userId, entityType: 'user', entityId: record.userId, ipAddress: ctx.ipAddress },
        tx,
      );
    });
    await this.sessions.revokeAllForUser(record.userId, 'PASSWORD_CHANGED');
    await this.mail.send({ to: record.user.email, ...passwordChangedTemplate(record.user.firstName) });
  }

  /** Change le mot de passe et déconnecte toutes les autres sessions. */
  async changePassword(user: AuthenticatedUser, dto: ChangePasswordDto, ctx: RequestContext): Promise<void> {
    const found = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    if (!(await this.passwords.verify(found.passwordHash, dto.currentPassword))) {
      throw new ForbiddenException({ message: 'Mot de passe actuel incorrect', code: 'INVALID_PASSWORD' });
    }
    await this.prisma.user.update({
      where: { id: user.userId },
      data: { passwordHash: await this.passwords.hash(dto.newPassword) },
    });
    await this.sessions.revokeAllForUser(user.userId, 'PASSWORD_CHANGED', user.sessionId);
    await this.audit.log({
      action: 'auth.password_changed',
      actorId: user.userId,
      organizationId: user.organizationId,
      ipAddress: ctx.ipAddress,
    });
    await this.mail.send({ to: found.email, ...passwordChangedTemplate(found.firstName) });
  }

  async loginHistory(userId: string, page: number, pageSize: number) {
    const where = { userId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.loginHistory.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, result: true, ipAddress: true, userAgent: true, createdAt: true },
      }),
      this.prisma.loginHistory.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  // ---------------------------------------------------------------- Helpers

  private async buildAuthResult(
    user: UserWithAccess,
    access: Extract<AccessContext, { ok: true }>,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthResult> {
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      sid: sessionId,
      org: access.organization?.id ?? null,
      role: access.role,
    });
    const permissions = await this.rbac.getPermissionsForRole(access.role);
    return {
      accessToken,
      expiresIn: this.tokens.accessTtlSeconds,
      refreshToken,
      user: this.toView(user, access, permissions),
    };
  }

  private toView(user: User, access: Extract<AccessContext, { ok: true }>, permissions: string[]): AuthUserView {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: access.role,
      organization: access.organization,
      permissions,
    };
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = generateOpaqueToken();
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.emailVerificationToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS) },
      }),
    ]);
    const url = `${this.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
    await this.mail.send({ to: user.email, ...verifyEmailTemplate(user.firstName, url) });
  }

  private async assertEmailAvailable(email: string): Promise<void> {
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException({ message: 'Un compte existe déjà avec cette adresse email', code: 'EMAIL_TAKEN' });
    }
  }

  private recordLogin(userId: string | null, email: string, result: LoginResult, ctx: RequestContext) {
    return this.prisma.loginHistory.create({
      data: { userId, email, result, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent },
    });
  }

  private buildSlug(name: string): string {
    const base = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 140);
    return `${base || 'organisation'}-${generateOpaqueToken(4).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }

  private invalidCredentials() {
    return new UnauthorizedException({ message: 'Email ou mot de passe incorrect', code: 'INVALID_CREDENTIALS' });
  }

  private accessDenied(reason: 'ORGANIZATION_SUSPENDED' | 'NO_ACCESS') {
    return new ForbiddenException(
      reason === 'ORGANIZATION_SUSPENDED'
        ? { message: 'Votre organisation est suspendue', code: 'ORGANIZATION_SUSPENDED' }
        : { message: "Ce compte n'a accès à aucun espace", code: 'NO_ACCESS' },
    );
  }
}
