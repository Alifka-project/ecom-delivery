import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight, Award, BadgePercent, Clock3, FileText, Flame, Heart, Sparkles, Store as StoreIcon, Zap } from 'lucide-react';
import { api, assetUrl } from '@/lib/api';
import type { HomeFeed, Module, Store } from '@/lib/types';
import { useModuleBySlug, useSettings } from '@/hooks/useConfig';
import { useGeoParams } from '@/store/geo';
import { Countdown, EmptyState, ErrorState, LinkButton, Skeleton } from '@/components/ui';
import {
  BannerCarousel,
  CategoryRail,
  CouponCard,
  HScroll,
  ItemCarousel,
  SectionHeader,
  StoreCard,
  StoreCarousel,
  StoreCardSkeleton,
  STORE_GRID,
} from '@/components/shop';
import { LoadMore, LocationHint, ModuleSwitcher, storeNoun, useBrowseModule, usePagedList } from '../shared';
import { StoreFilterBar, useStoreFilters } from '../browse/filters';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const itemNoun = (m: Module) => (m.type === 'food' ? 'dishes' : m.type === 'pharmacy' ? 'health essentials' : 'products');

function ModuleHero({ module, storeCount }: { module: Module; storeCount?: number }) {
  return (
    <div className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lift sm:p-7" style={{ background: `linear-gradient(135deg, ${module.color}, ${module.color}cc)` }}>
      <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/95 shadow-lg sm:h-20 sm:w-20">
          {module.thumbnail ? <img src={assetUrl(module.thumbnail)} alt="" className="h-12 w-12 sm:h-16 sm:w-16" /> : <span className="text-4xl">{module.icon}</span>}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{module.name}</h1>
          <p className="mt-0.5 text-sm text-white/85 sm:text-base">{module.description}</p>
          {storeCount !== undefined && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
              <StoreIcon className="h-3.5 w-3.5" /> {storeCount} {storeNoun(module.type, storeCount !== 1).toLowerCase()} delivering to you
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AllStores({ module }: { module: Module }) {
  const geo = useGeoParams();
  const filters = useStoreFilters();
  const list = usePagedList<Store>(['stores', 'list', module.id, filters.filterParam, filters.sort, geo], '/stores', {
    moduleId: module.id,
    filter: filters.filterParam,
    sort: filters.sort,
    ...geo,
  });
  const noun = storeNoun(module.type);
  return (
    <section id="all-stores" className="scroll-mt-40">
      <SectionHeader title={`All ${noun.toLowerCase()}`} subtitle={list.total ? `${list.total} ${noun.toLowerCase()} available` : undefined} />
      <StoreFilterBar module={module} state={filters} className="mb-5" />
      {list.isLoading ? (
        <div className={STORE_GRID}>
          {Array.from({ length: 8 }, (_, i) => (
            <StoreCardSkeleton key={i} />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState icon={<StoreIcon />} title={`No ${noun.toLowerCase()} match these filters`} description="Try removing a filter or changing your location." />
      ) : (
        <>
          <div className={STORE_GRID}>
            {list.rows.map((s) => (
              <StoreCard key={s.id} store={s} />
            ))}
          </div>
          <LoadMore hasNext={list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} shown={list.rows.length} total={list.total} />
        </>
      )}
    </section>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="aspect-[5/2]" />
        <Skeleton className="hidden aspect-[5/2] sm:block" />
        <Skeleton className="hidden aspect-[5/2] lg:block" />
      </div>
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-20 shrink-0" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StoreCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export default function ModuleHomePage() {
  const { module: slug } = useParams();
  const module = useModuleBySlug(slug);
  const settings = useSettings();
  useBrowseModule(module?.id);
  useDocumentTitle(module?.name);
  const geo = useGeoParams();
  const feed = useQuery({
    queryKey: ['home', module?.id, geo],
    queryFn: () => api.get<HomeFeed>('/home', { moduleId: module!.id, ...geo }),
    enabled: !!module && module.type !== 'parcel',
  });

  if (!module) {
    return (
      <div className="page-container py-16">
        <EmptyState title="This service isn't available" description="It may have been turned off. Pick another service to keep shopping." action={<LinkButton to="/">Back to home</LinkButton>} />
      </div>
    );
  }
  if (module.type === 'parcel') return <Navigate to="/parcel" replace />;

  const d = feed.data;
  const noun = storeNoun(module.type);
  const base = `/m/${module.slug}`;
  return (
    <div className="page-container space-y-10 py-5 sm:py-8">
      <ModuleSwitcher activeId={module.id} className="lg:hidden" />
      <LocationHint />
      <ModuleHero module={module} storeCount={d?.storeCount} />

      {feed.isLoading ? (
        <FeedSkeleton />
      ) : feed.isError ? (
        <ErrorState error={feed.error} onRetry={() => feed.refetch()} />
      ) : d ? (
        <>
          {d.banners.length > 0 && <BannerCarousel banners={d.banners} />}

          {d.categories.length > 0 && (
            <section>
              <SectionHeader title="Shop by category" />
              <CategoryRail categories={d.categories} />
            </section>
          )}

          {d.campaigns.map((c) => (
            <section key={c.id} className="overflow-hidden rounded-3xl border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-rose-50 p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink sm:text-xl">
                    <Zap className="h-5 w-5 fill-orange-500 text-orange-500" /> {c.title}
                  </h2>
                  {c.description && <p className="text-sm text-muted">{c.description}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-slate-600">Ends in</span>
                  <Countdown to={c.endAt} className="text-sm text-orange-700" />
                  <Link to={`/campaign/${c.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
                    See all <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              {c.items.length > 0 ? <ItemCarousel items={c.items} /> : <p className="text-sm text-muted">Deals are being added — check back soon.</p>}
            </section>
          ))}

          {d.coupons.length > 0 && (
            <section>
              <SectionHeader title="Offers for you" subtitle="Copy a code and apply it at checkout" to="/offers" icon={<BadgePercent className="h-5 w-5 text-rose-500" />} />
              <HScroll>
                {d.coupons.map((c) => (
                  <CouponCard key={c.id} coupon={c} className="w-[86%] shrink-0 sm:w-[340px]" />
                ))}
              </HScroll>
            </section>
          )}

          {module.type === 'pharmacy' && (
            <div className="flex flex-col items-start gap-4 rounded-3xl border border-sky-200 bg-sky-50 p-5 sm:flex-row sm:items-center">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-soft">
                <FileText className="h-6 w-6" />
              </span>
              <div className="flex-1">
                <h3 className="font-bold text-sky-950">Ordering prescription medicine?</h3>
                <p className="text-sm text-sky-900/80">Add it to your cart and upload a photo of your prescription at checkout — a licensed pharmacist checks every order.</p>
              </div>
            </div>
          )}

          {d.featuredStores.length > 0 && (
            <section>
              <SectionHeader title={`Featured ${noun.toLowerCase()}`} icon={<Award className="h-5 w-5 text-violet-500" />} to={`${base}/stores?filter=featured`} />
              <StoreCarousel stores={d.featuredStores} />
            </section>
          )}

          {d.popularItems.length > 0 && (
            <section>
              <SectionHeader title={`Popular ${itemNoun(module)}`} subtitle="What everyone's ordering right now" icon={<Flame className="h-5 w-5 text-orange-500" />} to={`${base}/items?sort=popular`} />
              <ItemCarousel items={d.popularItems} />
            </section>
          )}

          {(d.nearbyStores.length > 0 ? d.nearbyStores : d.popularStores).length > 0 && (
            <section>
              <SectionHeader
                title={d.nearbyStores.length ? `${noun} near you` : `Popular ${noun.toLowerCase()}`}
                to={`${base}/stores${d.nearbyStores.length ? '?sort=distance' : ''}`}
              />
              <StoreCarousel stores={d.nearbyStores.length ? d.nearbyStores : d.popularStores} />
            </section>
          )}

          {d.discountedItems.length > 0 && (
            <section>
              <SectionHeader title="Best deals" subtitle="Big savings on everyday favourites" icon={<BadgePercent className="h-5 w-5 text-rose-500" />} to={`${base}/items?discounted=1&sort=discount`} />
              <ItemCarousel items={d.discountedItems} />
            </section>
          )}

          {d.recommendedItems.length > 0 && (
            <section>
              <SectionHeader title="Recommended for you" icon={<Heart className="h-5 w-5 text-rose-500" />} to={`${base}/items?recommended=1`} />
              <ItemCarousel items={d.recommendedItems} />
            </section>
          )}

          {d.topRatedStores.length > 0 && (
            <section>
              <SectionHeader title={`Top rated ${noun.toLowerCase()}`} icon={<Sparkles className="h-5 w-5 text-amber-500" />} to={`${base}/stores?sort=rating`} />
              <StoreCarousel stores={d.topRatedStores} />
            </section>
          )}

          {d.newItems.length > 0 && (
            <section>
              <SectionHeader title="New arrivals" icon={<Clock3 className="h-5 w-5 text-sky-500" />} to={`${base}/items?sort=newest`} />
              <ItemCarousel items={d.newItems} />
            </section>
          )}

          {d.newStores.length > 0 && (
            <section>
              <SectionHeader title={`New on ${settings.businessName}`} to={`${base}/stores?sort=newest`} />
              <StoreCarousel stores={d.newStores} />
            </section>
          )}

          {d.storeCount === 0 ? (
            <EmptyState
              icon={<StoreIcon />}
              title={`No ${noun.toLowerCase()} deliver here yet`}
              description="We're expanding fast. Try a different delivery location or another service."
              action={<LinkButton to="/">Explore other services</LinkButton>}
            />
          ) : (
            <AllStores module={module} />
          )}
        </>
      ) : null}
    </div>
  );
}
