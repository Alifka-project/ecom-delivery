import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import {
  Banknote,
  Bike,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Copy,
  CreditCard,
  FileText,
  Headset,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money, paymentLabel, PAYMENT_STATUS_TONE, timeOnly, VEHICLE_LABEL } from '@/lib/format';
import type { LatLng } from '@/lib/geo';
import type { ContactPoint, Order } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { reloadSession } from '@/hooks/useSession';
import { copyText, useNow } from '@/hooks/useUtils';
import { useOrderRoom, useSocketEvent } from '@/lib/socket';
import { useAuth } from '@/store/auth';
import { Avatar, Badge, Button, Card, EmptyState, Img, LinkButton, prompt, Skeleton, StatusBadge } from '@/components/ui';
import { OrderTimeline } from '@/components/common/OrderTimeline';
import { useStartChat } from '@/components/common/ChatPanel';
import { TrackingMap, useRouteEta } from '@/components/map/TrackingMap';
import { BackButton } from '../shared';
import { useRetryOrderPayment } from '../checkout/paymentShared';
import { ReviewModal, RefundModal } from './OrderModals';
import { isDeliveredLike, isRunning, OrderThumb, orderTitle, statusHeadline, useReorder } from './orderShared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const CHAT_PATH = '/account/chat';
const LIVE: Order['status'][] = ['confirmed', 'processing', 'handover', 'picked_up'];

function Panel({ title, icon, action, children, className }: { title: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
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

function BillRow({ label, value, strong, tone }: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: 'green' }) {
  return (
    <div className={cn('flex items-start justify-between gap-4', strong ? 'pt-1 text-base font-extrabold text-ink' : 'text-sm')}>
      <span className={strong ? '' : 'text-slate-600'}>{label}</span>
      <span className={cn('text-right', !strong && 'font-semibold text-ink', tone === 'green' && 'text-brand-700')}>{value}</span>
    </div>
  );
}

function ContactBlock({ title, point, icon }: { title: string; point: ContactPoint; icon: ReactNode }) {
  const name = point.name || point.contactName;
  const phone = point.phone || point.contactPhone;
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
      <div className="min-w-0 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
        <p className="font-semibold text-ink">
          {point.label ? `${point.label} · ` : ''}
          {point.address}
        </p>
        {point.details && <p className="text-slate-600">{point.details}</p>}
        {(name || phone) && (
          <p className="text-xs text-muted">
            {name}
            {name && phone ? ' · ' : ''}
            {phone}
          </p>
        )}
      </div>
    </div>
  );
}

