import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { authApi } from '../auth-api';
import { AuthLayout } from '../components/AuthLayout';

export function VerifyEmailPage() {
  const token = useSearchParams()[0].get('token');
  const verify = useMutation({ mutationFn: authApi.verifyEmail });
  const started = useRef(false);

  useEffect(() => {
    // Le jeton est à usage unique : on évite le double appel du mode strict de React.
    if (token && !started.current) {
      started.current = true;
      verify.mutate(token);
    }
  }, [token, verify]);

  return (
    <AuthLayout title="Confirmation de l’email">
      {!token && <Alert>Ce lien est incomplet. Ouvrez le lien reçu par email, ou demandez-en un nouveau depuis la page de connexion.</Alert>}
      {verify.isPending && (
        <p className="flex items-center gap-3 text-muted-foreground" role="status">
          <Spinner /> Vérification en cours…
        </p>
      )}
      {verify.isSuccess && (
        <div className="space-y-6">
          <Alert tone="success">{verify.data.message}</Alert>
          <Button asChild size="lg">
            <Link to="/login">Se connecter</Link>
          </Button>
        </div>
      )}
      {verify.error && (
        <div className="space-y-6">
          <Alert>{verify.error.message}</Alert>
          <p className="text-sm text-muted-foreground">Connectez-vous avec votre email et votre mot de passe pour recevoir un nouveau lien.</p>
          <Button asChild variant="outline">
            <Link to="/login">Aller à la connexion</Link>
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
