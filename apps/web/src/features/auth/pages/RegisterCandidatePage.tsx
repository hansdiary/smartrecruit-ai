import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { authApi } from '../auth-api';
import { AuthLayout } from '../components/AuthLayout';
import { CheckInbox } from '../components/CheckInbox';
import { registerCandidateSchema, type RegisterCandidateInput } from '../schemas';

export function RegisterCandidatePage() {
  const form = useForm<RegisterCandidateInput>({
    resolver: zodResolver(registerCandidateSchema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', confirmPassword: '' },
  });
  const register = useMutation({ mutationFn: authApi.registerCandidate });
  const { errors } = form.formState;

  if (register.isSuccess) return <CheckInbox email={form.getValues('email')} />;

  return (
    <AuthLayout
      title="Créer votre profil candidat"
      intro="Postulez aux offres et suivez l’avancement de chacune de vos candidatures."
      footer={
        <>
          Vous recrutez ?{' '}
          <Link className="font-medium text-pine hover:underline" to="/register">
            Inscrire votre entreprise
          </Link>
        </>
      }
    >
      <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => register.mutate(v))}>
        {register.error && <Alert>{register.error.message}</Alert>}
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Prénom" error={errors.firstName}>
            <Input autoComplete="given-name" {...form.register('firstName')} />
          </FormField>
          <FormField label="Nom" error={errors.lastName}>
            <Input autoComplete="family-name" {...form.register('lastName')} />
          </FormField>
        </div>
        <FormField label="Email" error={errors.email}>
          <Input type="email" autoComplete="email" {...form.register('email')} />
        </FormField>
        <FormField label="Mot de passe" error={errors.password} hint="10 caractères minimum, avec majuscule, minuscule et chiffre.">
          <PasswordInput autoComplete="new-password" {...form.register('password')} />
        </FormField>
        <FormField label="Confirmer le mot de passe" error={errors.confirmPassword}>
          <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
        </FormField>
        <Button type="submit" className="w-full" size="lg" loading={register.isPending}>
          Créer mon profil
        </Button>
      </form>
    </AuthLayout>
  );
}
