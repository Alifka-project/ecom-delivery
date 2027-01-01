import { useCallback, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, MessageCircle, Phone } from 'lucide-react';
import dayjs from 'dayjs';
import { apiUrl, type Query } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/format';
import type { BankInfo } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { Button, buttonClass, Card, inputClass, Select, Skeleton } from '@/components/ui';

// ---------------------------------------------------------------- URL state

type Patch = Record<string, string | number | null | undefined>;

/** Page state (tabs, filters, page number) kept in the URL query string. Any change other than `page` resets the page. */
export function useQueryState() {
  const [params, setParams] = useSearchParams();
  const get = useCallback((key: string, fallback = '') => params.get(key) ?? fallback, [params]);
  const set = useCallback(
    (patch: Patch) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined || v === '') next.delete(k);
            else next.set(k, String(v));
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return { params, get, set };
}

// ---------------------------------------------------------------- dates

export const todayStr = () => dayjs().format('YYYY-MM-DD');
export const daysAgoStr = (n: number) => dayjs().subtract(n, 'day').format('YYYY-MM-DD');
export const isDay = (s?: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayjs(s).isValid();

/**
 * "2026-11-07" → "2026-11-07T00:00:00". The API runs `new Date(value)` on date filters, and date-only strings are parsed
 * as UTC midnight, which lands on the previous day for servers west of UTC. A local date-time string avoids that.
 */
export const dayParam = (d?: string | null) => (isDay(d) ? `${d}T00:00:00` : undefined);

// ---------------------------------------------------------------- downloads

/** Downloads a file from an endpoint that needs the admin Bearer token (e.g. the orders CSV). */
export async function downloadWithAuth(path: string, params: Query, filename: string) {
  const token = useAuth.getState().token;
  let res: Response;
  try {
    res = await fetch(apiUrl(path, params), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  if (!res.ok) {
    let message = res.statusText || 'Download failed';
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      message = body.error?.message || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------------------------------------------------------- filters

export function ModuleSelect({ value, onChange, className, allLabel = 'All modules' }: { value?: number; onChange: (id?: number) => void; className?: string; allLabel?: string }) {
  const { modules } = useAppConfig();
  return (
    <div className={className}>
      <Select
        aria-label="Module"
        value={value ?? ''}
        onChange={(e) => onChange(Number(e.target.value) || undefined)}
        placeholder={allLabel}
        options={modules.map((m) => ({ value: m.id, label: `${m.icon ? `${m.icon} ` : ''}${m.name}` }))}
      />
    </div>
  );
}

export function ZoneSelect({ value, onChange, className, allLabel = 'All zones' }: { value?: number; onChange: (id?: number) => void; className?: string; allLabel?: string }) {
  const { zones } = useAppConfig();
  return (
    <div className={className}>
      <Select
        aria-label="Zone"
        value={value ?? ''}
        onChange={(e) => onChange(Number(e.target.value) || undefined)}
        placeholder={allLabel}
        options={zones.map((z) => ({ value: z.id, label: z.name }))}
      />
    </div>
  );
}

/** Native date input with its label shown inside the field, so a from/to pair reads at a glance. */
function DateField({ label, value, min, max, onChange }: { label: string; value: string; min?: string; max?: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-xs font-semibold text-muted">{label}</span>
      <input type="date" aria-label={`${label} date`} value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, 'pl-12')} />
    </label>
  );
}

/** Two native date inputs (from / to) in YYYY-MM-DD. */
export function DateRangeInputs({
  from,
  to,
  onChange,
  className,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-2 min-[400px]:grid-cols-2', className)}>
      <DateField label="From" value={from} max={to || undefined} onChange={(v) => onChange({ from: v, to })} />
      <DateField label="To" value={to} min={from || undefined} onChange={(v) => onChange({ from, to: v })} />
    </div>
  );
}

// ---------------------------------------------------------------- small display helpers

export const TONE_DOT: Record<Tone, string> = {
  gray: 'bg-slate-400',
  green: 'bg-emerald-500',
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  violet: 'bg-violet-500',
  sky: 'bg-sky-500',
  orange: 'bg-orange-500',
};

export const TONE_SOFT: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  violet: 'bg-violet-50 text-violet-600',
  sky: 'bg-sky-50 text-sky-600',
  orange: 'bg-orange-50 text-orange-600',
};

export function ModuleTag({ module, className }: { module?: { name: string; color: string } | null; className?: string }) {
  if (!module) return <span className="text-muted">—</span>;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-700', className)}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: module.color }} />
      {module.name}
    </span>
  );
}

/** Call / chat / profile buttons for a person card. */
export function ContactActions({ phone, onChat, to, toLabel = 'Profile' }: { phone?: string | null; onChat?: () => void; to?: string; toLabel?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {phone && (
        <a href={`tel:${phone}`} className={buttonClass('outline', 'sm')}>
          <Phone className="h-4 w-4" />
          Call
        </a>
      )}
      {onChat && (
        <Button variant="outline" size="sm" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={onChat}>
          Chat
        </Button>
      )}
      {to && (
        <Link to={to} className={buttonClass('ghost', 'sm')}>
          {toLabel}
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

const BANK_LABEL: Record<string, string> = {
  bankName: 'Bank',
  accountName: 'Account name',
  accountNumber: 'Account number',
  routingNumber: 'Routing number',
  branch: 'Branch',
  iban: 'IBAN',
  swift: 'SWIFT / BIC',
};

export function BankDetails({ info, className }: { info?: BankInfo | null; className?: string }) {
  const rows = Object.entries(info || {}).filter(([, v]) => typeof v === 'string' && v.trim());
  if (!rows.length) return <p className={cn('text-sm text-muted', className)}>No bank details on file</p>;
  return (
    <dl className={cn('grid gap-x-4 gap-y-1.5 text-sm', className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3">
          <dt className="shrink-0 text-muted">{BANK_LABEL[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}</dt>
          <dd className="min-w-0 truncate text-right font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Grid of placeholder cards while a card list loads. */
export function CardGridSkeleton({ count = 6, className, itemClassName = 'h-56' }: { count?: number; className?: string; itemClassName?: string }) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn('rounded-2xl', itemClassName)} />
      ))}
    </div>
  );
}

/** Card section wrapper with a title row; keeps page markup compact. */
export function Section({ title, subtitle, action, children, className, bodyClassName }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <Card className={className}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={bodyClassName}>{children}</div>
    </Card>
  );
}

/** Small "label + value" tile used inside cards. */
export function MiniStat({ label, value, hint, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl bg-slate-50 px-3.5 py-3', className)}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 truncate text-base font-bold text-ink">{value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted">{hint}</p>}
    </div>
  );
}
