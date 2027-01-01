import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Banknote,
  Bike,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  Info,
  Lock,
  MapPin,
  Pencil,
  Plus,
  ShoppingBag,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { Address, OrderType, PaymentMethod, PlaceOrderResponse, Quote, StoreDetail } from '@/lib/types';
import { useAppConfig, useModuleById } from '@/hooks/useConfig';
import { reloadSession } from '@/hooks/useSession';
import { useAuth } from '@/store/auth';
import { cartCount, toOrderLines, useCart } from '@/store/cart';
import { useGeo } from '@/store/geo';
import { Button, Card, EmptyState, ErrorState, ImageUpload, Img, Input, LinkButton, RadioCards, SegmentedControl, Select, Skeleton, Spinner, Textarea } from '@/components/ui';
import { AddressFormModal, CartLineRow, couponValue, formatClock, shortAddress, useAddresses } from '@/components/shop';
import { BackButton } from '../shared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function Section({ title, icon, action, children, className }: { title: string; icon?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink">
          {icon && <span className="text-brand-600 [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** 30-minute slots inside the store's opening hours, at least 45 minutes from now. */
function timeSlots(day: dayjs.Dayjs, opensAt: string, closesAt: string) {
  const [oh, om] = opensAt.split(':').map(Number);
  const [ch, cm] = closesAt.split(':').map(Number);
  const start = day.hour(oh).minute(om).second(0).millisecond(0);
  let end = day.hour(ch).minute(cm).second(0).millisecond(0);
  if (!end.isAfter(start)) end = end.add(1, 'day');
  const earliest = dayjs().add(45, 'minute');
  const out: dayjs.Dayjs[] = [];
  for (let t = start; t.isBefore(end); t = t.add(30, 'minute')) if (t.isAfter(earliest)) out.push(t);
  return out;
}

function SummaryRow({ label, value, muted, strong, className }: { label: React.ReactNode; value: React.ReactNode; muted?: boolean; strong?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4', strong ? 'text-base font-extrabold text-ink' : 'text-sm', className)}>
      <span className={muted ? 'text-muted' : strong ? '' : 'text-slate-600'}>{label}</span>
      <span className={cn('text-right', !strong && 'font-semibold text-ink')}>{value}</span>
    </div>
  );
}

export default function CheckoutPage() {
  const { moduleId: mid } = useParams();
  const moduleId = Number(mid);
  const navigate = useNavigate();
  useDocumentTitle('Checkout');
  const { settings, gateway } = useAppConfig();
  const module = useModuleById(moduleId);
  const user = useAuth((s) => s.user);
  const cart = useCart((s) => s.carts[moduleId]);
  const clearCart = useCart((s) => s.clear);
  const geoLocation = useGeo((s) => s.location);
  const addresses = useAddresses();

  const storeQ = useQuery({
    queryKey: ['store', String(cart?.store.id ?? ''), 'checkout'],
    queryFn: () => api.get<StoreDetail>(`/stores/${cart!.store.id}`),
    enabled: !!cart,
  });
  const store = storeQ.data;

  const [orderType, setOrderType] = useState<'delivery' | 'takeaway'>('delivery');
  const [addressId, setAddressId] = useState<number | null>(null);
  const [addressModal, setAddressModal] = useState<{ open: boolean; address?: Address | null }>({ open: false });
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const [tip, setTip] = useState(0);
  const [customTip, setCustomTip] = useState('');
  const [payment, setPayment] = useState<PaymentMethod | null>(null);
  const [note, setNote] = useState('');
  const [prescription, setPrescription] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  // sensible defaults once the store / addresses load
  useEffect(() => {
    if (store && !store.delivery && store.takeaway) setOrderType('takeaway');
  }, [store]);
  useEffect(() => {
    const list = addresses.data;
    if (!list?.length || (addressId && list.some((a) => a.id === addressId))) return;
    const pick = list.find((a) => a.id === geoLocation?.addressId) ?? list.find((a) => a.isDefault) ?? list[0];
    setAddressId(pick.id);
  }, [addresses.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const canSchedule = !!store?.scheduleOrder && settings.scheduleOrderEnabled;
  useEffect(() => {
    if (store && !store.open && canSchedule) setWhen('later');
  }, [store, canSchedule]);
  const days = useMemo(() => [0, 1, 2].map((d) => dayjs().startOf('day').add(d, 'day')), []);
  const slots = useMemo(() => (store ? timeSlots(days[day], store.opensAt, store.closesAt) : []), [store, day, days]);
  useEffect(() => {
    if (when === 'later' && !slots.some((s) => s.toISOString() === slot)) setSlot(slots[0]?.toISOString() ?? '');
  }, [slots, when]); // eslint-disable-line react-hooks/exhaustive-deps
  const scheduledAt = when === 'later' && slot ? slot : null;

  const body = cart
    ? {
        storeId: cart.store.id,
        items: toOrderLines(cart),
        orderType,
        addressId: orderType === 'delivery' ? addressId : null,
        couponCode: coupon,
        tip: orderType === 'delivery' && settings.tipsEnabled ? tip : 0,
        scheduledAt,
      }
    : null;
  const quoteQ = useQuery({
    queryKey: ['checkout', 'preview', body],
    queryFn: () => api.post<Quote>('/orders/preview', body),
    enabled: !!body,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const quote = quoteQ.data;

  // keep the chosen payment method valid
  useEffect(() => {
    if (!quote) return;
    const pm = quote.paymentMethods;
    const walletOk = pm.wallet && (user?.walletBalance ?? 0) >= quote.total;
    const valid = (m: PaymentMethod | null) => !!m && pm[m] && (m !== 'wallet' || walletOk);
    if (!valid(payment)) setPayment(pm.cod ? 'cod' : pm.digital ? 'digital' : walletOk ? 'wallet' : null);
  }, [quote, user?.walletBalance]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cart || !cart.lines.length) {
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={<ShoppingBag />}
          title="Your cart is empty"
          description="Add a few things from a store and come back to check out."
          action={<LinkButton to={module ? `/m/${module.slug}` : '/'}>Browse stores</LinkButton>}
        />
      </div>
    );
  }

  const selectedAddress = addresses.data?.find((a) => a.id === addressId);
  const walletBalance = user?.walletBalance ?? 0;
  const needsPrescription = !!quote?.requiresPrescription;
  const blockers = [
    ...(quote?.errors ?? []),
    ...(coupon && quote?.couponError ? [quote.couponError] : []),
    ...(needsPrescription && !prescription ? ['Upload your prescription to continue'] : []),
    ...(when === 'later' && !slot ? ['Choose a delivery time'] : []),
    ...(!payment ? ['Choose a payment method'] : []),
  ];
  const canPlace = !!quote && !quoteQ.isFetching && blockers.length === 0 && !placing;

  const applyCoupon = (code: string) => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setCoupon(c);
    setCouponInput(c);
  };

  const place = async () => {
    if (!body || !payment || !quote) return;
    setPlacing(true);
    try {
      const res = await api.post<PlaceOrderResponse>('/orders', { ...body, paymentMethod: payment, note: note.trim() || null, prescription });
      clearCart(moduleId);
      if (payment === 'wallet') void reloadSession();
      if (res.payment?.redirectUrl) {
        window.location.href = res.payment.redirectUrl;
        return;
      }
      if (res.payment?.redirectPath) {
        navigate(res.payment.redirectPath, { replace: true });
        return;
      }
      toast.success(`Order #${res.order.code} placed!`);
      navigate(`/orders/${res.order.id}?placed=1`, { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      void quoteQ.refetch();
    } finally {
      setPlacing(false);
    }
  };

  const tipOptions = [0, 2, 3, 5];
  const pmOptions = quote
    ? ([
        quote.paymentMethods.cod && {
          value: 'cod' as const,
          label: orderType === 'takeaway' ? 'Pay at pickup' : 'Cash on delivery',
          description: orderType === 'takeaway' ? 'Pay the store when you collect your order' : 'Pay the rider in cash when your order arrives',
          icon: <Banknote className="h-5 w-5" />,
        },
        quote.paymentMethods.digital && {
          value: 'digital' as const,
          label: 'Card / online payment',
          description: gateway === 'sandbox' ? 'Secure checkout · test mode (no real charge)' : 'Visa, Mastercard, Apple Pay & more via Stripe',
          icon: <CreditCard className="h-5 w-5" />,
        },
        quote.paymentMethods.wallet && {
          value: 'wallet' as const,
          label: 'Wallet',
          description: walletBalance >= quote.total ? `Balance ${money(walletBalance)}` : `Balance ${money(walletBalance)} — not enough for this order`,
          icon: <Wallet className="h-5 w-5" />,
          disabled: walletBalance < quote.total,
        },
      ].filter(Boolean) as Array<{ value: PaymentMethod; label: string; description: string; icon: React.ReactNode; disabled?: boolean }>)
    : [];

  const summary = (
    <div className="space-y-3">
      {quoteQ.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-4" />
          <Skeleton className="h-4" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : quoteQ.isError ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{errorMessage(quoteQ.error)}</p>
      ) : quote ? (
        <>
          <SummaryRow label={`Items (${cartCount(cart)})`} value={money(quote.subtotal)} />
          {quote.itemDiscount > 0 && <SummaryRow label="Item discounts" value={<span className="text-brand-700">−{money(quote.itemDiscount)}</span>} />}
          {quote.couponDiscount > 0 && (
            <SummaryRow
              label={
                <span>
                  Coupon <span className="font-mono text-xs font-bold">{quote.couponCode}</span>
                </span>
              }
              value={<span className="text-brand-700">−{money(quote.couponDiscount)}</span>}
            />
          )}
          {orderType === 'delivery' && (
            <SummaryRow
              label={`Delivery fee${quote.distanceKm ? ` · ${quote.distanceKm.toFixed(1)} km` : ''}`}
              value={
                quote.freeDelivery ? (
                  <span>
                    <span className="mr-1.5 text-xs text-muted line-through">{money(quote.deliveryFeeOriginal)}</span>
                    <span className="text-brand-700">Free</span>
                  </span>
                ) : (
                  money(quote.deliveryFee)
                )
              }
            />
          )}
          {quote.tax > 0 && <SummaryRow label={`Tax (${quote.taxRate}%)`} value={money(quote.tax)} />}
          {quote.serviceFee > 0 && <SummaryRow label="Service fee" value={money(quote.serviceFee)} />}
          {quote.tip > 0 && <SummaryRow label="Rider tip" value={money(quote.tip)} />}
          <div className="border-t border-dashed border-line pt-3">
            <SummaryRow strong label="Total" value={money(quote.total)} />
          </div>
          {quote.itemDiscount + quote.couponDiscount + (quote.freeDelivery ? quote.deliveryFeeOriginal : 0) > 0 && (
            <p className="rounded-xl bg-brand-50 px-3 py-2 text-center text-xs font-semibold text-brand-800">
              🎉 You're saving {money(quote.itemDiscount + quote.couponDiscount + (quote.freeDelivery ? quote.deliveryFeeOriginal : 0))} on this order
            </p>
          )}
        </>
      ) : null}
      {quote?.warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-xs text-sky-900">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {w}
        </p>
      ))}
      {blockers.length > 0 && quote && (
        <ul className="space-y-1.5">
          {blockers.map((b) => (
            <li key={b} className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
              {b}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="page-container py-5 sm:py-8">
      <div className="mb-5 flex items-center gap-3">
        <BackButton fallback={`/store/${cart.store.slug}`} />
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Checkout</h1>
          <p className="truncate text-sm text-muted">
            {module?.icon} {module?.name} · {cart.store.name}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {/* order type */}
          {store && store.delivery && store.takeaway && (
            <SegmentedControl<OrderType>
              className="w-full sm:w-auto"
              value={orderType}
              onChange={(v) => setOrderType(v as 'delivery' | 'takeaway')}
              options={[
                {
                  value: 'delivery',
                  label: (
                    <span className="inline-flex items-center gap-2">
                      <Bike className="h-4 w-4" /> Delivery
                    </span>
                  ),
                },
                {
                  value: 'takeaway',
                  label: (
                    <span className="inline-flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4" /> Takeaway
                    </span>
                  ),
                },
              ]}
            />
          )}

          {orderType === 'delivery' ? (
            <Section
              title="Delivery address"
              icon={<MapPin />}
              action={
                <Button size="xs" variant="soft" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddressModal({ open: true, address: null })}>
                  New address
                </Button>
              }
            >
              {addresses.isLoading ? (
                <Skeleton className="h-20" />
              ) : !addresses.data?.length ? (
                <div className="rounded-2xl border border-dashed border-line p-5 text-center">
                  <p className="text-sm text-muted">Add the address where we should deliver your order.</p>
                  <Button className="mt-3" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setAddressModal({ open: true, address: null })}>
                    Add delivery address
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {addresses.data.map((a) => {
                    const active = a.id === addressId;
                    return (
                      <div
                        key={a.id}
                        role="radio"
                        aria-checked={active}
                        tabIndex={0}
                        onClick={() => setAddressId(a.id)}
                        onKeyDown={(e) => e.key === 'Enter' && setAddressId(a.id)}
                        className={cn(
                          'relative cursor-pointer rounded-2xl border p-3.5 pr-10 transition',
                          active ? 'border-brand-500 bg-brand-50/40 ring-4 ring-brand-500/10' : 'border-line hover:border-slate-300',
                        )}
                      >
                        <p className="flex items-center gap-2 text-sm font-bold text-ink">
                          {active ? <CheckCircle2 className="h-4 w-4 text-brand-600" /> : <MapPin className="h-4 w-4 text-slate-400" />}
                          {a.label}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                          {a.address}
                          {a.details ? ` · ${a.details}` : ''}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {a.contactName} · {a.contactPhone}
                        </p>
                        {!a.zoneId && <p className="mt-1 text-[11px] font-semibold text-amber-700">Outside our delivery area</p>}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setAddressModal({ open: true, address: a });
                          }}
                          className="absolute right-2.5 top-2.5 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
                          aria-label={`Edit ${a.label}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {geoLocation && !geoLocation.addressId && !addresses.data?.some((a) => Math.abs(a.lat - geoLocation.lat) < 0.0005 && Math.abs(a.lng - geoLocation.lng) < 0.0005) && (
                <button onClick={() => setAddressModal({ open: true, address: null })} className="flex w-full items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-left text-xs text-slate-600 hover:bg-slate-100">
                  <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
                  <span className="min-w-0 flex-1 truncate">
                    Deliver to your current location <span className="font-semibold text-ink">{shortAddress(geoLocation.address)}</span>?
                  </span>
                  <span className="font-semibold text-brand-700">Save it</span>
                </button>
              )}
            </Section>
          ) : (
            store && (
              <Section title="Pickup from" icon={<ShoppingBag />}>
                <div className="flex items-start gap-3">
                  <Img src={store.logo} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-line" />
                  <div className="min-w-0 text-sm">
                    <p className="font-bold text-ink">{store.name}</p>
                    <p className="text-slate-600">{store.address}</p>
                    <p className="mt-1 text-xs text-muted">Show your 4-digit pickup code at the counter. Ready in about {store.minDeliveryTime} min.</p>
                  </div>
                </div>
              </Section>
            )
          )}

          {/* timing */}
          {(canSchedule || (store && !store.open)) && (
            <Section title="When" icon={<CalendarClock />}>
              <RadioCards
                columns={2}
                value={when}
                onChange={setWhen}
                options={[
                  {
                    value: 'now',
                    label: orderType === 'delivery' ? 'Deliver now' : 'Pick up ASAP',
                    description: store?.open ? `About ${store.minDeliveryTime}–${store.maxDeliveryTime} min` : 'Store is closed right now',
                    disabled: !store?.open,
                  },
                  ...(canSchedule ? [{ value: 'later' as const, label: 'Schedule for later', description: 'Choose a day and time' }] : []),
                ]}
              />
              {when === 'later' && canSchedule && store && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select value={String(day)} onChange={(e) => setDay(Number(e.target.value))} options={days.map((d, i) => ({ value: String(i), label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.format('dddd, MMM D') }))} />
                  <Select
                    value={slot}
                    onChange={(e) => setSlot(e.target.value)}
                    placeholder={slots.length ? undefined : 'No slots left — pick another day'}
                    options={slots.map((s) => ({ value: s.toISOString(), label: `${s.format('h:mm A')} – ${s.add(30, 'minute').format('h:mm A')}` }))}
                  />
                  <p className="text-xs text-muted sm:col-span-2">
                    {store.name} is open {formatClock(store.opensAt)} – {formatClock(store.closesAt)}.
                  </p>
                </div>
              )}
            </Section>
          )}

          {/* items */}
          <Section
            title="Your order"
            icon={<ShoppingBag />}
            action={
              <Link to={`/store/${cart.store.slug}`} className="text-sm font-semibold text-brand-700 hover:underline">
                Add items
              </Link>
            }
          >
            <div className="-my-3 divide-y divide-line">
              {cart.lines.map((l) => (
                <CartLineRow key={l.key} cart={cart} line={l} />
              ))}
            </div>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a note for the store (allergies, special requests…)" />
          </Section>

          {needsPrescription && (
            <Section title="Prescription" icon={<FileText />}>
              <p className="text-sm text-muted">One or more items need a valid prescription. Upload a clear photo or PDF — the pharmacist verifies it before your order is packed.</p>
              <ImageUpload value={prescription} onChange={setPrescription} label="Upload prescription" aspect="wide" accept="image/*,application/pdf" className="max-w-sm" />
            </Section>
          )}

          {/* coupon */}
          <Section title="Offers & coupons" icon={<Tag />}>
            {coupon ? (
              <div className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3', quote?.couponError ? 'border-rose-200 bg-rose-50' : 'border-brand-200 bg-brand-50')}>
                <Tag className={cn('h-5 w-5 shrink-0', quote?.couponError ? 'text-rose-600' : 'text-brand-700')} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-bold">{coupon}</p>
                  <p className={cn('text-xs', quote?.couponError ? 'text-rose-700' : 'text-brand-800')}>
                    {quoteQ.isFetching ? 'Checking…' : quote?.couponError ? quote.couponError : quote?.couponDiscount ? `You save ${money(quote.couponDiscount)}` : quote?.freeDelivery ? 'Free delivery applied' : 'Applied'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setCoupon(null);
                    setCouponInput('');
                  }}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-white"
                  aria-label="Remove coupon"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCoupon(couponInput);
                }}
              >
                <Input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Enter coupon code" className="font-mono uppercase" />
                <Button type="submit" variant="secondary" disabled={!couponInput.trim()}>
                  Apply
                </Button>
              </form>
            )}
            {!!store?.coupons.length && !coupon && (
              <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                {store.coupons.map((c) => (
                  <button key={c.id} onClick={() => applyCoupon(c.code)} className="shrink-0 rounded-xl border border-dashed border-brand-300 bg-brand-50/50 px-3 py-2 text-left transition hover:bg-brand-50">
                    <span className="block font-mono text-xs font-bold text-brand-800">{c.code}</span>
                    <span className="block text-[11px] text-slate-600">
                      {couponValue(c)}
                      {c.minPurchase > 0 ? ` · min ${money(c.minPurchase)}` : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          {/* tip */}
          {orderType === 'delivery' && settings.tipsEnabled && (
            <Section title="Tip your rider" icon={<Bike />}>
              <p className="-mt-2 text-sm text-muted">100% of your tip goes to the rider who delivers your order.</p>
              <div className="flex flex-wrap gap-2">
                {tipOptions.map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTip(t);
                      setCustomTip('');
                    }}
                    className={cn(
                      'rounded-xl border px-4 py-2 text-sm font-semibold transition',
                      tip === t && !customTip ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-700 hover:border-slate-300',
                    )}
                  >
                    {t === 0 ? 'No tip' : money(t)}
                  </button>
                ))}
                <Input
                  type="number"
                  min={0}
                  max={1000}
                  inputMode="decimal"
                  value={customTip}
                  onChange={(e) => {
                    setCustomTip(e.target.value);
                    setTip(Math.max(0, Math.min(1000, Number(e.target.value) || 0)));
                  }}
                  placeholder="Other"
                  className="!h-[38px] w-24"
                />
              </div>
            </Section>
          )}

          {/* payment */}
          <Section title="Payment method" icon={<CreditCard />}>
            {!quote ? (
              <Skeleton className="h-32" />
            ) : pmOptions.length ? (
              <RadioCards value={payment} onChange={setPayment} options={pmOptions} />
            ) : (
              <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">No payment method is available for this order. Try a different address or contact support.</p>
            )}
            {payment === 'digital' && gateway === 'sandbox' && (
              <p className="flex items-start gap-2 text-xs text-muted">
                <Lock className="mt-px h-3.5 w-3.5 shrink-0" /> You'll be taken to our secure test checkout to complete the payment. No real card is charged.
              </p>
            )}
          </Section>
        </div>

        {/* summary (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-[172px] space-y-4">
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <Img src={cart.store.logo} alt="" className="h-10 w-10 shrink-0 rounded-xl border border-line" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{cart.store.name}</p>
                  <p className="truncate text-xs text-muted">
                    {orderType === 'delivery' ? (selectedAddress ? `To ${selectedAddress.label} · ${shortAddress(selectedAddress.address)}` : 'Choose an address') : 'Takeaway order'}
                  </p>
                </div>
              </div>
              <div className="border-t border-line pt-4">{summary}</div>
              <Button size="lg" full disabled={!canPlace} loading={placing} onClick={place}>
                {payment === 'digital' ? 'Continue to payment' : 'Place order'}
                {quote && ` · ${money(quote.total)}`}
              </Button>
              <p className="text-center text-[11px] text-muted">
                By placing your order you agree to our{' '}
                <Link to="/terms" className="underline">
                  terms
                </Link>{' '}
                and{' '}
                <Link to="/refund-policy" className="underline">
                  refund policy
                </Link>
                .
              </p>
            </Card>
          </div>
        </aside>
      </div>

      {/* summary + sticky bar (phones) */}
      <Card className="mt-5 lg:hidden">{summary}</Card>
      <div className="h-24 lg:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 leading-tight">
            <p className="text-[11px] text-muted">Total</p>
            <p className="text-lg font-extrabold text-ink">{quote ? money(quote.total) : quoteQ.isFetching ? <Spinner className="h-4 w-4" /> : '—'}</p>
          </div>
          <Button size="lg" className="flex-1" disabled={!canPlace} loading={placing} onClick={place}>
            {payment === 'digital' ? 'Continue to payment' : 'Place order'}
          </Button>
        </div>
      </div>

      <AddressFormModal
        open={addressModal.open}
        address={addressModal.address}
        initial={addressModal.address ? null : geoLocation}
        onClose={() => setAddressModal({ open: false })}
        onSaved={(a) => setAddressId(a.id)}
      />
      {quoteQ.isError && !quote && (
        <div className="mt-6">
          <ErrorState error={quoteQ.error} onRetry={() => quoteQ.refetch()} />
        </div>
      )}
    </div>
  );
}
