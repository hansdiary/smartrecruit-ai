import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { Spinner } from '@/components/ui/spinner';
import { authApi } from '@/features/auth/auth-api';
import { useAuth } from '@/features/auth/AuthProvider';
import { changePasswordSchema, type ChangePasswordInput } from '@/features/auth/schemas';
import type { LoginResult, SessionItem } from '@/lib/types';
import { cn, describeUserAgent, formatDateTime } from '@/lib/utils';

const RESULT_LABELS: Record<LoginResult, string> = {
  SUCCESS: 'Connexion réussie',
  INVALID_CREDENTIALS: 'Mot de passe incorrect',
  EMAIL_NOT_VERIFIED: 'Email non confirmé',
  ACCOUNT_SUSPENDED: 'Compte suspendu',
  ORGANIZATION_SUSPENDED: 'Organisation suspendue',
  NO_ACCESS: 'Aucun accès',
};

export function SecurityPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Sécurité</h1>
      <SessionsCard />
      <ChangePasswordCard />
      <LoginHistoryCard />
    </div>
  );
}

function SessionsCard() {
  const queryClient = useQueryClient();
  const { signOut } = useAuth();
  const [target, setTarget] = useState<SessionItem | 'all' | null>(null);
  const sessions = useQuery({ queryKey: ['auth', 'sessions'], queryFn: authApi.sessions });

  const revoke = useMutation({
    mutationFn: authApi.revokeSession,
    onSuccess: () => {
      setTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
  });
  const revokeAll = useMutation({
    mutationFn: authApi.logoutAll,
    onSuccess: () => void signOut(),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Sessions ouvertes</CardTitle>
          <CardDescription>Appareils actuellement connectés à votre compte.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => setTarget('all')} disabled={!sessions.data?.length}>
          Déconnecter partout
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {sessions.isPending && <LoadingRow />}
        {sessions.error && <Alert className="m-5">{sessions.error.message}</Alert>}
        <ul className="divide-y">
          {sessions.data?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <MonitorSmartphone className="size-5 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {describeUserAgent(s.userAgent)}
                  {s.current && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">Cet appareil</span>}
                </p>
                <p className="text-muted-foreground">
                  {s.ipAddress ?? 'IP inconnue'} · dernière activité {formatDateTime(s.lastUsedAt)}
                </p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" onClick={() => setTarget(s)}>
                  Déconnecter
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target === 'all' ? 'Déconnecter tous les appareils ?' : 'Déconnecter cet appareil ?'}
        description={
          target === 'all'
            ? 'Toutes vos sessions, y compris celle-ci, seront fermées. Vous devrez vous reconnecter.'
            : target
              ? `${describeUserAgent(target.userAgent)} sera déconnecté immédiatement.`
              : ''
        }
        confirmLabel="Déconnecter"
        loading={revoke.isPending || revokeAll.isPending}
        onConfirm={() => (target === 'all' ? revokeAll.mutate() : target && revoke.mutate(target.id))}
      />
    </Card>
  );
}

function ChangePasswordCard() {
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (v: ChangePasswordInput) => authApi.changePassword(v.currentPassword, v.password),
    onSuccess: () => {
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
  });
  const { errors } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mot de passe</CardTitle>
        <CardDescription>Après le changement, vos autres appareils seront déconnectés.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="max-w-lg space-y-5" noValidate onSubmit={form.handleSubmit((v) => change.mutate(v))}>
          {change.error && <Alert>{change.error.message}</Alert>}
          {change.isSuccess && <Alert tone="success">{change.data.message}</Alert>}
          <FormField label="Mot de passe actuel" error={errors.currentPassword}>
            <PasswordInput autoComplete="current-password" {...form.register('currentPassword')} />
          </FormField>
          <FormField label="Nouveau mot de passe" error={errors.password} hint="10 caractères minimum, avec majuscule, minuscule et chiffre.">
            <PasswordInput autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label="Confirmer le nouveau mot de passe" error={errors.confirmPassword}>
            <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
          </FormField>
          <Button type="submit" loading={change.isPending}>
            Changer le mot de passe
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function LoginHistoryCard() {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['auth', 'login-history', page],
    queryFn: () => authApi.loginHistory(page),
    placeholderData: keepPreviousData,
  });
  const totalPages = history.data ? Math.max(1, Math.ceil(history.data.total / history.data.pageSize)) : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des connexions</CardTitle>
        <CardDescription>Une tentative que vous ne reconnaissez pas ? Changez votre mot de passe.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {history.isPending && <LoadingRow />}
        {history.error && <Alert className="m-5">{history.error.message}</Alert>}
        {history.data && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-medium">Date</th>
                    <th scope="col" className="px-5 py-2.5 font-medium">Résultat</th>
                    <th scope="col" className="px-5 py-2.5 font-medium">Appareil</th>
                    <th scope="col" className="px-5 py-2.5 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', history.isPlaceholderData && 'opacity-60')}>
                  {history.data.items.map((h) => (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-5 py-3">{formatDateTime(h.createdAt)}</td>
                      <td className={cn('px-5 py-3', h.result === 'SUCCESS' ? 'text-pine' : 'text-destructive')}>{RESULT_LABELS[h.result]}</td>
                      <td className="px-5 py-3">{describeUserAgent(h.userAgent)}</td>
                      <td className="px-5 py-3 text-muted-foreground">{h.ipAddress ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
              <span className="text-muted-foreground">
                Page {history.data.page} sur {totalPages} · {history.data.total} entrées
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Précédente
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Suivante
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LoadingRow() {
  return (
    <div className="flex justify-center py-8" role="status">
      <Spinner className="text-muted-foreground" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
