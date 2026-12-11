import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/auth-api';
import { useAuth } from '@/features/auth/AuthProvider';

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'Prénom requis').max(100),
  lastName: z.string().trim().min(1, 'Nom requis').max(100),
});
type ProfileInput = z.infer<typeof profileSchema>;

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    values: { firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' },
  });
  const save = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: (res) => {
      updateUser({ firstName: res.firstName, lastName: res.lastName });
      form.reset({ firstName: res.firstName, lastName: res.lastName });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Profil</h1>
      <Card>
        <CardHeader>
          <CardTitle>Informations personnelles</CardTitle>
          <CardDescription>L’adresse email {user?.email} sert d’identifiant et ne peut pas être modifiée ici.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="max-w-lg space-y-5" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
            {save.error && <Alert>{save.error.message}</Alert>}
            {save.isSuccess && !form.formState.isDirty && <Alert tone="success">Profil enregistré.</Alert>}
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="Prénom" error={form.formState.errors.firstName}>
                <Input autoComplete="given-name" {...form.register('firstName')} />
              </FormField>
              <FormField label="Nom" error={form.formState.errors.lastName}>
                <Input autoComplete="family-name" {...form.register('lastName')} />
              </FormField>
            </div>
            <Button type="submit" loading={save.isPending} disabled={!form.formState.isDirty}>
              Enregistrer
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
