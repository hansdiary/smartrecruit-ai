import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/AuthProvider';
import { ROLE_SPACES } from '@/features/auth/roles';

/**
 * Accueil de chaque espace. Volontairement sans statistiques : les indicateurs du Module H
 * seront calculés sur les données réelles lorsque les offres et candidatures existeront.
 */
export function SpaceHome() {
  const { user } = useAuth();
  if (!user) return null;
  const space = ROLE_SPACES[user.role];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Bonjour {user.firstName}</h1>
        <p className="mt-1 text-muted-foreground">
          {space.label}
          {user.organization && <> — {user.organization.name}</>}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Votre accès</CardTitle>
          <CardDescription>Ce que votre rôle vous permet de faire dans SmartRecruit.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Rôle</dt>
              <dd className="mt-1 font-medium">{space.roleLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Organisation</dt>
              <dd className="mt-1 font-medium">{user.organization?.name ?? 'Aucune (compte plateforme)'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="mt-1 break-all font-medium">{user.email}</dd>
            </div>
          </dl>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              Voir les {user.permissions.length} permissions de ce rôle
            </summary>
            <ul className="mt-3 flex flex-wrap gap-2">
              {user.permissions.map((p) => (
                <li key={p} className="rounded bg-muted px-2 py-1 font-mono text-xs">
                  {p}
                </li>
              ))}
            </ul>
          </details>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        Pensez à vérifier vos{' '}
        <Link to="/account/security" className="font-medium text-pine hover:underline">
          sessions ouvertes
        </Link>{' '}
        si vous vous connectez depuis plusieurs appareils.
      </p>
    </div>
  );
}
