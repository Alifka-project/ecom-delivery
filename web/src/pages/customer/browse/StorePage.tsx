import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Marker } from 'react-leaflet';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BadgePercent, Bike, CalendarClock, Clock, Info, MapPin, MessageCircle, Navigation, Phone, Share2, ShoppingBag, Star, Store as StoreIcon, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { km, minutesRange, money } from '@/lib/format';
import type { Item, Paged, StoreDetail } from '@/lib/types';
import { useModuleById, useSettings } from '@/hooks/useConfig';
import { copyText, useDebounce } from '@/hooks/useUtils';
import { loginPath } from '@/routes/guards';
import { useAuth } from '@/store/auth';
import { useGeoParams } from '@/store/geo';
import { useStartChat } from '@/components/common/ChatPanel';
import { MapView, mapIcons } from '@/components/map/MapView';
import { Badge, Button, EmptyState, ErrorState, Img, LinkButton, SearchInput, Skeleton, Tabs } from '@/components/ui';
import { CouponCard, HScroll, ItemCard, ItemCardSkeleton, ItemRow, WishlistButton, formatClock } from '@/components/shop';
import { BackButton, Breadcrumbs, useBrowseModule } from '../shared';
import { ReviewList } from './reviews';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type Tab = 'items' | 'reviews' | 'about';

