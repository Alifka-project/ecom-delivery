import { Link } from 'react-router-dom';
import { useSettings } from '@/hooks/useConfig';
import { assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';

export function LogoMark({ className }: { className?: string }) {
  const s = useSettings();
  if (s.logo) return <img src={assetUrl(s.logo)} alt="" className={cn('h-9 w-9 rounded-xl object-cover', className)} />;
  return (
    <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-700/25', className)}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5.5 8h13l-1.2 11.2a1 1 0 0 1-1 .8H7.7a1 1 0 0 1-1-.8L5.5 8Z" />
        <path d="M9 8V7a3 3 0 0 1 6 0v1" />
        <path d="M9.5 13.5 11.3 15l3.2-3.5" />
      </svg>
    </span>
  );
}

/** Brand mark + business name (from admin settings). */
export function Logo({ to = '/', subtitle, className, compact }: { to?: string; subtitle?: string; className?: string; compact?: boolean }) {
  const s = useSettings();
  return (
    <Link to={to} className={cn('flex shrink-0 items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="leading-none">
          <span className="block text-lg font-extrabold tracking-tight text-ink">{s.businessName}</span>
          {subtitle && <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-wider text-brand-700">{subtitle}</span>}
        </span>
      )}
    </Link>
  );
}
