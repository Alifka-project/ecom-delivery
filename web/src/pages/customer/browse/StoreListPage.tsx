import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Store as StoreIcon } from 'lucide-react';
import { api } from '@/lib/api';
import type { Category, Store } from '@/lib/types';
import { useModuleBySlug } from '@/hooks/useConfig';
import { useDebounce } from '@/hooks/useUtils';
import { useGeoParams } from '@/store/geo';
import { EmptyState, ErrorState, LinkButton, SearchInput, Select } from '@/components/ui';
import { StoreCard, StoreCardSkeleton, STORE_GRID } from '@/components/shop';
import { BackButton, Breadcrumbs, LoadMore, LocationHint, storeNoun, useBrowseModule, usePagedList } from '../shared';
import { StoreFilterBar, useStoreFilters } from './filters';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function StoreListPage() {
  const { module: slug } = useParams();
  const module = useModuleBySlug(slug);
  useBrowseModule(module?.id);
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const term = useDebounce(q.trim(), 300);
  const categoryId = Number(sp.get('category')) || undefined;
  const filters = useStoreFilters();
  const geo = useGeoParams();
  useDocumentTitle(module && module.type !== 'parcel' ? `${storeNoun(module.type)} · ${module.name}` : null);

  useEffect(() => {
    const n = new URLSearchParams(sp);
    if (term) n.set('q', term);
    else n.delete('q');
    if (n.toString() !== sp.toString()) setSp(n, { replace: true });
  }, [term]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = useQuery({ queryKey: ['categories', module?.id], queryFn: () => api.get<Category[]>('/categories', { moduleId: module!.id }), enabled: !!module, staleTime: 5 * 60_000 });
  const list = usePagedList<Store>(
    ['stores', 'list', module?.id, term, categoryId, filters.filterParam, filters.sort, geo],
    '/stores',
    { moduleId: module?.id, q: term || undefined, categoryId, filter: filters.filterParam, sort: filters.sort, ...geo },
    { enabled: !!module },
  );

  if (!module) return <Navigate to="/" replace />;
  if (module.type === 'parcel') return <Navigate to="/parcel" replace />;
  const noun = storeNoun(module.type);

  return (
    <div className="page-container space-y-5 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton fallback={`/m/${module.slug}`} className="lg:hidden" />
        <div className="min-w-0">
          <Breadcrumbs className="mb-1 hidden lg:flex" items={[{ label: 'Home', to: '/' }, { label: module.name, to: `/m/${module.slug}` }, { label: noun }]} />
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">All {noun.toLowerCase()}</h1>
        </div>
      </div>
      <LocationHint />
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput value={q} onChange={setQ} placeholder={`Search ${noun.toLowerCase()} or cuisines`} className="flex-1" />
        <Select
          value={categoryId ?? ''}
          onChange={(e) => {
            const n = new URLSearchParams(sp);
            if (e.target.value) n.set('category', e.target.value);
            else n.delete('category');
            setSp(n, { replace: true });
          }}
          options={[{ value: '', label: 'All categories' }, ...(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]}
          className="sm:w-60"
        />
      </div>
      <StoreFilterBar module={module} state={filters} />
      {list.isLoading ? (
        <div className={STORE_GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <StoreCardSkeleton key={i} />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState
          icon={<StoreIcon />}
          title={`No ${noun.toLowerCase()} found`}
          description="Try a different search, remove filters or change your delivery location."
          action={
            <LinkButton to={`/m/${module.slug}/stores`} variant="outline" onClick={() => setQ('')}>
              Reset filters
            </LinkButton>
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted">
            {list.total} {list.total === 1 ? storeNoun(module.type, false).toLowerCase() : noun.toLowerCase()}
          </p>
          <div className={STORE_GRID}>
            {list.rows.map((s) => (
              <StoreCard key={s.id} store={s} />
            ))}
          </div>
          <LoadMore hasNext={list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} shown={list.rows.length} total={list.total} />
        </>
      )}
    </div>
  );
}
