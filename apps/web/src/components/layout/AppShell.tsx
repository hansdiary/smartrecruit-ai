import { Home, LogOut, Menu, ShieldCheck, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { ROLE_SPACES } from '@/features/auth/roles';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

/**
 * Navigation latérale. N'affiche que les écrans réellement disponibles ;
 * les entrées des modules suivants (offres, candidatures…) seront ajoutées à leur livraison.
 */
export function AppShell() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  const space = ROLE_SPACES[user.role];

  const nav = [
    { to: space.path, label: 'Accueil', icon: Home, end: true },
    { to: '/account/profile', label: 'Profil', icon: UserRound },
    { to: '/account/security', label: 'Sécurité', icon: ShieldCheck },
  ];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <Logo className="text-harbor-foreground" />
        <p className="mt-4 truncate text-sm font-medium">{user.organization?.name ?? space.label}</p>
        <p className="text-xs text-harbor-foreground/60">{space.roleLabel}</p>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Navigation principale">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-harbor-foreground/80 transition-colors hover:bg-white/5 hover:text-harbor-foreground',
                isActive && 'bg-white/10 font-medium text-harbor-foreground shadow-[inset_3px_0_0_hsl(var(--pine-soft))]',
              )
            }
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <button
          onClick={() => void signOut()}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-harbor-foreground/80 hover:bg-white/5 hover:text-harbor-foreground"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Se déconnecter
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-screen bg-harbor text-harbor-foreground lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-harbor/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-harbor text-harbor-foreground">
            <Button variant="ghost" size="icon" className="absolute right-2 top-4 text-harbor-foreground hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Fermer le menu">
              <X />
            </Button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur sm:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Ouvrir le menu">
            <Menu />
          </Button>
          <span className="hidden text-sm text-muted-foreground lg:block">{space.label}</span>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm sm:block">
              {user.firstName} {user.lastName}
            </span>
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