function StoreHeader({ store }: { store: StoreDetail }) {
  const module = useModuleById(store.moduleId);
  const settings = useSettings();
  const token = useAuth((s) => s.token);
  const navigate = useNavigate();
  const startChat = useStartChat('/account/chat');
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: store.name, text: store.tagline || store.name, url });
      } catch {
        /* dismissed */
      }
    } else {
      await copyText(url);
      toast.success('Store link copied');
    }
  };
  return (
    <>
      <div className="relative h-44 overflow-hidden bg-slate-200 sm:h-56 lg:mx-auto lg:mt-6 lg:h-72 lg:max-w-[calc(80rem-4rem)] lg:rounded-3xl">
        <Img src={store.cover} alt="" className="h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-slate-900/10" />
        <div className="absolute left-4 top-4 lg:hidden">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 shadow-soft">
            <BackButton fallback={module ? `/m/${module.slug}` : '/'} />
          </span>
        </div>
      </div>
      <div className="page-container relative -mt-14 sm:-mt-16">
        <div className="rounded-3xl border border-line bg-white p-4 shadow-lift sm:p-6">
          <div className="flex gap-4">
            <Img src={store.logo} alt={store.name} className="-mt-12 h-20 w-20 shrink-0 rounded-2xl border-4 border-white bg-white shadow-soft sm:-mt-14 sm:h-24 sm:w-24" />
            <div className="min-w-0 flex-1">
              <Breadcrumbs
                className="mb-1 hidden lg:flex"
                items={[{ label: 'Home', to: '/' }, ...(module ? [{ label: module.name, to: `/m/${module.slug}` }] : []), { label: store.name }]}
              />
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{store.name}</h1>
                {store.open ? <Badge tone="green" dot>Open now</Badge> : <Badge tone="red" dot>Closed</Badge>}
                {store.featured && <Badge tone="violet">Featured</Badge>}
              </div>
              <p className="mt-0.5 text-sm text-muted">{store.cuisine || store.tagline}</p>
              <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
                <MapPin className="mt-px h-3.5 w-3.5 shrink-0" />
                <span className="line-clamp-1">{store.address}</span>
              </p>
            </div>
            <div className="hidden shrink-0 items-start gap-2 sm:flex">
              <WishlistButton storeId={store.id} className="h-10 w-10 border border-line" />
              <Button variant="outline" size="icon" onClick={share} aria-label="Share store">
                <Share2 className="h-4 w-4" />
              </Button>
              <Button variant="outline" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => (token ? startChat({ storeId: store.id }) : navigate(loginPath(`/store/${store.slug}`)))}>
                Chat
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { icon: <Star className="h-4 w-4 fill-amber-400 text-amber-400" />, value: store.rating ? store.rating.toFixed(1) : 'New', label: `${store.ratingCount} ratings` },
              { icon: <Clock className="h-4 w-4 text-brand-600" />, value: minutesRange(store.minDeliveryTime, store.maxDeliveryTime), label: 'Delivery time' },
              { icon: <Navigation className="h-4 w-4 text-sky-600" />, value: store.distanceKm !== undefined ? km(store.distanceKm) : '—', label: 'Distance' },
              { icon: <Wallet className="h-4 w-4 text-violet-600" />, value: store.minimumOrder ? money(store.minimumOrder) : 'None', label: 'Minimum order' },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-canvas px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  {s.icon}
                  {s.value}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">{s.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {store.delivery && (
              <Badge tone="blue">
                <Bike className="h-3 w-3" /> Delivery
              </Badge>
            )}
            {store.takeaway && (
              <Badge tone="sky">
                <ShoppingBag className="h-3 w-3" /> Takeaway
              </Badge>
            )}
            {store.freeDelivery && <Badge tone="green">Free delivery</Badge>}
            {store.scheduleOrder && settings.scheduleOrderEnabled && (
              <Badge tone="gray">
                <CalendarClock className="h-3 w-3" /> Schedule orders
              </Badge>
            )}
            {module?.type === 'food' && store.veg && !store.nonVeg && <Badge tone="green">Pure veg</Badge>}
            <span className="text-muted">
              Hours {formatClock(store.opensAt)} – {formatClock(store.closesAt)}
            </span>
            <span className="ml-auto flex gap-2 sm:hidden">
              <WishlistButton storeId={store.id} className="border border-line" />
              <button onClick={share} className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-slate-600" aria-label="Share">
                <Share2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => (token ? startChat({ storeId: store.id }) : navigate(loginPath(`/store/${store.slug}`)))}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-slate-600"
                aria-label="Chat with store"
              >
                <MessageCircle className="h-4 w-4" />
              </button>
            </span>
          </div>

          {!store.open && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <span className="font-semibold">{store.isOpen ? `Closed now — opens at ${formatClock(store.opensAt)}.` : 'Temporarily closed.'}</span>{' '}
                {store.scheduleOrder && settings.scheduleOrderEnabled ? 'You can still add items and schedule your order for later.' : 'You can browse, but ordering is paused.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function StoreItems({ store }: { store: StoreDetail }) {
  const module = useModuleById(store.moduleId);
  const [search, setSearch] = useState('');
  const term = useDebounce(search.trim(), 300);
  const [active, setActive] = useState<number | null>(null);
  const items = useQuery({
    queryKey: ['store-items', store.id, term],
    queryFn: () => api.get<Paged<Item>>('/items', { storeId: store.id, q: term || undefined, limit: 100, sort: 'popular' }),
  });
  const rowLayout = module?.type === 'food';

  const sections = useMemo(() => {
    const rows = items.data?.data ?? [];
    const out: Array<{ id: number; name: string; items: Item[] }> = [];
    const recommended = rows.filter((i) => i.isRecommended);
    if (!term && recommended.length >= 2) out.push({ id: -1, name: rowLayout ? 'Bestsellers' : 'Recommended', items: recommended });
    for (const c of store.categories) {
      const list = rows.filter((i) => i.categoryId === c.id);
      if (list.length) out.push({ id: c.id, name: c.name, items: list });
    }
    const known = new Set(store.categories.map((c) => c.id));
    const other = rows.filter((i) => !i.categoryId || !known.has(i.categoryId));
    if (other.length) out.push({ id: 0, name: 'More', items: other });
    return out;
  }, [items.data, store.categories, term, rowLayout]);

  // scroll-spy: highlight the category in view
  const observer = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    observer.current?.disconnect();
    observer.current = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(Number((visible.target as HTMLElement).dataset.cat));
      },
      { rootMargin: '-180px 0px -60% 0px' },
    );
    document.querySelectorAll('[data-cat]').forEach((el) => observer.current!.observe(el));
    return () => observer.current?.disconnect();
  }, [sections]);

  const jump = (id: number) => {
    setActive(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <div className="sticky top-[172px] max-h-[calc(100vh-190px)] overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-soft">
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Categories</p>
          {sections.map((s) => (
            <button
              key={s.id}
              onClick={() => jump(s.id)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition',
                active === s.id ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50',
              )}
            >
              <span className="truncate">{s.name}</span>
              <span className="text-xs text-muted">{s.items.length}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-16 z-20 -mx-4 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:backdrop-blur-none">
          <SearchInput value={search} onChange={setSearch} placeholder={`Search in ${store.name}`} />
          {sections.length > 1 && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
              {sections.map((s) => (
                <button
                  key={s.id}
                  onClick={() => jump(s.id)}
                  className={cn(
                    'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition',
                    active === s.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-700',
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {items.isLoading ? (
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <ItemCardSkeleton key={i} />
            ))}
          </div>
        ) : items.isError ? (
          <ErrorState error={items.error} onRetry={() => items.refetch()} />
        ) : !sections.length ? (
          <EmptyState icon={<ShoppingBag />} title={term ? `No results for “${term}”` : 'No items yet'} description={term ? 'Try a different word.' : 'This store is still setting up its catalogue.'} />
        ) : (
          <div className="mt-2 space-y-8">
            {sections.map((s) => (
              <section key={s.id} id={`cat-${s.id}`} data-cat={s.id} className="scroll-mt-[140px] lg:scroll-mt-[176px]">
                <h2 className="mb-3 text-lg font-bold text-ink">
                  {s.name} <span className="text-sm font-medium text-muted">({s.items.length})</span>
                </h2>
                {rowLayout ? (
                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                    {s.items.map((i) => (
                      <ItemRow key={i.id} item={i} />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                    {s.items.map((i) => (
                      <ItemCard key={i.id} item={i} showStore={false} />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StoreAbout({ store }: { store: StoreDetail }) {
  const module = useModuleById(store.moduleId);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-soft">
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <Info className="h-4 w-4 text-brand-600" /> About {store.name}
        </h2>
        <p className="text-sm leading-relaxed text-slate-700">{store.description || store.tagline || `${store.name} delivers through our platform.`}</p>
        <dl className="divide-y divide-line text-sm">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">Opening hours</dt>
            <dd className="font-semibold">
              {formatClock(store.opensAt)} – {formatClock(store.closesAt)}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">Order options</dt>
            <dd className="text-right font-semibold">{[store.delivery && 'Delivery', store.takeaway && 'Takeaway', store.scheduleOrder && 'Scheduled'].filter(Boolean).join(' · ')}</dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">Minimum order</dt>
            <dd className="font-semibold">{store.minimumOrder ? money(store.minimumOrder) : 'No minimum'}</dd>
          </div>
          {store.zone && (
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">Delivers in</dt>
              <dd className="font-semibold">{store.zone.name}</dd>
            </div>
          )}
          {store.phone && (
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">Phone</dt>
              <dd>
                <a href={`tel:${store.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                  <Phone className="h-3.5 w-3.5" /> {store.phone}
                </a>
              </dd>
            </div>
          )}
        </dl>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
        <MapView center={[store.lat, store.lng]} zoom={15} className="h-64 lg:h-full lg:min-h-[320px]" scrollWheelZoom={false}>
          <Marker position={[store.lat, store.lng]} icon={mapIcons.store(module?.icon || '🏪')} />
        </MapView>
        <p className="flex items-start gap-2 border-t border-line px-4 py-3 text-sm text-slate-700">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {store.address}
        </p>
      </div>
    </div>
  );
}

export default function StorePage() {
  const { slug } = useParams();
  const geo = useGeoParams();
  const q = useQuery({ queryKey: ['store', slug, geo], queryFn: () => api.get<StoreDetail>(`/stores/${slug}`, geo) });
  const store = q.data;
  useBrowseModule(store?.moduleId);
  const module = useModuleById(store?.moduleId);
  const [tab, setTab] = useState<Tab>('items');
  useEffect(() => setTab('items'), [slug]);

  useDocumentTitle(store?.name);

  if (q.isLoading) {
    return (
      <div>
        <Skeleton className="h-44 rounded-none sm:h-56 lg:mx-auto lg:mt-6 lg:h-72 lg:max-w-[calc(80rem-4rem)] lg:rounded-3xl" />
        <div className="page-container -mt-14 space-y-6">
          <Skeleton className="h-48 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <ItemCardSkeleton key={i} />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (q.isError || !store) {
    return (
      <div className="page-container py-16">
        <EmptyState icon={<StoreIcon />} title="Store not found" description="This store may be closed permanently or the link is wrong." action={<LinkButton to="/">Back to home</LinkButton>} />
      </div>
    );
  }

  const itemCount = store.categories.reduce((s, c) => s + c.itemCount, 0);
  return (
    <div className="pb-6">
      <StoreHeader store={store} />
      <div className="page-container mt-6 space-y-6">
        {store.coupons.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-ink">
              <BadgePercent className="h-5 w-5 text-rose-500" /> Available offers
            </h2>
            <HScroll>
              {store.coupons.map((c) => (
                <CouponCard key={c.id} coupon={c} className="w-[86%] shrink-0 sm:w-[340px]" />
              ))}
            </HScroll>
          </section>
        )}
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'items', label: module?.type === 'food' ? 'Menu' : 'Products', count: itemCount },
            { value: 'reviews', label: 'Reviews', count: store.ratingCount },
            { value: 'about', label: 'About' },
          ]}
        />
        {tab === 'items' && <StoreItems store={store} />}
        {tab === 'reviews' && <ReviewList path={`/stores/${store.id}/reviews`} rating={store.rating} count={store.ratingCount} />}
        {tab === 'about' && <StoreAbout store={store} />}
        <p className="text-center text-xs text-muted">Prices are set by {store.name} and may differ from in-store prices.</p>
      </div>
    </div>
  );
}
