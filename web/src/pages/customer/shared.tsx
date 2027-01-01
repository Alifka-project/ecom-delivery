import { useEffect, type ReactNode } from 'react';
import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ChevronRight, MapPin } from 'lucide-react';
import { api, type Query } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { ModuleType, Paged } from '@/lib/types';
import { useModules } from '@/hooks/useConfig';
import { useGeo } from '@/store/geo';
import { useUI } from '@/store/ui';
import { Button } from '@/components/ui';

export const storeNoun = (type?: ModuleType | null, plural = true) =>
  type === 'food' ? (plural ? 'Restaurants' : 'Restaurant') : type === 'pharmacy' ? (plural ? 'Pharmacies' : 'Pharmacy') : plural ? 'Stores' : 'Store';

/** Marks the module the shopper is browsing (header search scope, module tab, floating cart bar). */
export function useBrowseModule(id?: number | null) {
  const set = useUI((s) => s.setCurrentModule);
  useEffect(() => {
    if (id) set(id);
  }, [id, set]);
}

/** Banner asking for a delivery location (or warning when it is outside every zone). */
export function LocationHint({ className }: { className?: string }) {
  const location = useGeo((s) => s.location);
  const open = useUI((s) => s.openLocation);
  if (location?.zoneId) return null;
  const outside = !!location;
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3', outside ? 'border-amber-200 bg-amber-50' : 'border-brand-200 bg-brand-50/70', className)}>
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', outside ? 'bg-amber-100 text-amber-700' : 'bg-white text-brand-700')}>
        {outside ? <AlertTriangle className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
      </span>
      <p className={cn('min-w-0 flex-1 text-sm', outside ? 'text-amber-900' : 'text-brand-900')}>
        <span className="font-semibold">{outside ? "We don't deliver to your location yet." : 'Set your delivery location'}</span>{' '}
        <span className="hidden sm:inline">{outside ? 'Showing every store — pick an address inside our delivery zones to order.' : 'to see stores near you, accurate delivery fees and times.'}</span>
      </p>
      <Button size="sm" variant={outside ? 'outline' : 'primary'} onClick={open}>
        {outside ? 'Change' : 'Set location'}
      </Button>
    </div>
  );
}

export function Breadcrumbs({ items, className }: { items: Array<{ label: ReactNode; to?: string }>; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap text-xs text-muted', className)}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3 text-slate-300" />}
          {it.to ? (
            <Link to={it.to} className="font-medium hover:text-brand-700">
              {it.label}
            </Link>
          ) : (
            <span className="font-semibold text-slate-700">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Mobile back button: history back when possible, otherwise a fallback route. */
export function BackButton({ fallback = '/', className, label }: { fallback?: string; className?: string; label?: string }) {
  const navigate = useNavigate();
  const loc = useLocation();
  return (
    <button
      onClick={() => (loc.key !== 'default' ? navigate(-1) : navigate(fallback))}
      className={cn('inline-flex items-center gap-1.5 rounded-xl text-sm font-semibold text-slate-600 transition hover:text-ink', className)}
      aria-label="Go back"
    >
      <ArrowLeft className="h-5 w-5" />
      {label}
    </button>
  );
}

/** Module chips (phones): quick switch between services. */
export function ModuleSwitcher({ activeId, className }: { activeId?: number; className?: string }) {
  const modules = useModules();
  return (
    <div className={cn('no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6', className)}>
      {modules.map((m) => {
        const active = m.id === activeId;
        return (
          <Link
            key={m.id}
            to={m.type === 'parcel' ? '/parcel' : `/m/${m.slug}`}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition',
              active ? 'border-transparent text-white shadow-sm' : 'border-line bg-white text-slate-700',
            )}
            style={active ? { backgroundColor: m.color } : undefined}
          >
            <span className="text-base leading-none">{m.icon}</span>
            {m.name}
          </Link>
        );
      })}
    </div>
  );
}

/** Infinite "load more" list over a paged endpoint. */
export function usePagedList<T>(key: QueryKey, path: string, params: Query, opts: { enabled?: boolean; limit?: number } = {}) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api.get<Paged<T>>(path, { ...params, page: pageParam, limit: opts.limit ?? 24 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled: opts.enabled,
  });
  const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
  const total = q.data?.pages[0]?.total ?? 0;
  return { ...q, rows, total };
}

export function LoadMore({ hasNext, loading, onClick, shown, total }: { hasNext?: boolean; loading?: boolean; onClick: () => void; shown: number; total: number }) {
  if (!total) return null;
  return (
    <div className="mt-8 flex flex-col items-center gap-2">
      <p className="text-xs text-muted">
        Showing {shown} of {total}
      </p>
      {hasNext && (
        <Button variant="outline" loading={loading} onClick={onClick}>
          Load more
        </Button>
      )}
    </div>
  );
}

/** Filters kept in the URL (?sort=…&filter=…) so results are shareable and survive refresh. */
export function toggleListParam(sp: URLSearchParams, key: string, value: string) {
  const list = (sp.get(key) || '').split(',').filter(Boolean);
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  const n = new URLSearchParams(sp);
  if (next.length) n.set(key, next.join(','));
  else n.delete(key);
  return n;
}
