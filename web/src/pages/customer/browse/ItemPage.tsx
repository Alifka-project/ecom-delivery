import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, Clock, FileText, PackageX, ShieldCheck, ShoppingBag, Store as StoreIcon, Tag, Truck, Zap } from 'lucide-react';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { minutesRange, money } from '@/lib/format';
import type { ItemDetail } from '@/lib/types';
import { useModuleById } from '@/hooks/useConfig';
import { qtyInCart, useCart } from '@/store/cart';
import { useUI } from '@/store/ui';
import { Button, Countdown, EmptyState, Img, LinkButton, QuantityStepper, RatingPill, Skeleton } from '@/components/ui';
import { addItemToCart, formatClock, ItemCarousel, ItemOptionsForm, maxQtyFor, SectionHeader, useItemOptions, VegBadge, WishlistButton } from '@/components/shop';
import { BackButton, Breadcrumbs, useBrowseModule } from '../shared';
import { ReviewList } from './reviews';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function StockLine({ stock }: { stock: number | null }) {
  if (stock === 0)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-600">
        <PackageX className="h-4 w-4" /> Out of stock
      </span>
    );
  if (stock !== null && stock <= 5)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-600">
        <AlertCircle className="h-4 w-4" /> Only {stock} left
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
      <CheckCircle2 className="h-4 w-4" /> In stock
    </span>
  );
}

