import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2, Search, Store as StoreIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { minutesRange, money } from '@/lib/format';
import type { Item, Store } from '@/lib/types';
import { useModuleById } from '@/hooks/useConfig';
import { useDebounce } from '@/hooks/useUtils';
import { useGeoParams } from '@/store/geo';
import { useUI } from '@/store/ui';
import { Img, inputClass } from '@/components/ui';
import { itemPricing } from '@/components/shop';

export interface SearchResult {
  items: Item[];
  itemTotal: number;
  stores: Store[];
}

/** Desktop header search with instant suggestions (stores + items), scoped to the module being browsed. */
export function HeaderSearch({ className }: { className?: string }) {
  const navigate = useNavigate();
  const loc = useLocation();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(loc.pathname === '/search' ? sp.get('q') || '' : '');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const term = useDebounce(q.trim(), 250);
  const moduleId = useUI((s) => s.currentModuleId);
  const browsing = /^\/(m|store|item|category|campaign|search)\b/.test(loc.pathname);
  const module = useModuleById(browsing ? moduleId : null);
  const geo = useGeoParams();
  const enabled = open && term.length >= 2;
  const res = useQuery({
    queryKey: ['search', 'suggest', term, module?.id ?? null, geo],
    queryFn: () => api.get<SearchResult>('/search', { q: term, limit: 5, moduleId: module?.id, ...geo }),
    enabled,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (loc.pathname === '/search') setQ(sp.get('q') || '');
  }, [loc.pathname, sp]);

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  const submit = () => {
    const t = q.trim();
    if (!t) return;
    go(`/search?q=${encodeURIComponent(t)}${module ? `&module=${module.slug}` : ''}`);
  };

  const stores = res.data?.stores.slice(0, 4) ?? [];
  const items = res.data?.items.slice(0, 5) ?? [];
  return (
    <div ref={ref} className={cn('relative', className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="relative"
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={module ? `Search in ${module.name}…` : 'Search stores, groceries, meals, medicine…'}
          className={cn(inputClass, 'rounded-2xl bg-slate-50 pl-10 pr-24 focus:bg-white [&::-webkit-search-cancel-button]:hidden')}
          aria-label="Search"
        />
        <button type="submit" className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-xl bg-brand-600 px-3.5 text-xs font-bold text-white transition hover:bg-brand-700">
          Search
        </button>
      </form>
      {enabled && (
        <div className="absolute inset-x-0 top-full z-[1500] mt-2 max-h-[70vh] animate-fade-in overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-lift">
          {res.isLoading ? (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </div>
          ) : !stores.length && !items.length ? (
            <p className="px-3 py-4 text-sm text-muted">No matches for “{term}”. Try another word.</p>
          ) : (
            <>
              {stores.length > 0 && (
                <>
                  <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Stores</p>
                  {stores.map((s) => (
                    <button key={s.id} onClick={() => go(`/store/${s.slug}`)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50">
                      {s.logo ? <Img src={s.logo} className="h-9 w-9 shrink-0 rounded-lg border border-line" /> : <StoreIcon className="h-5 w-5 text-slate-400" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{s.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {s.module?.name} · {minutesRange(s.minDeliveryTime, s.maxDeliveryTime)}
                          {!s.open && ' · Closed'}
                        </span>
                      </span>
                    </button>
                  ))}
                </>
              )}
              {items.length > 0 && (
                <>
                  <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Products</p>
                  {items.map((i) => (
                    <button key={i.id} onClick={() => go(`/item/${i.id}`)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50">
                      <Img src={i.image} className="h-9 w-9 shrink-0 rounded-lg border border-line" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{i.name}</span>
                        <span className="block truncate text-xs text-muted">{i.store?.name}</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-ink">{money(itemPricing(i).final)}</span>
                    </button>
                  ))}
                </>
              )}
            </>
          )}
          <button onClick={submit} className="mt-1 flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            See all results for “{q.trim()}”
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
