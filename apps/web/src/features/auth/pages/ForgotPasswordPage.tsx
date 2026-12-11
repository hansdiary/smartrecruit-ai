import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { authApi } from '../auth-api';
import { AuthLayout } from '../components/AuthLayout';
import { emailSchema, type EmailInput } from '../schemas';

export function ForgotPasswordPage() {
  const form = useForm<EmailInput>({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const forgot = useMutation({ mutationFn: (v: EmailInput) => authApi.forgotPassword(v.email) });

  return (
    <AuthLayout
      title="Mot de passe oublié"
      intro="Indiquez l’email de votre compte. Vous recevrez un lien valable une heure."
      footer={
        <Link className="font-medium text-pine hover:underline" to="/login">
          Retour à la connexion
        </Link>
      }
    >
      {forgot.isSuccess ? (
        <Alert tone="success">{forgot.data.message}</Alert>
      ) : (
        <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => forgot.mutate(v))}>
          {forgot.error && <Alert>{forgot.error.message}</Alert>}
          <FormField label="Email" error={form.formState.errors.email}>
            <Input type="email" autoComplete="email" autoFocus {...form.register('email')} />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={forgot.isPending}>
            Envoyer le lien
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
