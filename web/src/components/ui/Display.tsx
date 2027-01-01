import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, ImagePlus, Inbox, Loader2, Minus, Plus, RefreshCw, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { initials, money, statusLabel, statusTone, type Tone } from '@/lib/format';
import { Button } from './Button';

// ---------------------------------------------------------------- surfaces

export function Card({ children, className, padded = true, as: As = 'div' }: { children: ReactNode; className?: string; padded?: boolean; as?: 'div' | 'section' | 'article' }) {
  return <As className={cn('rounded-2xl border border-line bg-white shadow-soft', padded && 'p-5', className)}>{children}</As>;
}

export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h3 className="text-base font-bold text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        {back && <div className="mb-2">{back}</div>}
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const Divider = ({ className }: { className?: string }) => <hr className={cn('border-line', className)} />;

// ---------------------------------------------------------------- badges & status

const tones: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function Badge({ children, tone = 'gray', className, dot }: { children: ReactNode; tone?: Tone; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Order status pill with the standard label & colour. */
export const StatusBadge = ({ status, className }: { status: string; className?: string }) => (
  <Badge tone={statusTone(status)} dot className={className}>
    {statusLabel(status)}
  </Badge>
);

export function Avatar({ src, name, size = 40, className, rounded = 'full' }: { src?: string | null; name?: string | null; size?: number; className?: string; rounded?: 'full' | 'xl' }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.38) };
  const r = rounded === 'full' ? 'rounded-full' : 'rounded-xl';
  if (src && !failed) {
    return <img src={assetUrl(src)} alt={name || ''} style={style} onError={() => setFailed(true)} className={cn('shrink-0 bg-slate-100 object-cover', r, className)} />;
  }
  return (
    <span style={style} className={cn('inline-flex shrink-0 items-center justify-center bg-brand-50 font-bold text-brand-700', r, className)}>
      {initials(name)}
    </span>
  );
}

/** Image with lazy loading and a neutral fallback. */
export function Img({ src, alt = '', className, fit = 'cover' }: { src?: string | null; alt?: string; className?: string; fit?: 'cover' | 'contain' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={cn('flex items-center justify-center bg-slate-100 text-slate-300', className)}>
        <ImageOff className="h-6 w-6" />
      </div>
    );
  }
  return <img src={assetUrl(src)} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn(fit === 'cover' ? 'object-cover' : 'object-contain', className)} />;
}

// ---------------------------------------------------------------- loading & empty

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-5 w-5 animate-spin text-brand-600', className)} />;

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-xl bg-slate-200/70', className)} />;

export function PageLoader({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-muted', className)}>
      <Spinner className="h-7 w-7" />
      {label}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400 [&_svg]:h-7 [&_svg]:w-7">{icon || <Inbox />}</div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <EmptyState
      className={className}
      icon={<RefreshCw />}
      title="Couldn't load this"
      description={errorMessage(error)}
      action={
        onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Try again
          </Button>
        )
      }
    />
  );
}

// ---------------------------------------------------------------- data

