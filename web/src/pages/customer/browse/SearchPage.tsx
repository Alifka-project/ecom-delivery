import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { History, PackageSearch, Search, Store as StoreIcon, TrendingUp, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { Category, Item, Store } from '@/lib/types';
import { useModules } from '@/hooks/useConfig';
import { useDebounce } from '@/hooks/useUtils';
import { useGeoParams } from '@/store/geo';
import { Chip, EmptyState, ErrorState, inputClass, Tabs } from '@/components/ui';
import { ItemCard, ItemCardSkeleton, ITEM_GRID, StoreRow } from '@/components/shop';
import { BackButton, LoadMore, useBrowseModule, usePagedList } from '../shared';
import { ITEM_SORTS, SortSelect } from './filters';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const RECENT_KEY = 'martly-recent-searches';
const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};
const saveRecent = (list: string[]) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* storage unavailable */
  }
};

export default function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const modules = useModules().filter((m) => m.type !== 'parcel');
  const [q, setQ] = useState(sp.get('q') || '');
  const typed = useDebounce(q.trim(), 350);
  const term = (sp.get('q') || '').trim();
  useDocumentTitle(term ? `Results for “${term}”` : 'Search');
  const module = modules.find((m) => m.slug === sp.get('module'));
  useBrowseModule(module?.id);
  const tab = sp.get('tab') === 'stores' ? 'stores' : 'items';
  const sort = sp.get('sort') || 'popular';
  const geo = useGeoParams();
  const [recent, setRecent] = useState<string[]>(readRecent);
  const input = useRef<HTMLInputElement>(null);

  const update = (k: string, v?: string | null) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
  };

  useEffect(() => {
    if (typed !== term) update('q', typed || null);
    if (typed.length >= 3) {
      const next = [typed, ...readRecent().filter((r) => r.toLowerCase() !== typed.toLowerCase())];
      saveRecent(next);
      setRecent(next.slice(0, 8));
    }
  }, [typed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) input.current?.focus();
  }, []);

  const active = term.length >= 2;
  const items = usePagedList<Item>(['items', 'search', term, module?.id, sort, geo], '/items', { q: term, moduleId: module?.id, sort, ...geo }, { enabled: active });
  const stores = usePagedList<Store>(['stores', 'search', term, module?.id, geo], '/stores', { q: term, moduleId: module?.id, ...geo }, { enabled: active, limit: 20 });
  const cats = useQuery({ queryKey: ['categories', 'all'], queryFn: () => api.get<Category[]>('/categories'), staleTime: 10 * 60_000, enabled: !active });

  return (
    <div className="page-container space-y-5 py-4 sm:py-8">
      <div className="flex items-center gap-2">
        <BackButton className="lg:hidden" />
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            update('q', q.trim() || null);
            input.current?.blur();
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={input}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={module ? `Search in ${module.name}…` : 'Search for stores, products or dishes'}
            className={cn(inputClass, 'h-12 rounded-2xl pl-10 pr-10 text-[15px] [&::-webkit-search-cancel-button]:hidden')}
            aria-label="Search"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100" aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <Chip active={!module} onClick={() => update('module', null)}>
          All services
        </Chip>
        {modules.map((m) => (
          <Chip key={m.id} active={module?.id === m.id} onClick={() => update('module', m.slug)} icon={<span>{m.icon}</span>}>
            {m.name}
          </Chip>
        ))}
      </div>

      {!active ? (
        <div className="space-y-8 pt-2">
          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <History className="h-4 w-4 text-slate-400" /> Recent searches
                </h2>
                <button
                  onClick={() => {
                    saveRecent([]);
                    setRecent([]);
                  }}
                  className="text-xs font-semibold text-muted hover:text-ink"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recent.map((r) => (
                  <Chip key={r} onClick={() => setQ(r)}>
                    {r}
                  </Chip>
                ))}
              </div>
            </section>
          )}
          {!!cats.data?.length && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                <TrendingUp className="h-4 w-4 text-brand-600" /> Popular categories
              </h2>
              <div className="flex flex-wrap gap-2">
                {cats.data
                  .filter((c) => !module || c.moduleId === module.id)
                  .slice(0, 18)
                  .map((c) => (
                    <Link key={c.id} to={`/category/${c.id}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-brand-300 hover:text-brand-700">
                      {c.name}
                    </Link>
                  ))}
              </div>
            </section>
          )}
          <EmptyState icon={<Search />} title="What are you looking for?" description="Search across stores, restaurants, pharmacies and shops near you." />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Tabs
              value={tab}
              onChange={(v) => update('tab', v === 'items' ? null : v)}
              items={[
                { value: 'items', label: 'Products', count: items.total },
                { value: 'stores', label: 'Stores', count: stores.total },
              ]}
              className="flex-1"
            />
            {tab === 'items' && <SortSelect value={sort} onChange={(v) => update('sort', v === 'popular' ? null : v)} options={ITEM_SORTS} className="mb-1" />}
          </div>
          {tab === 'items' ? (
            items.isLoading ? (
              <div className={ITEM_GRID}>
                {Array.from({ length: 10 }, (_, i) => (
                  <ItemCardSkeleton key={i} />
                ))}
              </div>
            ) : items.isError ? (
              <ErrorState error={items.error} onRetry={() => items.refetch()} />
            ) : !items.rows.length ? (
              <EmptyState
                icon={<PackageSearch />}
                title={`No products match “${term}”`}
                description={stores.total ? `We found ${stores.total} matching stores instead.` : 'Check the spelling or try a more general word.'}
                action={
                  stores.total ? (
                    <button onClick={() => update('tab', 'stores')} className="text-sm font-semibold text-brand-700 hover:underline">
                      Show stores
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className={ITEM_GRID}>
                  {items.rows.map((i) => (
                    <ItemCard key={i.id} item={i} />
                  ))}
                </div>
                <LoadMore hasNext={items.hasNextPage} loading={items.isFetchingNextPage} onClick={() => items.fetchNextPage()} shown={items.rows.length} total={items.total} />
              </>
            )
          ) : stores.isLoading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
              ))}
            </div>
          ) : stores.isError ? (
            <ErrorState error={stores.error} onRetry={() => stores.refetch()} />
          ) : !stores.rows.length ? (
            <EmptyState icon={<StoreIcon />} title={`No stores match “${term}”`} description="Try searching for a product instead." />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {stores.rows.map((s) => (
                  <StoreRow key={s.id} store={s} />
                ))}
              </div>
              <LoadMore hasNext={stores.hasNextPage} loading={stores.isFetchingNextPage} onClick={() => stores.fetchNextPage()} shown={stores.rows.length} total={stores.total} />
            </>
          )}
        </>
      )}
    </div>
  );
}
