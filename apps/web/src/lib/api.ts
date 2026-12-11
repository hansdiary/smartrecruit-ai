import type { AuthResponse } from './types';

/** URL de l'API. En production derrière Nginx : même origine ("/api"). */
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Le jeton d'accès vit uniquement en mémoire (jamais en localStorage, inaccessible en cas de XSS persistante).
 * Le refresh token est un cookie httpOnly géré par le navigateur.
 */
let accessToken: string | null = null;
let refreshInFlight: Promise<AuthResponse | null> | null = null;
type SessionListener = (session: AuthResponse | null) => void;
let sessionListener: SessionListener | null = null;

export const session = {
  setAccessToken(token: string | null) {
    accessToken = token;
  },
  onChange(listener: SessionListener) {
    sessionListener = listener;
    return () => {
      if (sessionListener === listener) sessionListener = null;
    };
  },
};

/** Un seul appel /auth/refresh à la fois, même si plusieurs requêtes reçoivent un 401 en même temps. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshInFlight ??= fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      const data = res.ok ? ((await res.json()) as AuthResponse) : null;
      accessToken = data?.accessToken ?? null;
      sessionListener?.(data);
      return data;
    })
    .catch(() => {
      accessToken = null;
      sessionListener?.(null);
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** false pour les routes publiques : pas de tentative de refresh sur 401. */
  auth?: boolean;
}

export async function api<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  const { body, auth = true, headers, ...init } = options;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(auth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && !retried) {
    const refreshed = await refreshSession();
    if (refreshed) return api<T>(path, options, true);
  }

  if (!res.ok) {
    let code = 'ERROR';
    let message = 'La requête a échoué. Réessayez dans un instant.';
    try {
      const data = (await res.json()) as { code?: string; message?: string | string[] };
      code = data.code ?? code;
      if (data.message) message = Array.isArray(data.message) ? data.message.join(' · ') : data.message;
    } catch {
      /* réponse non JSON */
    }
    if (res.status === 429) message = 'Trop de tentatives. Patientez une minute avant de réessayer.';
    throw new ApiError(res.status, code, message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
