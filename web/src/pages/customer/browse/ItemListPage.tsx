import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { PackageSearch } from 'lucide-react';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { Category, Item, Module } from '@/lib/types';
import { useModuleBySlug } from '@/hooks/useConfig';
import { useGeoParams } from '@/store/geo';
import { Chip, EmptyState, ErrorState } from '@/components/ui';
import { ItemCard, ItemCardSkeleton, ITEM_GRID } from '@/components/shop';
import { BackButton, Breadcrumbs, LoadMore, useBrowseModule, usePagedList } from '../shared';
import { ITEM_SORTS, SortSelect } from './filters';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const PRICE_RANGES = [
  { key: 'u10', label: (m: (n: number) => string) => `Under ${m(10)}`, min: undefined, max: 10 },
  { key: '10-25', label: (m: (n: number) => string) => `${m(10)} – ${m(25)}`, min: 10, max: 25 },
  { key: '25-50', label: (m: (n: number) => string) => `${m(25)} – ${m(50)}`, min: 25, max: 50 },
  { key: '50+', label: (m: (n: number) => string) => `${m(50)}+`, min: 50, max: undefined },
];

function pageTitle(module: Module, sp: URLSearchParams) {
  const noun = module.type === 'food' ? 'dishes' : 'products';
  if (sp.get('recommended')) return 'Recommended for you';
  if (sp.get('discounted')) return 'Best deals';
  if (sp.get('sort') === 'newest') return 'New arrivals';
  if (sp.get('sort') === 'popular') return `Popular ${noun}`;
  if (sp.get('sort') === 'rating') return `Top rated ${noun}`;
  return `All ${noun}`;
}

/** Filterable product grid for a module ("See all" target of the home feed sections). */
export default function ItemListPage() {
  const { module: slug } = useParams();
  const module = useModuleBySlug(slug);
  useBrowseModule(module?.id);
  const [sp, setSp] = useSearchParams();
  useDocumentTitle(module ? `${pageTitle(module, sp)} · ${module.name}` : null);
  const geo = useGeoParams();
  const sort = sp.get('sort') || 'popular';
  const price = PRICE_RANGES.find((p) => p.key === sp.get('price'));
  const categoryId = Number(sp.get('category')) || undefined;
  const flag = (k: string) => sp.get(k) === '1';
  const set = (k: string, v?: string | null) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
  };
  const params = {
    moduleId: module?.id,
    sort,
    categoryId,
    discounted: flag('discounted') || undefined,
    recommended: flag('recommended') || undefined,
    veg: flag('veg') || undefined,
    nonveg: flag('nonveg') || undefined,
    minRating: flag('rated') ? 4 : undefined,
    minPrice: price?.min,
    maxPrice: price?.max,
    ...geo,
  };
  const cats = useQuery({ queryKey: ['categories', module?.id], queryFn: () => api.get<Category[]>('/categories', { moduleId: module!.id }), enabled: !!module, staleTime: 5 * 60_000 });
  const list = usePagedList<Item>(['items', 'list', params], '/items', params, { enabled: !!module });

  if (!module) return <Navigate to="/" replace />;
  if (module.type === 'parcel') return <Navigate to="/parcel" replace />;

  return (
    <div className="page-container space-y-5 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton fallback={`/m/${module.slug}`} className="lg:hidden" />
        <div className="min-w-0">
          <Breadcrumbs className="mb-1 hidden lg:flex" items={[{ label: 'Home', to: '/' }, { label: module.name, to: `/m/${module.slug}` }, { label: pageTitle(module, sp) }]} />
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{pageTitle(module, sp)}</h1>
        </div>
      </div>

      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
        <SortSelect value={sort} onChange={(v) => set('sort', v === 'popular' ? null : v)} options={ITEM_SORTS} />
        <span className="h-5 w-px shrink-0 bg-line" />
        <Chip active={flag('discounted')} onClick={() => set('discounted', flag('discounted') ? null : '1')}>
          On sale
        </Chip>
        <Chip active={flag('recommended')} onClick={() => set('recommended', flag('recommended') ? null : '1')}>
          Recommended
        </Chip>
        <Chip active={flag('rated')} onClick={() => set('rated', flag('rated') ? null : '1')}>
          Rating 4.0+
        </Chip>
        {module.type === 'food' && (
          <>
            <Chip active={flag('veg')} onClick={() => set('veg', flag('veg') ? null : '1')}>
              🟢 Veg
            </Chip>
            <Chip active={flag('nonveg')} onClick={() => set('nonveg', flag('nonveg') ? null : '1')}>
              🔴 Non-veg
            </Chip>
          </>
        )}
        {PRICE_RANGES.map((p) => (
          <Chip key={p.key} active={price?.key === p.key} onClick={() => set('price', price?.key === p.key ? null : p.key)}>
            {p.label((n) => money(n).replace(/\.00$/, ''))}
          </Chip>
        ))}
      </div>

      {!!cats.data?.length && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
          <Chip active={!categoryId} onClick={() => set('category', null)}>
            All categories
          </Chip>
          {cats.data.map((c) => (
            <Chip key={c.id} active={categoryId === c.id} onClick={() => set('category', String(c.id))}>
              {c.name}
            </Chip>
          ))}
        </div>
      )}

      {list.isLoading ? (
        <div className={ITEM_GRID}>
          {Array.from({ length: 10 }, (_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState icon={<PackageSearch />} title="Nothing matches these filters" description="Try removing a filter or two." />
      ) : (
        <>
          <div className={ITEM_GRID}>
            {list.rows.map((i) => (
              <ItemCard key={i.id} item={i} />
            ))}
          </div>
          <LoadMore hasNext={list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} shown={list.rows.length} total={list.total} />
        </>
      )}
    </div>
  );
}
