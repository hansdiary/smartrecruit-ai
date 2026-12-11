import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ReqContext } from '../common/decorators/req-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/auth-user';
import { RequestContext } from '../common/types/request-context';
import { PERMISSIONS } from '../rbac/permissions';
import { AuthService } from './auth.service';
import { AuthResponse, AuthResult } from './auth.types';
import {
  ChangePasswordDto,
  EmailDto,
  LoginDto,
  PaginationQueryDto,
  RegisterCandidateDto,
  RegisterCompanyDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/auth.dto';
import { SessionService } from './session.service';

export const REFRESH_COOKIE = 'sr_refresh';
/** Limite stricte sur les routes sensibles : 5 requêtes par minute et par IP. */
const STRICT = { default: { limit: 5, ttl: 60_000 } };
const GENERIC_EMAIL_MESSAGE = 'Si un compte correspond à cette adresse, un email vient d’être envoyé.';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    config: ConfigService,
  ) {
    this.cookieOptions = {
      httpOnly: true,
      secure: config.getOrThrow<boolean>('COOKIE_SECURE'),
      sameSite: 'strict',
      // Le cookie n'est envoyé qu'aux routes d'authentification.
      path: '/api/auth',
      maxAge: config.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS') * 24 * 3600 * 1000,
    };
  }

  @Public()
  @Throttle(STRICT)
  @Post('register/company')
  async registerCompany(@Body() dto: RegisterCompanyDto, @ReqContext() ctx: RequestContext) {
    await this.auth.registerCompany(dto, ctx);
    return { message: 'Entreprise créée. Consultez vos emails pour confirmer votre adresse.' };
  }

  @Public()
  @Throttle(STRICT)
  @Post('register/candidate')
  async registerCandidate(@Body() dto: RegisterCandidateDto, @ReqContext() ctx: RequestContext) {
    await this.auth.registerCandidate(dto, ctx);
    return { message: 'Compte créé. Consultez vos emails pour confirmer votre adresse.' };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @ReqContext() ctx: RequestContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withRefreshCookie(res, await this.auth.login(dto, ctx));
  }

  @Public()
  @ApiCookieAuth(REFRESH_COOKIE)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @ReqContext() ctx: RequestContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    try {
      return this.withRefreshCookie(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], ctx));
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions, maxAge: undefined });
      throw error;
    }
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(user.sessionId);
    res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions, maxAge: undefined });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SESSIONS_MANAGE)
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @ReqContext() ctx: RequestContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const revoked = await this.auth.logoutAll(user, ctx);
    res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions, maxAge: undefined });
    return { revoked };
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user);
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  async verifyEmail(@Body() dto: TokenDto, @ReqContext() ctx: RequestContext) {
    await this.auth.verifyEmail(dto.token, ctx);
    return { message: 'Adresse email confirmée. Vous pouvez vous connecter.' };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  async resendVerification(@Body() dto: EmailDto) {
    await this.auth.resendVerification(dto.email);
    return { message: GENERIC_EMAIL_MESSAGE };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: EmailDto, @ReqContext() ctx: RequestContext) {
    await this.auth.forgotPassword(dto.email, ctx);
    return { message: GENERIC_EMAIL_MESSAGE };
  }

  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto, @ReqContext() ctx: RequestContext) {
    await this.auth.resetPassword(dto, ctx);
    return { message: 'Mot de passe modifié. Vous pouvez vous connecter.' };
  }

  @ApiBearerAuth()
  @Throttle(STRICT)
  @RequirePermissions(PERMISSIONS.PROFILE_UPDATE)
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @ReqContext() ctx: RequestContext,
  ) {
    await this.auth.changePassword(user, dto, ctx);
    return { message: 'Mot de passe modifié. Vos autres sessions ont été déconnectées.' };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SESSIONS_MANAGE)
  @Get('sessions')
  async listSessions(@CurrentUser() user: AuthenticatedUser) {
    const sessions = await this.sessions.listActive(user.userId);
    return sessions.map((s) => ({ ...s, current: s.id === user.sessionId }));
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SESSIONS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @ReqContext() ctx: RequestContext,
  ): Promise<void> {
    await this.auth.revokeSession(user, id, ctx);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROFILE_READ)
  @Get('login-history')
  loginHistory(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.auth.loginHistory(user.userId, query.page, query.pageSize);
  }

  private withRefreshCookie(res: Response, result: AuthResult): AuthResponse {
    const { refreshToken, ...body } = result;
    res.cookie(REFRESH_COOKIE, refreshToken, this.cookieOptions);
    return body;
  }
}
