import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sha256 } from '../common/utils/crypto.util';
import { ROTATION_GRACE_MS, SessionService } from './session.service';

const SESSION_ID = '11111111-1111-4111-8111-111111111111';
const ctx = { ipAddress: '127.0.0.1', userAgent: 'jest' };

function setup(sessionOverrides: Record<string, unknown> = {}) {
  const session = {
    id: SESSION_ID,
    userId: 'user-1',
    organizationId: 'org-1',
    refreshTokenHash: sha256('current-secret'),
    previousTokenHash: null as string | null,
    rotatedAt: null as Date | null,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...sessionOverrides,
  };
  const prisma = {
    session: {
      findUnique: jest.fn().mockResolvedValue(session),
      update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ ...session, ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const pipeline = { set: jest.fn().mockReturnThis(), exec: jest.fn().mockResolvedValue([]) };
  const redis = { client: { pipeline: () => pipeline, exists: jest.fn().mockResolvedValue(0) } };
  const audit = { log: jest.fn() };
  const config = { getOrThrow: (key: string) => (key === 'REFRESH_TOKEN_TTL_DAYS' ? 7 : 900) } as unknown as ConfigService;
  const service = new SessionService(prisma as never, redis as never, audit as never, config);
  return { service, prisma, audit, pipeline };
}

describe('SessionService.rotate', () => {
  it('fait tourner un refresh token valide et conserve le précédent hash', async () => {
    const { service, prisma } = setup();
    const result = await service.rotate(`${SESSION_ID}.current-secret`, ctx);

    expect(result.refreshToken.startsWith(`${SESSION_ID}.`)).toBe(true);
    expect(result.refreshToken).not.toBe(`${SESSION_ID}.current-secret`);
    const { data } = prisma.session.update.mock.calls[0][0];
    expect(data.previousTokenHash).toBe(sha256('current-secret'));
    expect(data.refreshTokenHash).not.toBe(sha256('current-secret'));
  });

  it('accepte le jeton précédent pendant le délai de grâce', async () => {
    const { service, prisma } = setup({
      previousTokenHash: sha256('old-secret'),
      rotatedAt: new Date(Date.now() - 1_000),
    });
    await expect(service.rotate(`${SESSION_ID}.old-secret`, ctx)).resolves.toBeDefined();
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
  });

  it('révoque la session si un ancien jeton est rejoué hors délai de grâce', async () => {
    const { service, prisma, audit, pipeline } = setup({
      previousTokenHash: sha256('old-secret'),
      rotatedAt: new Date(Date.now() - ROTATION_GRACE_MS - 1_000),
    });
    await expect(service.rotate(`${SESSION_ID}.old-secret`, ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ revokedReason: 'TOKEN_REUSE' }) }),
    );
    expect(pipeline.set).toHaveBeenCalledWith(`auth:revoked-session:${SESSION_ID}`, '1', 'EX', 900);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.refresh_token_reuse' }));
  });

  it.each([undefined, 'pas-un-jeton', 'abc.def', `${SESSION_ID}.`])('rejette un jeton mal formé : %s', async (token) => {
    const { service } = setup();
    await expect(service.rotate(token, ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejette une session expirée ou révoquée', async () => {
    const { service } = setup({ revokedAt: new Date() });
    await expect(service.rotate(`${SESSION_ID}.current-secret`, ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