export function StatCard({
  label,
  value,
  icon,
  hint,
  tone = 'green',
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  const iconTone: Record<Tone, string> = {
    gray: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-rose-50 text-rose-600',
    violet: 'bg-violet-50 text-violet-600',
    sky: 'bg-sky-50 text-sky-600',
    orange: 'bg-orange-50 text-orange-600',
  };
  return (
    <Card className={cn('flex items-start gap-4', className)}>
      {icon && <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-5 [&_svg]:w-5', iconTone[tone])}>{icon}</span>}
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <p className="mt-1 truncate text-2xl font-bold tracking-tight text-ink">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </div>
    </Card>
  );
}

export function KeyValue({ rows, className }: { rows: Array<[ReactNode, ReactNode] | null | false | undefined>; className?: string }) {
  return (
    <dl className={cn('divide-y divide-line text-sm', className)}>
      {rows.filter(Boolean).map((r, i) => {
        const [k, v] = r as [ReactNode, ReactNode];
        return (
          <div key={i} className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-medium text-ink">{v}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

/** Responsive table: horizontal scroll on small screens. */
export function DataTable<T>({
  columns,
  rows,
  loading,
  empty,
  rowKey,
  onRowClick,
  className,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  loading?: boolean;
  empty?: ReactNode;
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  className?: string;
}) {
  const align = (a?: string) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-line bg-white shadow-soft', className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line bg-slate-50/70">
              {columns.map((c) => (
                <th key={c.key} className={cn('whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500', align(c.align), c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3.5">
                      <Skeleton className="h-4 w-full max-w-[140px]" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading &&
              rows?.map((row) => (
                <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined} className={cn('transition-colors', onRowClick && 'cursor-pointer hover:bg-slate-50')}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn('px-4 py-3.5 align-middle', align(c.align), c.className)}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!loading && rows && rows.length === 0 && (empty || <EmptyState title="Nothing here yet" className="py-10" />)}
    </div>
  );
}

export function Pagination({ page, pages, onChange, className }: { page: number; pages: number; onChange: (p: number) => void; className?: string }) {
  if (pages <= 1) return null;
  const nums: (number | '…')[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <nav className={cn('flex items-center justify-center gap-1', className)} aria-label="Pagination">
      <Button variant="ghost" size="icon-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {nums.map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className="px-1.5 text-sm text-muted">
            …
          </span>
        ) : (
          <button
            key={n}
            onClick={() => onChange(n)}
            className={cn('h-8 min-w-8 rounded-lg px-2 text-sm font-semibold transition', n === page ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {n}
          </button>
        ),
      )}
      <Button variant="ghost" size="icon-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}

// ---------------------------------------------------------------- navigation

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

/** Underlined tabs; scrolls horizontally on small screens. */
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: TabItem<T>[]; className?: string }) {
  return (
    <div className={cn('no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1', className)} role="tablist">
      {items.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition',
              active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cn('rounded-full px-1.5 py-px text-[11px] font-bold', active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Pill-style toggle group. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode }>;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={cn('inline-flex rounded-xl bg-slate-100 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 whitespace-nowrap rounded-lg font-semibold transition',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
            o.value === value ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-slate-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children, icon, className }: { active?: boolean; onClick?: () => void; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition',
        active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-700 hover:border-slate-300',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Small popover menu anchored to a trigger. */
export function Dropdown({ trigger, children, align = 'right', className }: { trigger: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); align?: 'left' | 'right'; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative">
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && (
        <div
          className={cn(
            'absolute z-[1500] mt-2 min-w-[200px] animate-fade-in overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-lift',
            align === 'right' ? 'right-0' : 'left-0',
            className,
          )}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger }: { icon?: ReactNode; children: ReactNode; onClick?: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition [&_svg]:h-4 [&_svg]:w-4',
        danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-100',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- commerce bits

export function Stars({ value, size = 14, className, showValue, count }: { value: number; size?: number; className?: string; showValue?: boolean; count?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="inline-flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} style={{ width: size, height: size }} className={i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'} />
        ))}
      </span>
      {showValue && <span className="text-xs font-semibold text-slate-700">{value ? value.toFixed(1) : 'New'}</span>}
      {count !== undefined && <span className="text-xs text-muted">({count})</span>}
    </span>
  );
}

/** Compact "★ 4.6 (120)" pill. */
export function RatingPill({ value, count, className }: { value: number; count?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold text-slate-700', className)}>
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
      {value ? value.toFixed(1) : 'New'}
      {!!count && <span className="font-normal text-muted">({count})</span>}
    </span>
  );
}

export function RatingInput({ value, onChange, size = 30 }: { value: number; onChange: (v: number) => void; size?: number }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="inline-flex gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" onMouseEnter={() => setHover(i)} onClick={() => onChange(i)} aria-label={`${i} ${i === 1 ? 'star' : 'stars'}`} aria-pressed={i === value} className="transition-transform hover:scale-110">
          <Star style={{ width: size, height: size }} className={i <= (hover || value) ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'} />
        </button>
      ))}
    </div>
  );
}

/** Final price with the original price struck through when discounted. */
export function Price({ price, original, className, size = 'md' }: { price: number; original?: number; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const discounted = original !== undefined && original > price + 0.001;
  return (
    <span className={cn('inline-flex items-baseline gap-1.5', className)}>
      <span className={cn('font-bold text-ink', { sm: 'text-sm', md: 'text-base', lg: 'text-2xl' }[size])}>{money(price)}</span>
      {discounted && <span className={cn('text-muted line-through', size === 'lg' ? 'text-base' : 'text-xs')}>{money(original)}</span>}
    </span>
  );
}

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max,
  size = 'md',
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number | null;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const btn = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  return (
    <div className={cn('inline-flex items-center rounded-xl border border-line bg-white', className)}>
      <button type="button" className={cn(btn, 'flex items-center justify-center rounded-l-xl text-slate-600 transition hover:bg-slate-50 disabled:opacity-40')} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label="Decrease">
        {value <= 1 && min === 0 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
      </button>
      <span className={cn('min-w-7 text-center font-bold tabular-nums', size === 'sm' ? 'text-xs' : 'text-sm')}>{value}</span>
      <button
        type="button"
        className={cn(btn, 'flex items-center justify-center rounded-r-xl text-brand-700 transition hover:bg-brand-50 disabled:opacity-40')}
        disabled={max !== undefined && max !== null && value >= max}
        onClick={() => onChange(value + 1)}
        aria-label="Increase"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ProgressBar({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'amber' | 'rose' }) {
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div
        className={cn('h-full rounded-full transition-all', { brand: 'bg-brand-500', amber: 'bg-amber-500', rose: 'bg-rose-500' }[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

/** Live "02:15:09" countdown to a date. */
export function Countdown({ to, className, onDone }: { to: string | Date; className?: string; onDone?: () => void }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, target - now);
  const done = left === 0;
  useEffect(() => {
    if (done) onDone?.();
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const parts = d > 0 ? [`${d}d`, pad(h), pad(m), pad(s)] : [pad(h), pad(m), pad(s)];
  return (
    <span className={cn('inline-flex items-center gap-1 font-bold tabular-nums', className)}>
      {parts.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <span className="opacity-60">:</span>}
          <span className="rounded-md bg-black/10 px-1.5 py-0.5">{p}</span>
        </span>
      ))}
    </span>
  );
}

/** Single image uploader (uploads immediately, returns the stored path). */
export function ImageUpload({
  value,
  onChange,
  label = 'Upload image',
  aspect = 'square',
  className,
  accept = 'image/*',
}: {
  value?: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  aspect?: 'square' | 'wide' | 'banner';
  className?: string;
  accept?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await api.upload(file);
      onChange(url);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const ratio = { square: 'aspect-square', wide: 'aspect-[16/9]', banner: 'aspect-[3/1]' }[aspect];
  const isPdf = value?.toLowerCase().endsWith('.pdf');
  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          'group relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-sm text-muted transition hover:border-brand-400 hover:bg-brand-50/40',
          ratio,
        )}
      >
        {value && !isPdf ? (
          <img src={assetUrl(value)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : value && isPdf ? (
          <span className="font-semibold text-ink">PDF uploaded</span>
        ) : (
          <>
            <ImagePlus className="h-6 w-6 text-slate-400" />
            <span className="px-2 text-center font-medium">{label}</span>
          </>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Spinner />
          </span>
        )}
      </button>
      {value && !busy && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-slate-600 shadow hover:text-rose-600"
          aria-label="Remove image"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
