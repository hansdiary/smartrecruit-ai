import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginResult, OrganizationStatus, RoleKey, UserStatus } from '@prisma/client';
import { AuthService } from './auth.service';

const ctx = { ipAddress: '127.0.0.1', userAgent: 'jest' };

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'ana@acme.test',
    passwordHash: 'hash',
    firstName: 'Ana',
    lastName: 'Rakoto',
    status: UserStatus.ACTIVE,
    emailVerifiedAt: new Date(),
    platformRole: null,
    memberships: [
      {
        organizationId: 'org-1',
        organization: { id: 'org-1', name: 'Acme', slug: 'acme-x1', status: OrganizationStatus.ACTIVE as OrganizationStatus },
        role: { key: RoleKey.RECRUITER },
      },
    ],
    ...overrides,
  };
}

function setup(user: ReturnType<typeof makeUser> | null, passwordOk = true) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn() },
    loginHistory: { create: jest.fn() },
  };
  const passwords = { verify: jest.fn().mockResolvedValue(passwordOk), verifyDummy: jest.fn() };
  const tokens = { signAccessToken: jest.fn().mockResolvedValue('jwt'), accessTtlSeconds: 900 };
  const sessions = {
    create: jest.fn().mockResolvedValue({ session: { id: 'session-1' }, refreshToken: 'session-1.secret' }),
  };
  const rbac = { getPermissionsForRole: jest.fn().mockResolvedValue(['jobs:read']) };
  const config = { getOrThrow: () => 'http://localhost:5173' } as unknown as ConfigService;
  const service = new AuthService(
    prisma as never,
    passwords as never,
    tokens as never,
    sessions as never,
    rbac as never,
    { send: jest.fn() } as never,
    { log: jest.fn() } as never,
    config,
  );
  const lastLoginResult = () => prisma.loginHistory.create.mock.calls.at(-1)?.[0].data.result;
  return { service, prisma, passwords, tokens, sessions, lastLoginResult };
}

describe('AuthService.login', () => {
  const dto = { email: 'ana@acme.test', password: 'Secret12345' };

  it("exécute une vérification factice si l'email est inconnu (anti-énumération)", async () => {
    const { service, passwords, lastLoginResult } = setup(null);
    await expect(service.login(dto, ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwords.verifyDummy).toHaveBeenCalled();
    expect(lastLoginResult()).toBe(LoginResult.INVALID_CREDENTIALS);
  });

  it('refuse un mot de passe incorrect avec le même message', async () => {
    const { service, lastLoginResult } = setup(makeUser(), false);
    await expect(service.login(dto, ctx)).rejects.toThrow('Email ou mot de passe incorrect');
    expect(lastLoginResult()).toBe(LoginResult.INVALID_CREDENTIALS);
  });

  it('bloque un email non vérifié', async () => {
    const { service, lastLoginResult } = setup(makeUser({ emailVerifiedAt: null }));
    await expect(service.login(dto, ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(lastLoginResult()).toBe(LoginResult.EMAIL_NOT_VERIFIED);
  });

  it('bloque un compte suspendu', async () => {
    const { service, lastLoginResult } = setup(makeUser({ status: UserStatus.SUSPENDED }));
    await expect(service.login(dto, ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(lastLoginResult()).toBe(LoginResult.ACCOUNT_SUSPENDED);
  });

  it('bloque un membre dont la seule organisation est suspendue', async () => {
    const user = makeUser();
    user.memberships[0].organization.status = OrganizationStatus.SUSPENDED;
    const { service, lastLoginResult } = setup(user);
    await expect(service.login(dto, ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(lastLoginResult()).toBe(LoginResult.ORGANIZATION_SUSPENDED);
  });

  it("émet un jeton contenant l'organisation et le rôle, et une session", async () => {
    const { service, tokens, sessions, lastLoginResult } = setup(makeUser());
    const result = await service.login(dto, ctx);

    expect(sessions.create).toHaveBeenCalledWith({ userId: 'user-1', organizationId: 'org-1', ctx });
    expect(tokens.signAccessToken).toHaveBeenCalledWith({
      sub: 'user-1',
      sid: 'session-1',
      org: 'org-1',
      role: RoleKey.RECRUITER,
    });
    expect(result).toMatchObject({
      accessToken: 'jwt',
      refreshToken: 'session-1.secret',
      user: { role: RoleKey.RECRUITER, organization: { id: 'org-1' }, permissions: ['jobs:read'] },
    });
    expect(lastLoginResult()).toBe(LoginResult.SUCCESS);
  });
});
