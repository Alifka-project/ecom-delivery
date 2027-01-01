import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, Bike, ChefHat, CircleCheck, CircleX, Clock, FileText, Hourglass, MapPin, MessageCircle, MessageSquareText, Navigation,
  PackageCheck, Phone, ReceiptText, RotateCcw, ShoppingBag, Star, Timer, UserRound,
} from 'lucide-react';
import { OrderTimeline } from '@/components/common/OrderTimeline';
import { useStartChat } from '@/components/common/ChatPanel';
import { TrackingMap } from '@/components/map/TrackingMap';
import {
  Avatar, Badge, Button, Card, CardHeader, Countdown, EmptyState, ErrorState, Img, KeyValue, LinkButton, PageHeader, Skeleton, Stars, StatusBadge,
} from '@/components/ui';
import { useModuleById } from '@/hooks/useConfig';
import { useNow } from '@/hooks/useUtils';
import { api, ApiError, assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, km, money, plural, statusLabel, timeAgo, timeOnly, VEHICLE_LABEL } from '@/lib/format';
import type { LatLng } from '@/lib/geo';
import { useOrderRoom, useSocketEvent } from '@/lib/socket';
import type { Order } from '@/lib/types';
import { itemCount, OrderTypeBadge, PaymentInfo } from './helpers';
import { OrderQuickActions, useOrderFlow, type OrderFlow } from './components/OrderFlow';

export default function OrderDetailPage() {
  const { id } = useParams();
  const orderId = Number(id);
  const valid = Number.isInteger(orderId) && orderId > 0;
  const q = useQuery({
    queryKey: ['vendor', 'order', orderId],
    queryFn: () => api.get<Order>(`/vendor/orders/${orderId}`),
    enabled: valid,
  });
  useOrderRoom(valid ? orderId : null);
  const flow = useOrderFlow();
  const [rider, setRider] = useState<LatLng | null>(null);
  useEffect(() => setRider(null), [orderId]);
  useSocketEvent<{ deliveryManId: number; lat: number; lng: number; orderId?: number }>('driver:location', (p) => {
    if (p.orderId === orderId || (q.data?.deliveryManId && p.deliveryManId === q.data.deliveryManId)) setRider({ lat: p.lat, lng: p.lng });
  });

  const back = (
    <LinkButton to="/vendor/orders" variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} className="-ml-2">
      Orders
    </LinkButton>
  );

  if (!valid || (q.isError && !q.data)) {
    const notFound = !valid || (q.error instanceof ApiError && q.error.status === 404);
    return (
      <div>
        <PageHeader title="Order" back={back} />
        <Card>
          {notFound ? (
            <EmptyState icon={<ReceiptText />} title="Order not found" description="It may have been removed or belongs to another store." action={<LinkButton to="/vendor/orders">Back to orders</LinkButton>} />
          ) : (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          )}
        </Card>
      </div>
    );
  }

  const o = q.data;
  if (!o) return <DetailSkeleton back={back} />;

  const riderPos = rider || (o.deliveryMan?.lat != null && o.deliveryMan?.lng != null ? { lat: o.deliveryMan.lat, lng: o.deliveryMan.lng } : null);

  return (
    <div>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Order #{o.code}
            <StatusBadge status={o.status} />
          </span>
        }
        subtitle={`Placed ${dateTime(o.createdAt)} · ${timeAgo(o.createdAt)}`}
        actions={<OrderTypeBadge order={o} />}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <NextStep order={o} flow={flow} />
          <ItemsCard order={o} />
          <PaymentCard order={o} />
          {o.refund && <RefundCard order={o} />}
          <ReviewsCard order={o} />
        </div>
        <div className="min-w-0 space-y-5">
          <CustomerCard order={o} />
          {o.orderType === 'delivery' ? <DeliveryCard order={o} rider={riderPos} /> : <PickupCard order={o} />}
          {o.orderType === 'delivery' && <RiderCard order={o} />}
          <Card>
            <CardHeader title="Order progress" />
            <OrderTimeline order={o} />
            {!!o.logs?.length && <ActivityLog order={o} />}
          </Card>
        </div>
      </div>
      {flow.element}
    </div>
  );
}

