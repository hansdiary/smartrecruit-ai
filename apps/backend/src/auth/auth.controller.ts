import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Req, Res, UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { AuthResult, AuthService } from './auth.service';
import {
  EmailDto, LoginDto, RefreshDto, RegisterCandidateDto, RegisterCompanyDto, ResetPasswordDto, VerifyEmailDto,
} from './dto/auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { AuthUser, ClientInfo, ClientInfoData, CurrentUser } from '../common/decorators/current-user.decorator';
import { APP_CONFIG, AppConfig } from '../config/configuration';
import { TokenService } from './token.service';

const REFRESH_COOKIE = 'refresh_token';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.isProd,
      sameSite: 'strict',
      path: '/api/auth', // le cookie n'est envoyé qu'aux routes d'auth
      maxAge: this.tokens.refreshTtlMs,
    };
  }

  private respond(res: Response, r: AuthResult) {
    res.cookie(REFRESH_COOKIE, r.refreshToken, this.cookieOptions());
    return { accessToken: r.accessToken, user: r.user };
  }

  private readRefresh(req: Request, dto?: RefreshDto): string | undefined {
    return (req.cookies?.[REFRESH_COOKIE] as string | undefined) ?? dto?.refreshToken;
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register-company')
  @ApiOperation({ summary: "Inscription d'une entreprise (crée l'organisation + son COMPANY_ADMIN)" })
  registerCompany(@Body() dto: RegisterCompanyDto, @ClientInfo() client: ClientInfoData) {
    return this.auth.registerCompany(dto, client);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register-candidate')
  @ApiOperation({ summary: "Inscription d'un candidat" })
  registerCandidate(@Body() dto: RegisterCandidateDto, @ClientInfo() client: ClientInfoData) {
    return this.auth.registerCandidate(dto, client);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto, @ClientInfo() client: ClientInfoData, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto.email, dto.password, client));
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotation du refresh token (cookie httpOnly) et nouvel access token' })
  async refresh(
    @Req() req: Request, @Body() dto: RefreshDto, @ClientInfo() client: ClientInfoData,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = this.readRefresh(req, dto);
    if (!token) {
      res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
      throw new UnauthorizedException('Refresh token manquant');
    }
    try {
      return this.respond(res, await this.auth.refresh(token, client));
    } catch (e) {
      res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
      throw e;
    }
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(@Req() req: Request, @Body() dto: RefreshDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(this.readRefresh(req, dto));
    res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout-all')
  @ApiOperation({ summary: 'Déconnexion de tous les appareils' })
  async logoutAll(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.auth.logoutAll(user.id);
    res.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  resendVerification(@Body() dto: EmailDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(@Body() dto: EmailDto, @ClientInfo() client: ClientInfoData) {
    return this.auth.forgotPassword(dto.email, client);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto, @ClientInfo() client: ClientInfoData) {
    return this.auth.resetPassword(dto.token, dto.newPassword, client);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Utilisateur courant, rôle et permissions' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id, user.role, user.organizationId);
  }

  @ApiBearerAuth()
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user.id, user.sessionFamilyId);
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('sessions/:id')
  revokeSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.auth.revokeSession(user.id, id);
  }

  @ApiBearerAuth()
  @Get('login-history')
  loginHistory(@CurrentUser() user: AuthUser) {
    return this.auth.listLoginHistory(user.id);
  }
}
