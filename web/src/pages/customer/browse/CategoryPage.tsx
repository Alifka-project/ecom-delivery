import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { FolderSearch, PackageSearch, Store as StoreIcon } from 'lucide-react';
import { api } from '@/lib/api';
import type { Category, Item, Module, Store } from '@/lib/types';
import { useGeoParams } from '@/store/geo';
import { Chip, EmptyState, ErrorState, Img, LinkButton, Skeleton, Tabs } from '@/components/ui';
import { ItemCard, ItemCardSkeleton, ITEM_GRID, StoreCard, StoreCardSkeleton, STORE_GRID } from '@/components/shop';
import { BackButton, Breadcrumbs, LoadMore, storeNoun, useBrowseModule, usePagedList } from '../shared';
import { ITEM_SORTS, SortSelect } from './filters';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type CategoryDetail = Category & { children: Category[]; parent: Category | null; module: Module };

export default function CategoryPage() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const geo = useGeoParams();
  const cat = useQuery({ queryKey: ['category', id], queryFn: () => api.get<CategoryDetail>(`/categories/${id}`) });
  const c = cat.data;
  useBrowseModule(c?.moduleId);
  useDocumentTitle(c?.name);
  const sub = Number(sp.get('sub')) || undefined;
  const tab = sp.get('tab') === 'stores' ? 'stores' : 'items';
  const sort = sp.get('sort') || 'popular';
  const categoryId = sub ?? c?.id;
  const update = (k: string, v?: string | null) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
  };
  const items = usePagedList<Item>(['items', 'category', categoryId, sort, geo], '/items', { categoryId, moduleId: c?.moduleId, sort, ...geo }, { enabled: !!c });
  const stores = usePagedList<Store>(['stores', 'category', categoryId, geo], '/stores', { categoryId, moduleId: c?.moduleId, ...geo }, { enabled: !!c });

  if (cat.isLoading) {
    return (
      <div className="page-container space-y-5 py-8">
        <Skeleton className="h-28 rounded-3xl" />
        <div className={ITEM_GRID}>
          {Array.from({ length: 10 }, (_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }
  if (cat.isError || !c) {
    return (
      <div className="page-container py-16">
        <EmptyState icon={<FolderSearch />} title="Category not found" action={<LinkButton to="/">Back to home</LinkButton>} />
      </div>
    );
  }
  const noun = storeNoun(c.module?.type);

  return (
    <div className="page-container space-y-5 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton fallback={`/m/${c.module?.slug ?? ''}`} className="lg:hidden" />
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            ...(c.module ? [{ label: c.module.name, to: `/m/${c.module.slug}` }] : []),
            ...(c.parent ? [{ label: c.parent.name, to: `/category/${c.parent.id}` }] : []),
            { label: c.name },
          ]}
        />
      </div>
      <div className="flex items-center gap-4 rounded-3xl border border-line bg-white p-4 shadow-soft sm:p-5">
        <Img src={c.image} alt="" className="h-16 w-16 shrink-0 rounded-2xl border border-line sm:h-20 sm:w-20" />
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{c.name}</h1>
          <p className="text-sm text-muted">
            {items.total ? `${items.total} products` : 'Products'} from {stores.total || 'local'} {noun.toLowerCase()}
          </p>
        </div>
      </div>

      {c.children.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
          <Chip active={!sub} onClick={() => update('sub', null)}>
            All {c.name}
          </Chip>
          {c.children.map((ch) => (
            <Chip key={ch.id} active={sub === ch.id} onClick={() => update('sub', String(ch.id))}>
              {ch.name}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={tab}
          onChange={(v) => update('tab', v === 'items' ? null : v)}
          items={[
            { value: 'items', label: 'Products', count: items.total },
            { value: 'stores', label: noun, count: stores.total },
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
          <EmptyState icon={<PackageSearch />} title="No products here yet" description="Stores near you haven't listed anything in this category." />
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
        <div className={STORE_GRID}>
          {Array.from({ length: 4 }, (_, i) => (
            <StoreCardSkeleton key={i} />
          ))}
        </div>
      ) : !stores.rows.length ? (
        <EmptyState icon={<StoreIcon />} title={`No ${noun.toLowerCase()} found`} />
      ) : (
        <>
          <div className={STORE_GRID}>
            {stores.rows.map((s) => (
              <StoreCard key={s.id} store={s} />
            ))}
          </div>
          <LoadMore hasNext={stores.hasNextPage} loading={stores.isFetchingNextPage} onClick={() => stores.fetchNextPage()} shown={stores.rows.length} total={stores.total} />
        </>
      )}
    </div>
  );
}
