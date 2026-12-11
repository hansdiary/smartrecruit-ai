import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { refreshSession, session } from '@/lib/api';
import type { AuthResponse, AuthUser } from '@/lib/types';
import { authApi } from './auth-api';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: Status;
  user: AuthUser | null;
  signIn: (response: AuthResponse) => void;
  signOut: () => Promise<void>;
  updateUser: (patch: Partial<AuthUser>) => void;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const refreshTimer = useRef<number>();

  const apply = useCallback((response: AuthResponse | null) => {
    window.clearTimeout(refreshTimer.current);
    session.setAccessToken(response?.accessToken ?? null);
    setUser(response?.user ?? null);
    setStatus(response ? 'authenticated' : 'anonymous');
    if (response) {
      // Rafraîchit une minute avant l'expiration du jeton d'accès.
      const delay = Math.max(response.expiresIn - 60, 10) * 1000;
      refreshTimer.current = window.setTimeout(() => void refreshSession(), delay);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = session.onChange(apply);
    // Restaure la session au chargement grâce au cookie de refresh httpOnly.
    void refreshSession();
    return () => {
      unsubscribe();
      window.clearTimeout(refreshTimer.current);
    };
  }, [apply]);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      apply(null);
      queryClient.clear();
    }
  }, [apply, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn: apply,
      signOut,
      updateUser: (patch) => setUser((u) => (u ? { ...u, ...patch } : u)),
      can: (permission) => !!user?.permissions.includes(permission),
    }),
    [status, user, apply, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
