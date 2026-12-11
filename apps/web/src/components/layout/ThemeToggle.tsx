import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('sr-theme', next ? 'dark' : 'light');
    } catch {
      /* stockage indisponible : le choix reste valable pour la session */
    }
    setDark(next);
  };
  return (
    <Button variant="ghost" size="icon" onClick={toggle} className={className} aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}>
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
