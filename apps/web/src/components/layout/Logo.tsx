import { cn } from '@/lib/utils';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="currentColor" className="text-harbor dark:text-pine/20" />
        <path d="M9 21.5c1.4 1.3 3.4 2 5.6 2 3.2 0 5.4-1.6 5.4-4 0-5.2-10-3-10-8 0-2.2 2-3.8 5-3.8 1.9 0 3.6.6 4.8 1.6" fill="none" stroke="#7FD1AE" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="23.5" cy="22.5" r="2.5" fill="#7FD1AE" />
      </svg>
      SmartRecruit
    </span>
  );
}
