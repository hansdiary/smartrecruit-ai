jest.mock('@prisma/client', () => ({
  PrismaClient: class {},
  Prisma: { PrismaClientKnownRequestError: class extends Error { code = 'P2002'; } },
}));

import { ForbiddenException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { sha256 } from '../common/utils/crypto';

const client = { ipAddress: '1.2.3.4', userAgent: 'jest' };

function build(overrides: { prisma?: any } = {}) {
  const prisma: any = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    session: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    loginHistory: { create: jest.fn().mockResolvedValue({}) },
    authToken: { findUnique: jest.fn(), updateMany: jest.fn() },
    ...overrides.prisma,
  };
  const passwords: any = { verify: jest.fn(), verifyDummy: jest.fn(), hash: jest.fn().mockResolvedValue('hash') };
  const tokens: any = {
    verifyRefresh: jest.fn(), newId: jest.fn().mockReturnValue('id'),
    signRefresh: jest.fn(), signAccess: jest.fn(), refreshTtlMs: 1000,
  };
  const audit: any = { log: jest.fn() };
  const svc = new AuthService(prisma, passwords, tokens, {} as any, audit, {} as any, {
    tokens: { emailVerificationTtlHours: 24, passwordResetTtlMinutes: 60 },
  } as any);
  return { svc, prisma, passwords, tokens, audit };
}

describe('AuthService.login', () => {
  it("renvoie 401 générique et trace l'échec pour un email inconnu", async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(svc.login('x@y.z', 'pw', client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwords.verifyDummy).toHaveBeenCalled();
    expect(prisma.loginHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ success: false, reason: 'UNKNOWN_USER' }) }),
    );
  });

  it('refuse un mauvais mot de passe sans révéler la cause', async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', passwordHash: 'h' });
    passwords.verify.mockResolvedValue(false);
    await expect(svc.login('a@b.c', 'bad', client)).rejects.toMatchObject({
      response: { code: 'INVALID_CREDENTIALS' },
    });
  });

  it('bloque un email non vérifié (403)', async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', passwordHash: 'h', status: 'ACTIVE', emailVerifiedAt: null });
    passwords.verify.mockResolvedValue(true);
    await expect(svc.login('a@b.c', 'ok', client)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('bloque un compte suspendu (403)', async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', passwordHash: 'h', status: 'SUSPENDED', emailVerifiedAt: new Date() });
    passwords.verify.mockResolvedValue(true);
    await expect(svc.login('a@b.c', 'ok', client)).rejects.toMatchObject({ response: { code: 'ACCOUNT_SUSPENDED' } });
  });
});

describe('AuthService.refresh', () => {
  it('détecte le rejeu d’un refresh token et révoque toute la famille', async () => {
    const { svc, prisma, tokens, audit } = build();
    tokens.verifyRefresh.mockResolvedValue({ sub: 'u1', jti: 's1', fam: 'f1' });
    prisma.session.findUnique.mockResolvedValue({ id: 's1', userId: 'u1', familyId: 'f1', revokedAt: new Date() });

    await expect(svc.refresh('tok', client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'f1', revokedAt: null }, data: { revokedAt: expect.any(Date) },
    });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.refresh_reuse_detected' }));
  });

  it('refuse un token dont le hash ne correspond pas', async () => {
    const { svc, prisma, tokens } = build();
    tokens.verifyRefresh.mockResolvedValue({ sub: 'u1', jti: 's1', fam: 'f1' });
    prisma.session.findUnique.mockResolvedValue({
      id: 's1', userId: 'u1', familyId: 'f1', revokedAt: null,
      tokenHash: sha256('autre'), expiresAt: new Date(Date.now() + 10_000),
    });
    await expect(svc.refresh('tok', client)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthService.resetPassword', () => {
  it('rejette un token déjà consommé', async () => {
    const { svc, prisma } = build();
    prisma.authToken.findUnique.mockResolvedValue({
      id: 't1', userId: 'u1', purpose: 'PASSWORD_RESET', consumedAt: new Date(), expiresAt: new Date(Date.now() + 1000),
    });
    await expect(svc.resetPassword('tok', 'NewPassw0rd!!', client)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un token du mauvais type (vérification email utilisé comme reset)', async () => {
    const { svc, prisma } = build();
    prisma.authToken.findUnique.mockResolvedValue({
      id: 't1', userId: 'u1', purpose: 'EMAIL_VERIFICATION', consumedAt: null, expiresAt: new Date(Date.now() + 1000),
    });
    await expect(svc.resetPassword('tok', 'NewPassw0rd!!', client)).rejects.toBeInstanceOf(BadRequestException);
  });
});