function ItemView({ item }: { item: ItemDetail }) {
  const module = useModuleById(item.moduleId);
  const opts = useItemOptions(item);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const gallery = [...new Set([item.image, ...item.images].filter((x): x is string => !!x))];
  const [img, setImg] = useState(gallery[0] ?? null);
  const cart = useCart((s) => s.carts[item.moduleId]);
  const inCart = cart && cart.store.id === item.storeId ? qtyInCart(cart, item.id) : 0;
  const openCart = useUI((s) => s.openCart);
  const each = opts.unit.unitPrice - opts.unit.unitDiscount;
  const off = opts.unit.unitDiscount > 0 ? Math.round((opts.unit.unitDiscount / opts.unit.unitPrice) * 100) : 0;
  const soldOut = item.stock === 0;

  const add = async () => {
    if (opts.missing) {
      toast.error(`Please choose ${opts.missing.name.toLowerCase()}`);
      document.getElementById('item-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBusy(true);
    const ok = await addItemToCart(item, { quantity: qty, variation: opts.variation, addons: opts.addonList });
    setBusy(false);
    if (ok) setQty(1);
  };

  const buyBox = (
    <div className="flex items-center gap-3">
      <QuantityStepper value={qty} min={1} max={maxQtyFor(item)} onChange={setQty} />
      <Button size="lg" full disabled={soldOut} loading={busy} onClick={add} leftIcon={<ShoppingBag className="h-5 w-5" />} className="flex-1">
        {soldOut ? 'Out of stock' : `Add to cart · ${money(each * qty)}`}
      </Button>
    </div>
  );

  return (
    <div className="page-container space-y-10 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton fallback={item.store ? `/store/${item.store.slug}` : '/'} className="lg:hidden" />
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            ...(module ? [{ label: module.name, to: `/m/${module.slug}` }] : []),
            ...(item.store ? [{ label: item.store.name, to: `/store/${item.store.slug}` }] : []),
            { label: item.name },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12">
        {/* gallery */}
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-3xl border border-line bg-white">
            <Img src={img} alt={item.name} fit="contain" className="aspect-square w-full bg-white" />
            {off > 0 && <span className="absolute left-4 top-4 rounded-xl bg-rose-500 px-2.5 py-1 text-sm font-bold text-white shadow">{off}% OFF</span>}
            <WishlistButton itemId={item.id} className="absolute right-4 top-4 h-10 w-10" />
          </div>
          {gallery.length > 1 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {gallery.map((g) => (
                <button key={g} onClick={() => setImg(g)} className={cn('h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 bg-white transition', g === img ? 'border-brand-500' : 'border-line hover:border-slate-300')}>
                  <Img src={g} alt="" className="h-full w-full" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* details */}
        <div className="min-w-0 space-y-5">
          {item.store && (
            <Link to={`/store/${item.store.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-soft transition hover:border-slate-300">
              <Img src={item.store.logo} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-line" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{item.store.name}</span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <RatingPill value={item.store.rating} />
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {minutesRange(item.store.minDeliveryTime, item.store.maxDeliveryTime)}
                  </span>
                  {!item.store.open && <span className="font-semibold text-rose-600">Closed now</span>}
                </span>
              </span>
              <StoreIcon className="h-4 w-4 shrink-0 text-slate-300" />
            </Link>
          )}

          <div>
            {item.category && (
              <Link to={`/category/${item.category.id}`} className="text-xs font-bold uppercase tracking-wider text-brand-700 hover:underline">
                {item.category.name}
              </Link>
            )}
            <h1 className="mt-1 flex items-start gap-2 text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">
              {module?.type === 'food' && <VegBadge veg={item.veg} className="mt-2" />}
              {item.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              {item.ratingCount > 0 ? <RatingPill value={item.rating} count={item.ratingCount} /> : <span>No ratings yet</span>}
              {item.orderCount > 0 && <span>{item.orderCount}+ ordered</span>}
              {item.unit && <span>{item.unit}</span>}
              {item.brand && <span>Brand: {item.brand}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <span className="text-3xl font-extrabold text-ink">{money(each)}</span>
            {opts.unit.unitDiscount > 0 && <span className="pb-1 text-lg text-muted line-through">{money(opts.unit.unitPrice)}</span>}
            {opts.unit.unitDiscount > 0 && (
              <span className="mb-1.5 inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-600">
                <Tag className="h-3 w-3" /> You save {money(opts.unit.unitDiscount)}
              </span>
            )}
          </div>

          {item.campaign && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-rose-50 px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-bold text-orange-800">
                <Zap className="h-4 w-4 fill-orange-500 text-orange-500" /> {item.campaign.title} · {item.campaign.discount}% off
              </p>
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                Ends in <Countdown to={item.campaign.endAt} className="text-orange-700" />
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <StockLine stock={item.stock} />
            {item.availableFrom && item.availableTo && (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Clock className="h-4 w-4" /> Available {formatClock(item.availableFrom)} – {formatClock(item.availableTo)}
              </span>
            )}
            {item.maxOrderQty && <span className="text-sm text-muted">Max {item.maxOrderQty} per order</span>}
          </div>

          {item.requiresPrescription && (
            <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <FileText className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <span className="font-semibold">Prescription required.</span> Upload a clear photo of a valid prescription at checkout — the pharmacist will verify it before dispatch.
              </p>
            </div>
          )}

          {item.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-700">{item.description}</p>}

          {(item.variations.length > 0 || item.addons.length > 0) && (
            <div id="item-options" className="rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5">
              <ItemOptionsForm item={item} opts={opts} />
            </div>
          )}

          <div className="hidden lg:block">{buyBox}</div>
          {inCart > 0 && (
            <p className="text-sm text-muted">
              {inCart} already in your cart ·{' '}
              <button onClick={openCart} className="font-semibold text-brand-700 hover:underline">
                View cart
              </button>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-600">
            <p className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 shadow-soft">
              <Truck className="h-4 w-4 text-brand-600" /> {item.store?.freeDelivery ? 'Free delivery from this store' : 'Fast local delivery'}
            </p>
            <p className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 shadow-soft">
              <ShieldCheck className="h-4 w-4 text-brand-600" /> Secure payments & easy refunds
            </p>
          </div>
        </div>
      </div>

      <section>
        <SectionHeader title="Ratings & reviews" />
        <ReviewList path={`/items/${item.id}/reviews`} rating={item.rating} count={item.ratingCount} />
      </section>

      {item.related.length > 0 && (
        <section>
          <SectionHeader title={item.store ? `More from ${item.store.name}` : 'You may also like'} to={item.store ? `/store/${item.store.slug}` : undefined} />
          <ItemCarousel items={item.related} showStore={false} />
        </section>
      )}

      {/* phone buy bar */}
      <div className="h-20 lg:hidden" />
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 p-3 backdrop-blur lg:hidden">{buyBox}</div>
    </div>
  );
}

export default function ItemPage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ['item', id], queryFn: () => api.get<ItemDetail>(`/items/${id}`) });
  useBrowseModule(q.data?.moduleId);
  useDocumentTitle(q.data?.name);
  if (q.isLoading) {
    return (
      <div className="page-container grid grid-cols-1 gap-8 py-8 lg:grid-cols-2">
        <Skeleton className="aspect-square rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-16" />
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-32" />
          <Skeleton className="h-12" />
        </div>
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="page-container py-16">
        <EmptyState icon={<PackageX />} title="This item isn't available" description="It may be sold out or no longer offered." action={<LinkButton to="/">Keep shopping</LinkButton>} />
      </div>
    );
  }
  return <ItemView key={q.data.id} item={q.data} />;
}
