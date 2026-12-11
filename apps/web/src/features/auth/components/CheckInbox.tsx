import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { authApi } from '../auth-api';
import { AuthLayout } from './AuthLayout';

export function CheckInbox({ email }: { email: string }) {
  const resend = useMutation({ mutationFn: () => authApi.resendVerification(email) });
  return (
    <AuthLayout title="Confirmez votre adresse email">
      <div className="space-y-6">
        <MailCheck className="size-10 text-pine" aria-hidden="true" />
        <p>
          Un lien de confirmation a été envoyé à <strong className="break-all">{email}</strong>. Il est valable 24 heures.
        </p>
        {resend.isSuccess && <Alert tone="success">{resend.data.message}</Alert>}
        {resend.error && <Alert>{resend.error.message}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => resend.mutate()} loading={resend.isPending}>
            Renvoyer l’email
          </Button>
          <Button asChild variant="ghost">
            <Link to="/login">Aller à la connexion</Link>
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
