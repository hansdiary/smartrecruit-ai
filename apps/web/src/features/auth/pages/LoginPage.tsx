import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError } from '@/lib/api';
import { authApi } from '../auth-api';
import { useAuth } from '../AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { homePathFor } from '../roles';
import { loginSchema, type LoginInput } from '../schemas';

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [resent, setResent] = useState<string | null>(null);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: (res) => {
      signIn(res);
      navigate(from ?? homePathFor(res.user.role), { replace: true });
    },
  });
  const resend = useMutation({
    mutationFn: () => authApi.resendVerification(form.getValues('email')),
    onSuccess: (res) => setResent(res.message),
  });

  const error = login.error instanceof ApiError ? login.error : null;

  return (
    <AuthLayout
      title="Connexion"
      intro="Accédez à votre espace de recrutement ou de candidature."
      footer={
        <>
          Pas encore de compte ?{' '}
          <Link className="font-medium text-pine hover:underline" to="/register">
            Inscrire mon entreprise
          </Link>{' '}
          ou{' '}
          <Link className="font-medium text-pine hover:underline" to="/register/candidate">
            créer un profil candidat
          </Link>
        </>
      }
    >
      <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => login.mutate(v))}>
        {error && (
          <Alert>
            <p>{error.message}</p>
            {error.code === 'EMAIL_NOT_VERIFIED' &&
              (resent ? (
                <p className="text-foreground">{resent}</p>
              ) : (
                <Button type="button" variant="link" onClick={() => resend.mutate()} loading={resend.isPending}>
                  Renvoyer l’email de confirmation
                </Button>
              ))}
          </Alert>
        )}
        <FormField label="Email professionnel" error={form.formState.errors.email}>
          <Input type="email" autoComplete="email" autoFocus {...form.register('email')} />
        </FormField>
        <FormField label="Mot de passe" error={form.formState.errors.password}>
          <PasswordInput autoComplete="current-password" {...form.register('password')} />
        </FormField>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-muted-foreground hover:text-foreground hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={login.isPending}>
          Se connecter
        </Button>
      </form>
    </AuthLayout>
  );
}
