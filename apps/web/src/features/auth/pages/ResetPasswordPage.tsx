import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { authApi } from '../auth-api';
import { AuthLayout } from '../components/AuthLayout';
import { resetPasswordSchema, type ResetPasswordInput } from '../schemas';

export function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token');
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const reset = useMutation({ mutationFn: (v: ResetPasswordInput) => authApi.resetPassword(token ?? '', v.password) });

  return (
    <AuthLayout title="Nouveau mot de passe" intro="Toutes vos sessions ouvertes seront déconnectées.">
      {!token ? (
        <Alert>Ce lien est incomplet. Demandez un nouveau lien depuis « Mot de passe oublié ».</Alert>
      ) : reset.isSuccess ? (
        <div className="space-y-6">
          <Alert tone="success">{reset.data.message}</Alert>
          <Button asChild size="lg">
            <Link to="/login">Se connecter</Link>
          </Button>
        </div>
      ) : (
        <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => reset.mutate(v))}>
          {reset.error && (
            <Alert>
              <p>{reset.error.message}</p>
              <Link className="font-medium underline" to="/forgot-password">
                Demander un nouveau lien
              </Link>
            </Alert>
          )}
          <FormField label="Nouveau mot de passe" error={form.formState.errors.password} hint="10 caractères minimum, avec majuscule, minuscule et chiffre.">
            <PasswordInput autoComplete="new-password" autoFocus {...form.register('password')} />
          </FormField>
          <FormField label="Confirmer le mot de passe" error={form.formState.errors.confirmPassword}>
            <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={reset.isPending}>
            Enregistrer le mot de passe
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
