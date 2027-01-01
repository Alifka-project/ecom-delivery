import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { Bike, ChevronRight, Clock, Heart, MapPin, Plus, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import { km, minutesRange, money } from '@/lib/format';
import type { Item, Store } from '@/lib/types';
import { useModuleById } from '@/hooks/useConfig';
import { computeUnit, qtyInCart, useCart } from '@/store/cart';
import { Badge, Img, QuantityStepper, RatingPill } from '@/components/ui';
import { hasOptions, maxQtyFor, startAddToCart } from './cartActions';
import { useWishlist } from './useWishlist';

/** "09:00" → "9:00 AM" */
export const formatClock = (hhmm?: string | null) => (hhmm ? dayjs(`2000-01-01T${hhmm}`).format('h:mm A') : '');

/** Price after the best of item / flash-sale discount, and a short "20% OFF" label. */
export function itemPricing(item: Item) {
  const { unitPrice, unitDiscount } = computeUnit(item, {});
  const final = Math.round((unitPrice - unitDiscount) * 100) / 100;
  let off: string | null = null;
  if (unitDiscount > 0) {
    off = !item.campaign && item.discountType === 'amount' ? `${money(item.discount)} OFF` : `${Math.round((unitDiscount / unitPrice) * 100)}% OFF`;
  }
  return { price: unitPrice, final, discount: unitDiscount, off };
}

/** Green (veg) / red (non-veg) food marker. */
export function VegBadge({ veg, className }: { veg: boolean; className?: string }) {
  return (
    <span
      title={veg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn('inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] bg-white', veg ? 'border-emerald-600' : 'border-rose-600', className)}
    >
      <span className={cn('h-2 w-2 rounded-full', veg ? 'bg-emerald-600' : 'bg-rose-600')} />
    </span>
  );
}

export function WishlistButton({ itemId, storeId, className }: { itemId?: number; storeId?: number; className?: string }) {
  const w = useWishlist();
  const saved = itemId ? w.hasItem(itemId) : storeId ? w.hasStore(storeId) : false;
  return (
    <button
      type="button"
      aria-label={saved ? 'Remove from favourites' : 'Save to favourites'}
      aria-pressed={saved}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void w.toggle(itemId ? { itemId } : { storeId });
      }}
      className={cn('flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-soft backdrop-blur transition hover:scale-110 active:scale-95', className)}
    >
      <Heart className={cn('h-4 w-4 transition', saved ? 'fill-rose-500 text-rose-500' : 'text-slate-500')} />
    </button>
  );
}

/** Add button that turns into a quantity stepper once the (option-less) item is in the cart. */
export function AddToCartControl({ item, compact, className }: { item: Item; compact?: boolean; className?: string }) {
  const cart = useCart((s) => s.carts[item.moduleId]);
  const setQty = useCart((s) => s.setQty);
  const inCart = cart && cart.store.id === item.storeId ? qtyInCart(cart, item.id) : 0;
  const options = hasOptions(item);
  if (item.stock === 0) return <span className={cn('rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-500', className)}>Sold out</span>;
  if (inCart > 0 && !options) {
    return (
      <QuantityStepper
        size="sm"
        value={inCart}
        max={maxQtyFor(item)}
        onChange={(v) => setQty(item.moduleId, String(item.id), v)}
        className={cn('shadow-soft', className)}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        startAddToCart(item);
      }}
      aria-label={`Add ${item.name} to cart`}
      className={cn(
        'relative inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-700/25 transition hover:bg-brand-700 active:scale-95',
        compact ? 'w-8' : 'px-3',
        className,
      )}
    >
      <Plus className="h-4 w-4" strokeWidth={2.6} />
      {!compact && <span className="text-xs font-bold">Add</span>}
      {inCart > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-white ring-2 ring-white">{inCart}</span>
      )}
    </button>
  );
}

