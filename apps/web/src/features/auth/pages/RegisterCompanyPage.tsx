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
import { registerCompanySchema, type RegisterCompanyInput } from '../schemas';

export function RegisterCompanyPage() {
  const form = useForm<RegisterCompanyInput>({
    resolver: zodResolver(registerCompanySchema),
    defaultValues: { companyName: '', industry: '', firstName: '', lastName: '', email: '', password: '', confirmPassword: '' },
  });
  const register = useMutation({ mutationFn: authApi.registerCompany });
  const { errors } = form.formState;

  if (register.isSuccess) return <CheckInbox email={form.getValues('email')} />;

  return (
    <AuthLayout
      title="Inscrire votre entreprise"
      intro="Créez l’espace de travail de votre équipe. Vous en serez l’administrateur, avec 14 jours d’essai du forfait Starter."
      footer={
        <>
          Déjà inscrit ?{' '}
          <Link className="font-medium text-pine hover:underline" to="/login">
            Se connecter
          </Link>
        </>
      }
    >
      <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => register.mutate(v))}>
        {register.error && <Alert>{register.error.message}</Alert>}
        <fieldset className="space-y-5">
          <legend className="mb-3 text-sm font-semibold">Entreprise</legend>
          <FormField label="Nom de l’entreprise" error={errors.companyName}>
            <Input autoComplete="organization" {...form.register('companyName')} />
          </FormField>
          <FormField label="Secteur d’activité (facultatif)" error={errors.industry}>
            <Input placeholder="Ex. Logiciel, Santé, Distribution" {...form.register('industry')} />
          </FormField>
        </fieldset>
        <fieldset className="space-y-5 border-t pt-5">
          <legend className="mb-3 pt-5 text-sm font-semibold">Votre compte administrateur</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Prénom" error={errors.firstName}>
              <Input autoComplete="given-name" {...form.register('firstName')} />
            </FormField>
            <FormField label="Nom" error={errors.lastName}>
              <Input autoComplete="family-name" {...form.register('lastName')} />
            </FormField>
          </div>
          <FormField label="Email professionnel" error={errors.email}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </FormField>
          <FormField label="Mot de passe" error={errors.password} hint="10 caractères minimum, avec majuscule, minuscule et chiffre.">
            <PasswordInput autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label="Confirmer le mot de passe" error={errors.confirmPassword}>
            <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
          </FormField>
        </fieldset>
        <Button type="submit" className="w-full" size="lg" loading={register.isPending}>
          Créer l’espace entreprise
        </Button>
      </form>
    </AuthLayout>
  );
}
