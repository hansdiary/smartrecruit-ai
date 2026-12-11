import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

/** Étapes réelles d'une candidature dans SmartRecruit (statuts du Module D). */
const PIPELINE = ['Reçue', 'En revue', 'Présélectionnée', 'Entretien', 'Acceptée'];

export function AuthLayout({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-harbor px-12 py-10 text-harbor-foreground lg:flex lg:flex-col">
        <Link to="/" className="text-harbor-foreground">
          <Logo />
        </Link>
        <div className="mt-auto max-w-sm">
          <p className="font-display text-3xl font-bold leading-tight">Chaque candidature suit le même chemin, visible par toute l’équipe.</p>
          <ol className="mt-10 space-y-0" aria-label="Étapes d’une candidature">
            {PIPELINE.map((step, i) => (
              <li key={step} className="relative flex items-center gap-4 pb-5 last:pb-0">
                {i < PIPELINE.length - 1 && (
                  <span className="absolute left-[11px] top-6 h-[calc(100%-12px)] w-px bg-harbor-foreground/25" aria-hidden="true" />
                )}
                <span
                  className={
                    i === PIPELINE.length - 1
                      ? 'grid size-6 place-items-center rounded-full bg-pine-soft text-xs font-semibold text-harbor'
                      : 'grid size-6 place-items-center rounded-full border border-harbor-foreground/40 text-xs'
                  }
                >
                  {i + 1}
                </span>
                <span className={i === PIPELINE.length - 1 ? 'font-medium text-pine-soft' : 'text-harbor-foreground/85'}>{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-16 text-sm text-harbor-foreground/60">L’analyse IA éclaire la décision. Elle ne la prend jamais à votre place.</p>
      </aside>

      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:invisible">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-bold">{title}</h1>
          {intro && <div className="mt-2 text-muted-foreground">{intro}</div>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