function PersonActions({ phone, onChat, chatLabel }: { phone?: string | null; onChat: () => void; chatLabel: string }) {
  return (
    <div className="flex shrink-0 gap-2">
      {phone && (
        <a href={`tel:${phone}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100" aria-label={`Call ${chatLabel}`}>
          <Phone className="h-4 w-4" />
        </a>
      )}
      <button onClick={onChat} className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100" aria-label={`Message ${chatLabel}`}>
        <MessageCircle className="h-4 w-4" />
      </button>
    </div>
  );
}

/** The 4-digit code the rider (or the store, for takeaway) asks for at hand-over. */
function DeliveryCode({ order }: { order: Order }) {
  const [shown, setShown] = useState(true);
  if (!order.otp) return null;
  const text =
    order.orderType === 'takeaway'
      ? 'Show this code at the counter to collect your order.'
      : order.orderType === 'parcel'
        ? 'Share this code with the receiver. The rider needs it to complete the delivery.'
        : 'Give this code to the rider when your order arrives.';
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
      <ShieldCheck className="h-8 w-8 shrink-0 text-brand-600" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-800">{order.orderType === 'takeaway' ? 'Pickup code' : 'Delivery code'}</p>
        <p className="text-xs text-brand-900/80">{text}</p>
      </div>
      <button
        onClick={() => setShown((v) => !v)}
        className="shrink-0 rounded-xl bg-white px-3 py-2 font-mono text-2xl font-extrabold tracking-[0.3em] text-ink shadow-soft"
        aria-label={shown ? 'Hide code' : 'Show code'}
      >
        {shown ? order.otp : '••••'}
      </button>
    </div>
  );
}

function PaymentDue({ order }: { order: Order }) {
  const settings = useSettings();
  const user = useAuth((s) => s.user);
  const { retry, busy } = useRetryOrderPayment();
  const [switching, setSwitching] = useState<'cod' | 'wallet' | null>(null);
  const balance = user?.walletBalance ?? 0;
  const switchTo = async (m: 'cod' | 'wallet') => {
    setSwitching(m);
    try {
      await api.post(`/orders/${order.id}/pay`, { paymentMethod: m });
      toast.success(m === 'cod' ? 'Switched to cash — your order has been sent to the store' : 'Paid from your wallet — your order has been sent to the store');
      if (m === 'wallet') void reloadSession();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSwitching(null);
    }
  };
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
      <p className="font-bold text-amber-950">Payment not completed</p>
      <p className="mt-0.5 text-sm text-amber-900">
        Your order is saved but the store won't see it until it's paid. Unpaid orders are canceled automatically after a while.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button leftIcon={<CreditCard className="h-4 w-4" />} loading={busy} onClick={() => retry(order.id)}>
          Pay {money(order.total)} online
        </Button>
        {settings.codEnabled && order.orderType !== 'parcel' && (
          <Button variant="white" leftIcon={<Banknote className="h-4 w-4" />} loading={switching === 'cod'} disabled={!!switching} onClick={() => switchTo('cod')}>
            {order.orderType === 'takeaway' ? 'Pay at pickup instead' : 'Cash on delivery instead'}
          </Button>
        )}
        {settings.walletEnabled && balance >= order.total && (
          <Button variant="white" leftIcon={<Wallet className="h-4 w-4" />} loading={switching === 'wallet'} disabled={!!switching} onClick={() => switchTo('wallet')}>
            Pay from wallet ({money(balance)})
          </Button>
        )}
      </div>
    </div>
  );
}

function StatusHero({ order, rider }: { order: Order; rider: LatLng | null }) {
  useNow(30_000);
  const running = isRunning(order);
  const ended = order.status === 'canceled' || order.status === 'failed';
  const done = isDeliveredLike(order);
  const dest = order.orderType === 'parcel' ? order.receiverInfo : order.deliveryAddress;
  const store = order.orderType === 'parcel' ? order.senderInfo : order.store;
  const headingTo = order.status === 'picked_up' ? dest : store;
  const eta = useRouteEta(rider && running ? rider : null, headingTo ?? null);

  let sub: ReactNode = null;
  if (order.status === 'picked_up' && eta) sub = `Arriving in about ${eta.minutes} min · ${eta.km.toFixed(1)} km away`;
  else if (order.status === 'processing' && order.processingAt && order.processingTime) {
    const ready = dayjs(order.processingAt).add(order.processingTime, 'minute');
    const left = ready.diff(dayjs(), 'minute');
    sub = left > 0 ? `Ready in about ${left} min (around ${ready.format('h:mm A')})` : 'Almost ready';
  } else if (order.scheduledAt && running) sub = `Scheduled for ${dateTime(order.scheduledAt)}`;
  else if (['confirmed', 'handover'].includes(order.status) && order.deliveryMan && eta && order.orderType !== 'takeaway') sub = `Your rider is ${eta.minutes} min from the pickup point`;
  else if (done && order.deliveredAt) sub = `${order.orderType === 'takeaway' ? 'Collected' : 'Delivered'} ${dateTime(order.deliveredAt)}`;
  else if (ended && order.cancelReason) sub = `${order.canceledBy === 'customer' ? 'You canceled' : order.canceledBy === 'store' ? 'Canceled by the store' : 'Canceled'}: ${order.cancelReason}`;

  return (
    <div
      className={cn(
        'rounded-3xl p-5 sm:p-6',
        ended ? 'bg-rose-50 text-rose-950' : order.status === 'awaiting_payment' ? 'bg-amber-50 text-amber-950' : done ? 'bg-brand-50 text-brand-950' : 'bg-gradient-to-br from-brand-600 to-emerald-700 text-white',
      )}
    >
      <div className="flex items-start gap-4">
        <span
          className={cn(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-6 [&_svg]:w-6',
            ended ? 'bg-rose-100 text-rose-600' : order.status === 'awaiting_payment' ? 'bg-amber-100 text-amber-700' : done ? 'bg-brand-100 text-brand-700' : 'bg-white/15 text-white',
          )}
        >
          {ended ? <XCircle /> : done ? <CheckCircle2 /> : order.status === 'picked_up' ? <Bike /> : order.orderType === 'parcel' ? <Package /> : <ClipboardList />}
        </span>
        <div className="min-w-0">
          <p className={cn('text-lg font-extrabold leading-snug sm:text-xl', running && order.status !== 'awaiting_payment' && 'text-white')}>{statusHeadline(order)}</p>
          {sub && <p className={cn('mt-1 text-sm', running && order.status !== 'awaiting_payment' ? 'text-white/85' : 'opacity-80')}>{sub}</p>}
        </div>
        {running && order.status !== 'awaiting_payment' && (
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold sm:inline-flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
            Live
          </span>
        )}
      </div>
    </div>
  );
}

export default function OrderDetailPage() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const settings = useSettings();
  const startChat = useStartChat(CHAT_PATH);
  const { reorder, busyId: reorderBusy } = useReorder();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => api.get<Order>(`/orders/${id}`), retry: 1 });
  const o = q.data;
  useDocumentTitle(o ? `Order #${o.code}` : 'Order details');
  useOrderRoom(o?.id);

  // live rider position: seeded from the order, then streamed over the socket
  const [rider, setRider] = useState<LatLng | null>(null);
  useEffect(() => {
    const dm = o?.deliveryMan;
    setRider(dm?.lat != null && dm?.lng != null ? { lat: dm.lat, lng: dm.lng } : null);
  }, [o?.deliveryMan?.id, o?.deliveryMan?.lat, o?.deliveryMan?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent<{ orderId?: number; lat: number; lng: number }>(
    'driver:location',
    (p) => {
      if (o && p.orderId === o.id) setRider({ lat: p.lat, lng: p.lng });
    },
    !!o,
  );

  const [reviewOpen, setReviewOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const celebrate = sp.get('placed') === '1' || sp.get('paid') === '1';
  const clearParam = (k: string) => {
    const n = new URLSearchParams(sp);
    n.delete(k);
    setSp(n, { replace: true });
  };
  useEffect(() => {
    if (sp.get('review') === '1' && o && isDeliveredLike(o) && o.reviewed === false) {
      setReviewOpen(true);
      clearParam('review');
    }
  }, [o?.id, o?.reviewed]); // eslint-disable-line react-hooks/exhaustive-deps

  const fromPoint = useMemo(() => {
    if (!o) return null;
    if (o.orderType === 'parcel') return o.senderInfo ? { lat: o.senderInfo.lat, lng: o.senderInfo.lng, label: 'Pickup', emoji: '📦' } : null;
    return o.store ? { lat: o.store.lat, lng: o.store.lng, label: o.store.name, emoji: o.module?.icon || '🏪' } : null;
  }, [o]);
  const toPoint = useMemo(() => {
    if (!o) return null;
    const p = o.orderType === 'parcel' ? o.receiverInfo : o.deliveryAddress;
    return p ? { lat: p.lat, lng: p.lng, label: o.orderType === 'parcel' ? 'Drop-off' : p.label || 'You' } : null;
  }, [o]);

  if (q.isLoading) {
    return (
      <div className="page-container max-w-6xl space-y-4 py-6">
        <Skeleton className="h-8 w-60" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <Skeleton className="h-28 rounded-3xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }
  if (q.isError || !o) {
    return (
      <div className="page-container py-16">
        <EmptyState icon={<ClipboardList />} title="Order not found" description={q.isError ? errorMessage(q.error) : undefined} action={<LinkButton to="/orders">My orders</LinkButton>} />
      </div>
    );
  }

  const running = isRunning(o);
  const delivered = isDeliveredLike(o);
  const canCancel = o.status === 'awaiting_payment' || o.status === 'pending';
  const showMap = o.orderType !== 'takeaway' && LIVE.includes(o.status) && (!!fromPoint || !!toPoint);
  const deliveredDays = o.deliveredAt ? dayjs().diff(dayjs(o.deliveredAt), 'day', true) : Infinity;
  const canRefund = settings.refundEnabled && o.status === 'delivered' && !o.refund && deliveredDays <= settings.refundDays;
  const canReview = delivered && o.reviewed === false && (!!o.store || !!o.deliveryMan);
  const showCode = !!o.otp && settings.deliveryVerification && running && o.status !== 'awaiting_payment';
  const dm = o.deliveryMan;

  const cancel = async () => {
    const reason = await prompt({
      title: 'Cancel this order?',
      message: o.paymentStatus === 'paid' ? `${money(o.total)} will be returned to your wallet.` : 'The store will be told right away.',
      options: settings.cancellationReasons,
      required: true,
      inputLabel: 'Reason',
      placeholder: 'Tell us why',
      confirmText: 'Cancel order',
      cancelText: 'Keep order',
      tone: 'danger',
    });
    if (!reason) return;
    setCanceling(true);
    try {
      await api.post(`/orders/${o.id}/cancel`, { reason });
      toast.success('Order canceled');
      void q.refetch();
      if (o.paymentStatus === 'paid') void reloadSession();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCanceling(false);
    }
  };

  const savings = o.itemDiscount + o.couponDiscount;
  const lines = o.items ?? [];

  return (
    <div className="page-container max-w-6xl py-5 sm:py-8">
      {/* header */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <BackButton fallback="/orders" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Order #{o.code}</h1>
            <StatusBadge status={o.status} />
          </div>
          <p className="text-sm text-muted">
            Placed {dateTime(o.createdAt)}
            {o.module && (
              <>
                {' '}
                · {o.module.icon} {o.module.name}
              </>
            )}
            {o.orderType === 'takeaway' && ' · Takeaway'}
          </p>
        </div>
        <button
          onClick={async () => {
            if (await copyText(o.code)) toast.success('Order number copied');
          }}
          className="hidden items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex"
        >
          <Copy className="h-3.5 w-3.5" /> Copy #
        </button>
        <Button variant="outline" size="sm" leftIcon={<Headset className="h-4 w-4" />} onClick={() => startChat({ support: true })}>
          Help
        </Button>
      </div>

      {celebrate && o.status === 'pending' && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-soft">
          <span className="text-2xl">🎉</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">{sp.get('paid') === '1' ? 'Payment received — order placed!' : 'Order placed!'}</p>
            <p className="text-sm text-muted">
              {o.orderType === 'parcel'
                ? 'We are finding a rider near the pickup point. You can follow everything live on this page.'
                : `${o.store?.name ?? 'The store'} will confirm your order shortly. You can follow it live on this page.`}
            </p>
          </div>
          <button
            onClick={() => {
              clearParam('placed');
              clearParam('paid');
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <StatusHero order={o} rider={rider} />
          {o.status === 'awaiting_payment' && <PaymentDue order={o} />}
          {showCode && <DeliveryCode order={o} />}

          {showMap && (
            <Card padded={false} className="overflow-hidden">
              <TrackingMap from={fromPoint} to={toPoint} rider={rider} riderHeading={o.status === 'picked_up' ? 'to' : 'from'} className="h-72 sm:h-80" />
              {!rider && <p className="px-4 py-2.5 text-xs text-muted">{dm ? 'Waiting for the rider’s live location…' : 'A rider will be assigned soon. You’ll see them here live.'}</p>}
            </Card>
          )}

          {/* people */}
          {(dm || (o.store && o.orderType !== 'parcel')) && (
            <Card padded={false} className="divide-y divide-line">
              {dm && (
                <div className="flex items-center gap-3 p-4">
                  <Avatar src={dm.avatar} name={dm.name} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your rider</p>
                    <p className="truncate font-bold text-ink">{dm.name || 'Rider'}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {dm.rating ? dm.rating.toFixed(1) : 'New'} · {VEHICLE_LABEL[dm.vehicleType] ?? dm.vehicleType}
                      {dm.vehicleNumber ? ` · ${dm.vehicleNumber}` : ''}
                    </p>
                  </div>
                  {running && <PersonActions phone={dm.phone} chatLabel="rider" onChat={() => startChat({ deliveryManId: dm.id })} />}
                </div>
              )}
              {o.store && o.orderType !== 'parcel' && (
                <div className="flex items-center gap-3 p-4">
                  <Img src={o.store.logo} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-line" />
                  <Link to={`/store/${o.store.slug}`} className="group min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">{o.orderType === 'takeaway' ? 'Pick up from' : 'Store'}</p>
                    <p className="flex items-center gap-1 truncate font-bold text-ink group-hover:text-brand-700">
                      {o.store.name} <ChevronRight className="h-4 w-4 text-slate-300" />
                    </p>
                    <p className="truncate text-xs text-muted">{o.store.address}</p>
                  </Link>
                  <PersonActions phone={o.store.phone} chatLabel="store" onChat={() => startChat({ storeId: o.store!.id })} />
                </div>
              )}
              {o.orderType === 'takeaway' && o.store && running && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${o.store.lat},${o.store.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-brand-700 hover:bg-slate-50"
                >
                  <Navigation className="h-4 w-4" /> Get directions to the store
                </a>
              )}
            </Card>
          )}

          {/* items or parcel */}
          {o.orderType === 'parcel' ? (
            <Panel title="Parcel details" icon={<Package />}>
              <div className="space-y-4">
                {o.senderInfo && <ContactBlock title="Pickup from" point={o.senderInfo} icon={<MapPin />} />}
                {o.receiverInfo && <ContactBlock title="Deliver to" point={o.receiverInfo} icon={<Navigation />} />}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {o.parcelCategory && <Badge tone="amber">{o.parcelCategory.name}</Badge>}
                {o.distanceKm != null && <Badge>{o.distanceKm.toFixed(1)} km</Badge>}
                {o.chargePayer && <Badge tone="blue">Paid by {o.chargePayer}</Badge>}
              </div>
              {o.note && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">“{o.note}”</p>}
            </Panel>
          ) : (
            <Panel
              title={`Items (${lines.reduce((n, l) => n + l.quantity, 0)})`}
              icon={<ReceiptText />}
              action={
                o.store &&
                !running && (
                  <Button size="xs" variant="soft" loading={reorderBusy === o.id} onClick={() => reorder(o)} leftIcon={<RotateCcw className="h-3.5 w-3.5" />}>
                    Order again
                  </Button>
                )
              }
            >
              <ul className="-my-1 divide-y divide-line">
                {lines.map((l) => {
                  const opts = [...l.variation.map((v) => v.option), ...l.addons.map((a) => `+ ${a.name}`)];
                  return (
                    <li key={l.id} className="flex gap-3 py-3">
                      <Img src={l.image} alt="" className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        {l.itemId ? (
                          <Link to={`/item/${l.itemId}`} className="font-semibold text-ink hover:text-brand-700">
                            {l.name}
                          </Link>
                        ) : (
                          <p className="font-semibold text-ink">{l.name}</p>
                        )}
                        {opts.length > 0 && <p className="text-xs text-muted">{opts.join(' · ')}</p>}
                        <p className="mt-0.5 text-xs text-slate-600">
                          {l.quantity} × {money(l.price - l.discount)}
                          {l.discount > 0 && <span className="ml-1.5 text-muted line-through">{money(l.price)}</span>}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-ink">{money(l.total)}</p>
                    </li>
                  );
                })}
              </ul>
              {o.note && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">Note: “{o.note}”</p>}
              {o.prescription && (
                <a href={assetUrl(o.prescription)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
                  <FileText className="h-4 w-4" /> View uploaded prescription
                </a>
              )}
            </Panel>
          )}

          {/* refund */}
          {o.refund && (
            <Panel title="Refund" icon={<RotateCcw />} action={<Badge tone={o.refund.status === 'approved' ? 'green' : o.refund.status === 'rejected' ? 'red' : 'amber'}>{o.refund.status === 'pending' ? 'Under review' : o.refund.status === 'approved' ? 'Approved' : 'Declined'}</Badge>}>
              <div className="space-y-1 text-sm">
                <p>
                  <span className="text-muted">Reason:</span> <span className="font-semibold">{o.refund.reason}</span>
                </p>
                {o.refund.note && <p className="text-slate-600">{o.refund.note}</p>}
                <p className="text-xs text-muted">Requested {dateTime(o.refund.createdAt)}</p>
              </div>
              {o.refund.status === 'approved' && (
                <p className="rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
                  {money(o.refund.amount)} was returned to your wallet.{' '}
                  <Link to="/account/wallet" className="font-semibold underline">
                    View wallet
                  </Link>
                </p>
              )}
              {o.refund.adminNote && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">“{o.refund.adminNote}”</p>}
            </Panel>
          )}
        </div>

        {/* aside */}
        <aside className="space-y-5">
          <Panel title="Progress" icon={<CalendarClock />}>
            <OrderTimeline order={o} />
            {(o.status === 'canceled' || o.status === 'failed') && (
              <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                {o.status === 'canceled' ? 'Canceled' : 'Failed'}
                {o.canceledAt ? ` at ${timeOnly(o.canceledAt)}` : ''}
                {o.cancelReason ? ` — ${o.cancelReason}` : ''}
                {o.paymentStatus === 'refunded' || (o.paymentStatus === 'paid' && o.status === 'canceled') ? '. The amount was returned to your wallet.' : ''}
              </p>
            )}
          </Panel>

          {o.orderType !== 'parcel' && o.orderType !== 'takeaway' && o.deliveryAddress && (
            <Panel title="Delivery address" icon={<MapPin />}>
              <ContactBlock title={o.deliveryAddress.label || 'Address'} point={{ ...o.deliveryAddress, label: undefined }} icon={<MapPin />} />
              {o.scheduledAt && (
                <p className="flex items-center gap-2 text-sm text-slate-600">
                  <CalendarClock className="h-4 w-4 text-brand-600" /> Scheduled for {dateTime(o.scheduledAt)}
                </p>
              )}
            </Panel>
          )}

          <Panel
            title="Bill details"
            icon={<ReceiptText />}
            action={<Badge tone={PAYMENT_STATUS_TONE[o.paymentStatus] ?? 'gray'}>{o.paymentStatus === 'paid' ? 'Paid' : o.paymentStatus === 'unpaid' ? 'Unpaid' : o.paymentStatus === 'refunded' ? 'Refunded' : 'Failed'}</Badge>}
          >
            <div className="space-y-2.5">
              {o.orderType !== 'parcel' && <BillRow label="Items" value={money(o.subtotal)} />}
              {o.itemDiscount > 0 && <BillRow label="Item discounts" value={`−${money(o.itemDiscount)}`} tone="green" />}
              {o.couponDiscount > 0 && <BillRow label={`Coupon${o.couponCode ? ` (${o.couponCode})` : ''}`} value={`−${money(o.couponDiscount)}`} tone="green" />}
              {o.orderType !== 'takeaway' && <BillRow label={`Delivery fee${o.distanceKm ? ` · ${o.distanceKm.toFixed(1)} km` : ''}`} value={o.deliveryFee > 0 ? money(o.deliveryFee) : 'Free'} tone={o.deliveryFee > 0 ? undefined : 'green'} />}
              {o.tax > 0 && <BillRow label="Tax" value={money(o.tax)} />}
              {o.serviceFee > 0 && <BillRow label="Service fee" value={money(o.serviceFee)} />}
              {o.tip > 0 && <BillRow label="Rider tip" value={money(o.tip)} />}
              <div className="border-t border-dashed border-line pt-2.5">
                <BillRow strong label="Total" value={money(o.total)} />
              </div>
              <p className="text-xs text-muted">
                {paymentLabel(o.paymentMethod)}
                {o.paymentMethod === 'cod' && o.paymentStatus === 'unpaid' && running ? (o.orderType === 'takeaway' ? ' · pay at the counter' : ' · pay the rider on arrival') : ''}
              </p>
              {savings > 0 && <p className="rounded-xl bg-brand-50 px-3 py-2 text-center text-xs font-semibold text-brand-800">You saved {money(savings)} on this order</p>}
            </div>
          </Panel>

          {/* actions */}
          {(canCancel || canReview || canRefund) && (
            <Card className="space-y-2.5">
              {canReview && (
                <Button full leftIcon={<Star className="h-4 w-4" />} onClick={() => setReviewOpen(true)}>
                  Rate this order
                </Button>
              )}
              {canRefund && (
                <Button full variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => setRefundOpen(true)}>
                  Request a refund
                </Button>
              )}
              {canCancel && (
                <Button full variant="danger-soft" loading={canceling} onClick={cancel}>
                  Cancel order
                </Button>
              )}
              {canRefund && <p className="text-center text-[11px] text-muted">Refunds can be requested up to {settings.refundDays} days after delivery.</p>}
            </Card>
          )}
          {!canCancel && running && (
            <p className="flex items-start gap-2 px-1 text-xs text-muted">
              <StoreIcon className="mt-px h-3.5 w-3.5 shrink-0" /> The store has started on your order, so it can't be canceled here anymore. Need help? Use the Help button to chat with support.
            </p>
          )}
        </aside>
      </div>

      <ReviewModal order={o} open={reviewOpen} onClose={() => setReviewOpen(false)} />
      <RefundModal order={o} open={refundOpen} onClose={() => setRefundOpen(false)} />
    </div>
  );
}
