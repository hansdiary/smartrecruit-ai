import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, refreshSession, session } from './api';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.restoreAllMocks();
  session.setAccessToken(null);
});

describe('client API', () => {
  it('ne lance qu’un seul refresh pour des appels simultanés', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(401, { code: 'SESSION_INVALID' }));
    await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rafraîchit la session puis rejoue la requête après un 401', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(401, { code: 'TOKEN_INVALID' }))
      .mockResolvedValueOnce(json(200, { accessToken: 'nouveau', expiresIn: 900, user: {} }))
      .mockResolvedValueOnce(json(200, { ok: true }));

    await expect(api('/auth/me')).resolves.toEqual({ ok: true });
    const retryHeaders = fetchMock.mock.calls[2][1]?.headers as Record<string, string>;
    expect(retryHeaders.Authorization).toBe('Bearer nouveau');
  });

  it('transforme les erreurs en ApiError avec le code de l’API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(409, { code: 'EMAIL_TAKEN', message: 'Déjà utilisé' }));
    await expect(api('/auth/register/candidate', { method: 'POST', auth: false })).rejects.toMatchObject(
      new ApiError(409, 'EMAIL_TAKEN', 'Déjà utilisé'),
    );
  });
});