function DetailSkeleton({ back }: { back: ReactNode }) {
  return (
    <div>
      <PageHeader back={back} title={<Skeleton className="h-8 w-56" />} subtitle={<Skeleton className="mt-1 h-4 w-72 max-w-full" />} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
        <div className="space-y-5">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- next step

const TONE_BOX: Record<string, string> = {
  amber: 'border-amber-200 bg-amber-50',
  blue: 'border-blue-200 bg-blue-50',
  violet: 'border-violet-200 bg-violet-50',
  sky: 'border-sky-200 bg-sky-50',
  orange: 'border-orange-200 bg-orange-50',
  green: 'border-emerald-200 bg-emerald-50',
  red: 'border-rose-200 bg-rose-50',
  gray: 'border-line bg-slate-50',
};
const TONE_ICON: Record<string, string> = {
  amber: 'bg-amber-500',
  blue: 'bg-blue-600',
  violet: 'bg-violet-600',
  sky: 'bg-sky-600',
  orange: 'bg-orange-500',
  green: 'bg-emerald-600',
  red: 'bg-rose-600',
  gray: 'bg-slate-500',
};

function ReadyIn({ order: o }: { order: Order }) {
  const now = useNow(15_000);
  if (!o.processingAt || !o.processingTime) return null;
  const due = new Date(o.processingAt).getTime() + o.processingTime * 60_000;
  if (due <= now) return <span className="font-semibold text-rose-700">Past the {o.processingTime}-minute estimate — mark it ready when done.</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      Ready in <Countdown to={new Date(due)} className="text-violet-900" />
    </span>
  );
}

function NextStep({ order: o, flow }: { order: Order; flow: OrderFlow }) {
  const takeaway = o.orderType === 'takeaway';
  const rider = o.deliveryMan?.name || 'The rider';
  let tone = 'gray';
  let icon: ReactNode = <Clock />;
  let title: ReactNode = statusLabel(o.status);
  let text: ReactNode = null;
  switch (o.status) {
    case 'pending':
      tone = 'amber';
      icon = <Hourglass />;
      title = 'New order — waiting for you';
      text = o.scheduledAt
        ? `Scheduled for ${dateTime(o.scheduledAt)}. Accept it now so the customer knows it's confirmed.`
        : `Accept to let ${o.customer?.name || 'the customer'} know you're on it.`;
      break;
    case 'confirmed':
      tone = 'blue';
      icon = <CircleCheck />;
      title = 'Accepted';
      text =
        o.scheduledAt && new Date(o.scheduledAt).getTime() > Date.now()
          ? `Scheduled for ${dateTime(o.scheduledAt)}. Start preparing closer to that time, or mark it ready if it’s already packed.`
          : 'Start preparing to share an estimated ready time with the customer, or mark it ready if it’s already packed.';
      break;
    case 'processing':
      tone = 'violet';
      icon = <ChefHat />;
      title = 'Preparing';
      text = o.processingTime ? <ReadyIn order={o} /> : 'Mark the order ready as soon as it’s packed.';
      break;
    case 'handover':
      tone = 'sky';
      icon = <PackageCheck />;
      title = 'Ready for pickup';
      text = takeaway
        ? 'Waiting for the customer. Ask for their 4-digit order code when they arrive.'
        : o.deliveryMan
          ? `${rider} is assigned and will pick it up shortly.`
          : 'Waiting for a nearby rider to accept the delivery.';
      break;
    case 'picked_up':
      tone = 'orange';
      icon = <Bike />;
      title = 'On the way';
      text = `${rider} picked up the order ${timeAgo(o.pickedUpAt)}.`;
      break;
    case 'delivered':
      tone = 'green';
      icon = <CircleCheck />;
      title = takeaway ? 'Collected by the customer' : 'Delivered';
      text = `${dateTime(o.deliveredAt)} · ${money(o.storeEarning)} added to your wallet.`;
      break;
    case 'canceled':
    case 'failed':
      tone = 'red';
      icon = <CircleX />;
      title = o.status === 'failed' ? 'Order failed' : `Canceled${o.canceledBy ? ` by ${o.canceledBy === 'store' ? 'you' : o.canceledBy}` : ''}`;
      text = [o.cancelReason, o.canceledAt && dateTime(o.canceledAt)].filter(Boolean).join(' · ') || null;
      break;
    case 'refund_requested':
      tone = 'amber';
      icon = <RotateCcw />;
      title = 'Refund requested';
      text = o.refund ? `“${o.refund.reason}” — our team is reviewing it.` : 'Our team is reviewing the request.';
      break;
    case 'refunded':
      tone = 'gray';
      icon = <RotateCcw />;
      title = 'Refunded';
      text = 'The customer was refunded to their wallet.';
      break;
  }
  return (
    <div className={cn('rounded-2xl border p-4 sm:p-5', TONE_BOX[tone])}>
      <div className="flex items-start gap-3.5">
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white [&_svg]:h-5 [&_svg]:w-5', TONE_ICON[tone])}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-ink">{title}</p>
          {text && <div className="mt-0.5 text-sm text-slate-700">{text}</div>}
          <OrderQuickActions order={o} flow={flow} size="md" className="mt-4 [&:empty]:hidden" />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- items

function ItemsCard({ order: o }: { order: Order }) {
  const lines = o.items || [];
  const isPdf = o.prescription?.toLowerCase().endsWith('.pdf');
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
        <h3 className="text-base font-bold text-ink">Items</h3>
        <span className="text-sm text-muted">{plural(itemCount(o), 'item')}</span>
      </div>
      <ul className="divide-y divide-line">
        {lines.map((l) => (
          <li key={l.id} className="flex gap-3.5 px-5 py-3.5">
            <Img src={l.image} alt={l.name} className="h-14 w-14 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-sm font-semibold text-ink">
                  <span className="mr-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-900 px-1 text-[11px] font-bold text-white">{l.quantity}×</span>
                  {l.name}
                </p>
                <p className="shrink-0 text-sm font-bold text-ink">{money(l.total)}</p>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {money(l.price)} each
                {l.discount > 0 && <span className="ml-1 font-medium text-emerald-700">· −{money(l.discount)} discount</span>}
              </p>
              {(l.variation.length > 0 || l.addons.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {l.variation.map((v, i) => (
                    <span key={`v${i}`} className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                      <span className="text-muted">{v.name}:</span> <span className="font-semibold">{v.option}</span>
                      {v.price > 0 && <span className="text-muted"> +{money(v.price)}</span>}
                    </span>
                  ))}
                  {l.addons.map((a, i) => (
                    <span key={`a${i}`} className="rounded-lg bg-brand-50 px-2 py-0.5 text-xs text-brand-800">
                      + <span className="font-semibold">{a.name}</span>
                      {a.price > 0 && <span className="text-brand-700/80"> {money(a.price)}</span>}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {(o.note || o.prescription) && (
        <div className="space-y-3 border-t border-line p-5">
          {o.note && (
            <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Customer note</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-amber-950">{o.note}</p>
              </div>
            </div>
          )}
          {o.prescription && (
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <FileText className="h-4 w-4 text-slate-500" /> Prescription
              </p>
              {isPdf ? (
                <a href={assetUrl(o.prescription)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-slate-50">
                  <FileText className="h-4 w-4" /> Open prescription (PDF)
                </a>
              ) : (
                <a href={assetUrl(o.prescription)} target="_blank" rel="noreferrer" className="block w-full max-w-xs overflow-hidden rounded-2xl border border-line">
                  <Img src={o.prescription} alt="Prescription" className="aspect-[4/3] w-full" />
                  <span className="block border-t border-line bg-slate-50 px-3 py-2 text-xs font-medium text-muted">Tap to view full size</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- payment

function PaymentCard({ order: o }: { order: Order }) {
  return (
    <Card>
      <CardHeader title="Payment" action={<PaymentInfo order={o} />} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <KeyValue
          rows={[
            ['Items subtotal', money(o.subtotal)],
            o.itemDiscount > 0 && ['Item discount', <span className="text-emerald-700">−{money(o.itemDiscount)}</span>],
            o.couponDiscount > 0 && [
              <span>
                Coupon <span className="font-mono text-xs font-semibold text-slate-600">{o.couponCode}</span>
              </span>,
              <span className="text-emerald-700">−{money(o.couponDiscount)}</span>,
            ],
            ['Tax', money(o.tax)],
            o.orderType === 'delivery' && ['Delivery fee', o.deliveryFee > 0 ? money(o.deliveryFee) : 'Free'],
            o.serviceFee > 0 && ['Service fee', money(o.serviceFee)],
            o.tip > 0 && ['Rider tip', money(o.tip)],
            [
              <span className="font-semibold text-ink">{o.paymentStatus === 'paid' ? 'Customer paid' : o.paymentMethod === 'cod' ? 'Customer pays in cash' : 'Order total'}</span>,
              <span className="text-base font-bold">{money(o.total)}</span>,
            ],
          ]}
        />
        <div className="rounded-2xl bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Your earnings</p>
          <KeyValue
            className="mt-1"
            rows={[
              ['Order total', money(o.total)],
              ['Platform commission', <span className="text-rose-600">−{money(o.adminCommission)}</span>],
              [<span className="font-semibold text-ink">Store earning</span>, <span className="text-lg font-bold text-emerald-700">{money(o.storeEarning)}</span>],
            ]}
          />
          <p className="mt-2 text-xs text-muted">
            {['delivered', 'refunded', 'refund_requested'].includes(o.status)
              ? 'Settled to your wallet when the order was completed.'
              : 'Added to your wallet once the order is completed. Delivery fees and tips go to the rider.'}
          </p>
        </div>
      </div>
    </Card>
  );
}

function RefundCard({ order: o }: { order: Order }) {
  const r = o.refund!;
  return (
    <Card>
      <CardHeader
        title="Refund request"
        subtitle={timeAgo(r.createdAt)}
        action={<Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'} className="capitalize">{r.status}</Badge>}
      />
      <KeyValue
        rows={[
          ['Reason', r.reason],
          !!r.note && ['Customer note', r.note],
          ['Amount', money(r.amount)],
          !!r.adminNote && ['Platform note', r.adminNote],
        ]}
      />
      {r.image && (
        <a href={assetUrl(r.image)} target="_blank" rel="noreferrer" className="mt-3 block w-40 overflow-hidden rounded-xl border border-line">
          <Img src={r.image} alt="Refund evidence" className="aspect-square w-full" />
        </a>
      )}
    </Card>
  );
}

function ReviewsCard({ order: o }: { order: Order }) {
  const storeReviews = (o.reviews || []).filter((r) => !r.deliveryManId);
  if (!storeReviews.length) return null;
  const lineName = (itemId: number | null) => (itemId ? o.items?.find((l) => l.itemId === itemId)?.name : null);
  return (
    <Card>
      <CardHeader
        title="Customer feedback"
        action={
          <LinkButton to="/vendor/reviews" variant="link" size="sm">
            Reply in reviews
          </LinkButton>
        }
      />
      <ul className="space-y-3">
        {storeReviews.map((r) => (
          <li key={r.id} className="rounded-xl bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} />
              <span className="text-xs font-medium text-muted">{lineName(r.itemId) || 'Store'}</span>
            </div>
            {r.comment && <p className="mt-1 text-sm text-ink">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- people & places

function ContactButtons({ phone, onChat, chatLabel = 'Chat' }: { phone?: string | null; onChat?: () => void; chatLabel?: string }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      {onChat && (
        <Button variant="soft" size="sm" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={onChat} className={phone ? undefined : 'col-span-2'}>
          {chatLabel}
        </Button>
      )}
      {phone && (
        <a href={`tel:${phone}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-sm font-semibold text-ink transition hover:bg-slate-50">
          <Phone className="h-4 w-4" /> Call
        </a>
      )}
    </div>
  );
}

function CustomerCard({ order: o }: { order: Order }) {
  const startChat = useStartChat('/vendor/chat');
  const c = o.customer;
  return (
    <Card>
      <CardHeader title="Customer" />
      {c ? (
        <>
          <div className="flex items-center gap-3">
            <Avatar src={c.avatar} name={c.name} size={44} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{c.name}</p>
              <p className="truncate text-xs text-muted">{c.phone || 'No phone number'}</p>
            </div>
          </div>
          <ContactButtons phone={c.phone} onChat={() => startChat({ userId: c.id })} />
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted">
          <UserRound className="h-4 w-4" /> Customer details unavailable
        </p>
      )}
    </Card>
  );
}

function DeliveryCard({ order: o, rider }: { order: Order; rider: LatLng | null }) {
  const mod = useModuleById(o.moduleId);
  const a = o.deliveryAddress;
  const store = o.store;
  const showRider = !!rider && ['confirmed', 'processing', 'handover', 'picked_up'].includes(o.status);
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="p-5 pb-4">
        <CardHeader title="Delivery address" className="mb-3" action={o.distanceKm ? <Badge tone="gray">{km(o.distanceKm)}</Badge> : undefined} />
        {a ? (
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0 text-sm">
              {a.label && <p className="text-xs font-semibold uppercase tracking-wide text-muted">{a.label}</p>}
              <p className="font-medium text-ink">{a.address}</p>
              {a.details && <p className="mt-0.5 text-muted">{a.details}</p>}
              {(a.contactName || a.contactPhone) && (
                <p className="mt-1 text-xs text-muted">
                  {a.contactName}
                  {a.contactPhone && (
                    <>
                      {' · '}
                      <a href={`tel:${a.contactPhone}`} className="font-medium text-brand-700 hover:underline">
                        {a.contactPhone}
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">No address on this order.</p>
        )}
      </div>
      {a && store && (
        <div className="px-3 pb-3">
          <TrackingMap
            className="h-56"
            from={{ lat: store.lat, lng: store.lng, label: store.name, emoji: mod?.icon || '🏪' }}
            to={{ lat: a.lat, lng: a.lng, label: a.contactName || 'Customer' }}
            rider={showRider ? rider : null}
            riderHeading={o.status === 'picked_up' ? 'to' : 'from'}
          />
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Navigation className="h-3.5 w-3.5" /> Open in Maps
          </a>
        </div>
      )}
    </Card>
  );
}

function PickupCard({ order: o }: { order: Order }) {
  return (
    <Card>
      <CardHeader title="Takeaway" />
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <ShoppingBag className="h-5 w-5" />
        </span>
        <div className="text-sm">
          <p className="font-semibold text-ink">Customer picks up at your store</p>
          <p className="mt-0.5 text-muted">
            {o.status === 'handover'
              ? 'Ask for their 4-digit code before handing over the order.'
              : o.status === 'delivered'
                ? `Collected ${o.deliveredAt ? `at ${timeOnly(o.deliveredAt)}` : ''}`
                : 'They’ll be notified when you mark the order ready.'}
          </p>
          {o.paymentMethod === 'cod' && o.paymentStatus !== 'paid' && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
              Collect {money(o.total)} in cash
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function RiderCard({ order: o }: { order: Order }) {
  const startChat = useStartChat('/vendor/chat');
  const dm = o.deliveryMan;
  const closed = ['delivered', 'canceled', 'failed', 'refunded', 'refund_requested'].includes(o.status);
  if (!dm) {
    if (closed || o.status === 'pending') return null;
    return (
      <Card>
        <CardHeader title="Rider" />
        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
            <Bike className="h-5 w-5" />
            <span className="absolute inset-0 animate-ping rounded-full bg-orange-200/60" />
          </span>
          Looking for a nearby rider…
        </div>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="Rider" action={o.dmAcceptedAt ? <span className="text-xs text-muted">Assigned {timeAgo(o.dmAcceptedAt)}</span> : undefined} />
      <div className="flex items-center gap-3">
        <Avatar src={dm.avatar} name={dm.name} size={44} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-ink">{dm.name || 'Rider'}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {dm.rating ? dm.rating.toFixed(1) : 'New'}
            </span>
            <span>
              {VEHICLE_LABEL[dm.vehicleType] || dm.vehicleType}
              {dm.vehicleNumber ? ` · ${dm.vehicleNumber}` : ''}
            </span>
          </p>
        </div>
      </div>
      {!closed && <ContactButtons phone={dm.phone} onChat={() => startChat({ deliveryManId: dm.id })} />}
    </Card>
  );
}

const logLabel = (status: string) => {
  if (status === 'rider_assigned') return 'Rider assigned';
  if (status === 'payment_paid') return 'Payment received';
  if (status === 'payment_unpaid') return 'Payment marked as unpaid';
  const label = statusLabel(status);
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const ACTOR_LABEL: Record<string, string> = { customer: 'Customer', store: 'You', driver: 'Rider', admin: 'Platform', system: 'System' };

function ActivityLog({ order: o }: { order: Order }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
        <Timer className="h-3.5 w-3.5" /> Activity
      </p>
      <ul className="space-y-2.5">
        {[...(o.logs || [])].reverse().map((l) => (
          <li key={l.id} className="flex gap-2.5 text-xs">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-ink">{logLabel(l.status)}</span>
              {l.note && <span className="text-muted"> — {l.note}</span>}
              <span className="block text-slate-400">
                {timeOnly(l.createdAt)} · {timeAgo(l.createdAt)}
                {l.actor ? ` · ${ACTOR_LABEL[l.actor] || l.actor}` : ''}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