/** Product tile for grids and carousels. */
export function ItemCard({ item, showStore = true, className }: { item: Item; showStore?: boolean; className?: string }) {
  const module = useModuleById(item.moduleId);
  const p = itemPricing(item);
  return (
    <div className={cn('group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition hover:shadow-lift', className)}>
      <Link to={`/item/${item.id}`} className="relative block aspect-square overflow-hidden bg-slate-50">
        <Img src={item.image} alt={item.name} className="h-full w-full transition duration-500 group-hover:scale-105" />
        {p.off && <span className="absolute left-2 top-2 rounded-lg bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold text-white shadow-sm">{p.off}</span>}
        {item.stock === 0 && <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-1 text-center text-[11px] font-bold uppercase tracking-wide text-white">Out of stock</span>}
      </Link>
      <WishlistButton itemId={item.id} className="absolute right-2 top-2" />
      <div className="flex flex-1 flex-col p-3">
        {showStore && item.store && (
          <Link to={`/store/${item.store.slug}`} className="mb-0.5 truncate text-[11px] font-semibold text-muted hover:text-brand-700">
            {item.store.name}
          </Link>
        )}
        <Link to={`/item/${item.id}`} className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink hover:text-brand-700">
          {module?.type === 'food' && <VegBadge veg={item.veg} className="-mt-0.5 mr-1 align-middle" />}
          {item.name}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted">
          {item.unit && <span className="truncate">{item.unit}</span>}
          {item.ratingCount > 0 && <RatingPill value={item.rating} count={item.ratingCount} />}
          {item.requiresPrescription && <span className="font-semibold text-sky-700">Rx required</span>}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-bold text-ink">{money(p.final)}</p>
            {p.discount > 0 && <p className="truncate text-[11px] text-muted line-through">{money(p.price)}</p>}
          </div>
          <AddToCartControl item={item} compact />
        </div>
      </div>
    </div>
  );
}

/** Menu-style row (store pages): details on the left, image + add button on the right. */
export function ItemRow({ item, className }: { item: Item; className?: string }) {
  const module = useModuleById(item.moduleId);
  const p = itemPricing(item);
  return (
    <div className={cn('flex gap-3 rounded-2xl border border-line bg-white p-3 shadow-soft transition hover:border-slate-300 sm:gap-4 sm:p-4', className)}>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          {module?.type === 'food' && <VegBadge veg={item.veg} className="mt-0.5" />}
          <Link to={`/item/${item.id}`} className="line-clamp-2 text-sm font-semibold leading-snug text-ink hover:text-brand-700 sm:text-[15px]">
            {item.name}
          </Link>
        </div>
        {item.isRecommended && (
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
            <Sparkles className="h-3 w-3" /> Bestseller
          </span>
        )}
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold text-ink">{money(p.final)}</span>
          {p.discount > 0 && <span className="text-xs text-muted line-through">{money(p.price)}</span>}
          {p.off && <span className="text-xs font-bold text-rose-600">{p.off}</span>}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
          {item.unit && <span>{item.unit}</span>}
          {item.ratingCount > 0 && <RatingPill value={item.rating} count={item.ratingCount} />}
          {item.requiresPrescription && <span className="font-semibold text-sky-700">Rx required</span>}
        </div>
        {item.description && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{item.description}</p>}
      </div>
      <div className="relative w-24 shrink-0 pb-3 sm:w-28">
        <Link to={`/item/${item.id}`} className="relative block aspect-square overflow-hidden rounded-xl bg-slate-50">
          <Img src={item.image} alt={item.name} className="h-full w-full" />
          {item.stock === 0 && <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-[11px] font-bold uppercase text-slate-600">Sold out</span>}
        </Link>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          <AddToCartControl item={item} />
        </div>
        {hasOptions(item) && item.stock !== 0 && <p className="absolute -bottom-3.5 inset-x-0 text-center text-[10px] text-muted">Customisable</p>}
      </div>
    </div>
  );
}

/** Store tile with cover, logo, rating, delivery time and distance. */
export function StoreCard({ store, className }: { store: Store; className?: string }) {
  return (
    <Link
      to={`/store/${store.slug}`}
      className={cn('group relative block min-w-0 overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift', className)}
    >
      <div className="relative aspect-[16/8] overflow-hidden bg-slate-100">
        <Img src={store.cover} alt="" className="h-full w-full transition duration-500 group-hover:scale-105" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {store.featured && <Badge tone="violet">Featured</Badge>}
          {store.freeDelivery && (
            <Badge tone="green">
              <Bike className="h-3 w-3" /> Free delivery
            </Badge>
          )}
        </div>
        {!store.open && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-ink">Closed{store.isOpen ? ` · opens ${formatClock(store.opensAt)}` : ' for now'}</span>
          </div>
        )}
      </div>
      <WishlistButton storeId={store.id} className="absolute right-3 top-3" />
      <div className="flex gap-3 px-3.5 pb-3.5">
        <Img src={store.logo} alt={store.name} className="relative z-10 -mt-7 h-14 w-14 shrink-0 rounded-2xl border-4 border-white bg-white shadow-soft" />
        <div className="min-w-0 flex-1 pt-2">
          <h3 className="truncate text-[15px] font-bold text-ink group-hover:text-brand-700">{store.name}</h3>
          <p className="truncate text-xs text-muted">{store.cuisine || store.tagline || store.address}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-3.5 py-2.5 text-xs font-medium text-slate-600">
        <RatingPill value={store.rating} count={store.ratingCount} />
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          {minutesRange(store.minDeliveryTime, store.maxDeliveryTime)}
        </span>
        {store.distanceKm !== undefined && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            {km(store.distanceKm)}
          </span>
        )}
        {store.minimumOrder > 0 && <span className="ml-auto text-muted">Min {money(store.minimumOrder)}</span>}
      </div>
    </Link>
  );
}

/** Compact store row (search results, dropdowns, lists). */
export function StoreRow({ store, className, right }: { store: Store; className?: string; right?: ReactNode }) {
  return (
    <Link to={`/store/${store.slug}`} className={cn('group flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-soft transition hover:border-slate-300', className)}>
      <Img src={store.logo} alt={store.name} className="h-14 w-14 shrink-0 rounded-xl border border-line" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-bold text-ink group-hover:text-brand-700">{store.name}</h3>
          {!store.open && <Badge tone="gray">Closed</Badge>}
        </div>
        <p className="truncate text-xs text-muted">{store.cuisine || store.tagline || store.module?.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-600">
          <RatingPill value={store.rating} count={store.ratingCount} />
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {minutesRange(store.minDeliveryTime, store.maxDeliveryTime)}
          </span>
          {store.distanceKm !== undefined && <span>{km(store.distanceKm)}</span>}
        </div>
      </div>
      {right ?? <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500" />}
    </Link>
  );
}
