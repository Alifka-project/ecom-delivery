import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Copy, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { dateOnly, money } from '@/lib/format';
import type { Banner, Category, Coupon, Item, Store } from '@/lib/types';
import { copyText } from '@/hooks/useUtils';
import { Img, Skeleton } from '@/components/ui';
import { ItemCard, StoreCard } from './Cards';

export function SectionHeader({ title, subtitle, to, linkLabel = 'See all', icon, className }: { title: ReactNode; subtitle?: ReactNode; to?: string; linkLabel?: string; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink sm:text-xl">
          {icon}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
          {linkLabel} <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

/** Horizontal scroller with snap points; arrow buttons appear on hover (desktop). */
export function HScroll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const by = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <div className="group/scroll relative">
      <div ref={ref} onScroll={update} className={cn('no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0 sm:gap-4 [&>*]:snap-start', className)}>
        {children}
      </div>
      {!edges.start && (
        <button
          onClick={() => by(-1)}
          aria-label="Scroll left"
          className="absolute -left-4 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-slate-700 opacity-0 shadow-lift transition group-hover/scroll:opacity-100 lg:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {!edges.end && (
        <button
          onClick={() => by(1)}
          aria-label="Scroll right"
          className="absolute -right-4 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-slate-700 opacity-0 shadow-lift transition group-hover/scroll:opacity-100 lg:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

/** Where a banner leads: internal route (`to`) or external link (`href`). */
export function bannerTarget(b: Banner): { to?: string; href?: string } {
  if (b.type === 'store' && b.targetId) return { to: `/store/${b.targetId}` };
  if (b.type === 'item' && b.targetId) return { to: `/item/${b.targetId}` };
  if (b.type === 'category' && b.targetId) return { to: `/category/${b.targetId}` };
  if (b.type === 'url' && b.url) return b.url.startsWith('/') ? { to: b.url } : { href: b.url };
  return {};
}

function BannerSlide({ banner, className }: { banner: Banner; className?: string }) {
  const t = bannerTarget(banner);
  const img = <Img src={banner.image} alt={banner.title} className="aspect-[5/2] h-full w-full rounded-2xl" />;
  const cls = cn('block shrink-0 overflow-hidden rounded-2xl shadow-soft transition hover:shadow-lift', className);
  if (t.to)
    return (
      <Link to={t.to} className={cls} aria-label={banner.title}>
        {img}
      </Link>
    );
  if (t.href)
    return (
      <a href={t.href} target="_blank" rel="noreferrer" className={cls} aria-label={banner.title}>
        {img}
      </a>
    );
  return <div className={cls}>{img}</div>;
}

/** Auto-advancing promo banners (1 per view on phones, 2 on tablets, 3 on desktop when there are enough). */
export function BannerCarousel({ banners, className, perView = 'auto' }: { banners: Banner[]; className?: string; perView?: 'auto' | 1 }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (banners.length < 2 || paused) return;
    const t = setInterval(() => {
      const el = ref.current;
      if (!el) return;
      const slide = el.firstElementChild as HTMLElement | null;
      const step = slide ? slide.offsetWidth + 16 : el.clientWidth;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(t);
  }, [banners.length, paused]);
  if (!banners.length) return null;
  const width = perView === 1 || banners.length === 1 ? 'w-full' : banners.length === 2 ? 'w-[88%] sm:w-[calc(50%-8px)]' : 'w-[88%] sm:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)]';
  const onScroll = () => {
    const el = ref.current;
    const slide = el?.firstElementChild as HTMLElement | null;
    if (!el || !slide) return;
    setActive(Math.round(el.scrollLeft / (slide.offsetWidth + 16)));
  };
  const dots = banners.length > 1;
  return (
    <div className={className} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)}>
      <div ref={ref} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto [&>*]:snap-start">
        {banners.map((b) => (
          <BannerSlide key={b.id} banner={b} className={width} />
        ))}
      </div>
      {dots && (
        <div className="mt-3 flex justify-center gap-1.5">
          {banners.map((b, i) => (
            <span key={b.id} className={cn('h-1.5 rounded-full transition-all', i === active ? 'w-5 bg-brand-600' : 'w-1.5 bg-slate-300')} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Round category tiles. */
export function CategoryRail({ categories, className }: { categories: Category[]; className?: string }) {
  if (!categories.length) return null;
  return (
    <HScroll className={className}>
      {categories.map((c) => (
        <Link key={c.id} to={`/category/${c.id}`} className="group flex w-[76px] shrink-0 flex-col items-center gap-2 text-center sm:w-[92px]">
          <span className="flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-soft transition group-hover:-translate-y-0.5 group-hover:border-brand-200 group-hover:shadow-lift sm:h-20 sm:w-20">
            <Img src={c.image} alt="" className="h-full w-full rounded-xl" />
          </span>
          <span className="line-clamp-2 text-xs font-semibold leading-tight text-slate-700 group-hover:text-brand-700">{c.name}</span>
        </Link>
      ))}
    </HScroll>
  );
}

export function couponValue(c: Coupon) {
  if (c.type === 'free_delivery') return 'Free delivery';
  if (c.type === 'percent') return `${c.discount}% off`;
  return `${money(c.discount)} off`;
}

/** Ticket-style coupon with copy-to-clipboard. */
export function CouponCard({ coupon, onApply, className }: { coupon: Coupon; onApply?: (code: string) => void; className?: string }) {
  const conditions = [
    coupon.minPurchase > 0 && `Min. order ${money(coupon.minPurchase)}`,
    coupon.maxDiscount && coupon.type === 'percent' && `Up to ${money(coupon.maxDiscount)}`,
    coupon.firstOrderOnly && 'First order only',
  ].filter(Boolean);
  return (
    <div className={cn('relative flex min-w-0 overflow-hidden rounded-2xl border border-line bg-white shadow-soft', className)}>
      <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1 bg-gradient-to-br from-brand-500 to-brand-700 px-2 text-center text-white">
        <Ticket className="h-5 w-5 opacity-80" />
        <span className="text-sm font-extrabold leading-tight">{couponValue(coupon)}</span>
      </div>
      <span className="absolute left-24 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-canvas" />
      <span className="absolute bottom-0 left-24 h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border border-line bg-canvas" />
      <div className="min-w-0 flex-1 border-l border-dashed border-slate-300 p-3.5">
        <p className="truncate text-sm font-bold text-ink">{coupon.title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted">{coupon.description || conditions.join(' · ') || 'Apply at checkout'}</p>
        {coupon.store && <p className="mt-0.5 truncate text-xs font-medium text-slate-600">Only at {coupon.store.name}</p>}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={async () => {
              if (onApply) return onApply(coupon.code);
              await copyText(coupon.code);
              toast.success(`Code ${coupon.code} copied — paste it at checkout`);
            }}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-dashed border-brand-400 bg-brand-50 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-brand-800 transition hover:bg-brand-100"
          >
            <span className="truncate">{coupon.code}</span>
            {onApply ? <span className="font-sans tracking-normal">Apply</span> : <Copy className="h-3 w-3 shrink-0" />}
          </button>
          <span className="shrink-0 text-[11px] text-muted">Till {dateOnly(coupon.expireAt)}</span>
        </div>
      </div>
    </div>
  );
}

export function ItemCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <Skeleton className="aspect-square rounded-none" />
      <div className="space-y-2 p-3">
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-5 w-1/3" />
      </div>
    </div>
  );
}

export function StoreCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <Skeleton className="aspect-[16/8] rounded-none" />
      <div className="space-y-2 p-3.5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  );
}

export const ITEM_GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5';
export const STORE_GRID = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export function ItemGrid({ items, loading, skeletons = 10, className, showStore }: { items?: Item[]; loading?: boolean; skeletons?: number; className?: string; showStore?: boolean }) {
  return (
    <div className={cn(ITEM_GRID, className)}>
      {loading ? Array.from({ length: skeletons }, (_, i) => <ItemCardSkeleton key={i} />) : items?.map((i) => <ItemCard key={i.id} item={i} showStore={showStore} />)}
    </div>
  );
}

export function StoreGrid({ stores, loading, skeletons = 8, className }: { stores?: Store[]; loading?: boolean; skeletons?: number; className?: string }) {
  return (
    <div className={cn(STORE_GRID, className)}>
      {loading ? Array.from({ length: skeletons }, (_, i) => <StoreCardSkeleton key={i} />) : stores?.map((s) => <StoreCard key={s.id} store={s} />)}
    </div>
  );
}

/** Horizontal row of item cards. */
export function ItemCarousel({ items, showStore = true }: { items: Item[]; showStore?: boolean }) {
  return (
    <HScroll>
      {items.map((i) => (
        <ItemCard key={i.id} item={i} showStore={showStore} className="w-[46%] shrink-0 sm:w-[200px]" />
      ))}
    </HScroll>
  );
}

/** Horizontal row of store cards. */
export function StoreCarousel({ stores }: { stores: Store[] }) {
  return (
    <HScroll>
      {stores.map((s) => (
        <StoreCard key={s.id} store={s} className="w-[82%] shrink-0 sm:w-[320px]" />
      ))}
    </HScroll>
  );
}
