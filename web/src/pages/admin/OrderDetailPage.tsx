import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Ban, Bike, CalendarClock, CircleDollarSign, FileText, KeyRound, MapPin, MessageSquareText, Package, Pill, RefreshCw, RotateCcw, SearchX, Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, api, assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, km, money, PAYMENT_STATUS_TONE, paymentLabel, statusLabel, timeAgo, VEHICLE_LABEL, type Tone } from '@/lib/format';
import { invalidateOrderData } from '@/lib/queryClient';
import { useOrderRoom, useSocketEvent } from '@/lib/socket';
import type { ContactPoint } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useNow } from '@/hooks/useUtils';
import { useStartChat } from '@/components/common/ChatPanel';
import { OrderTimeline } from '@/components/common/OrderTimeline';
import { TrackingMap } from '@/components/map/TrackingMap';
import {
  Avatar, Badge, Button, Card, CardHeader, confirm, EmptyState, ErrorState, Img, KeyValue, LinkButton, PageHeader, prompt, Skeleton, StatusBadge,
} from '@/components/ui';
import { ADMIN_CANCEL_REASONS, AssignRiderModal, canAssign, canCancel, StatusModal, statusTargets } from './ops/orderActions';
import { RefundDecision } from './ops/RefundDecision';
import { ContactActions, ModuleTag } from './ops/shared';
import type { AdminOrderDetail, DriverLocationEvent, PaymentRecord } from './ops/types';

const RIDER_ACTIVE = ['confirmed', 'processing', 'handover', 'picked_up'];
const TYPE_LABEL: Record<string, string> = { delivery: 'Home delivery', takeaway: 'Takeaway', parcel: 'Parcel' };
const LOG_LABEL: Record<string, string> = {
  rider_assigned: 'Rider assigned',
  refund_rejected: 'Refund rejected',
  refund_requested: 'Refund requested',
  payment_paid: 'Marked as paid',
  payment_unpaid: 'Marked as unpaid',
};
const ACTOR_TONE: Record<string, Tone> = { customer: 'sky', store: 'violet', driver: 'orange', admin: 'green', system: 'gray' };
const PAYMENT_TONE: Record<string, Tone> = { success: 'green', pending: 'amber', failed: 'red', canceled: 'gray' };

const personName = (p?: ContactPoint | null) => p?.contactName || p?.name || '';
const personPhone = (p?: ContactPoint | null) => p?.contactPhone || p?.phone || '';

export default function OrderDetailPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const valid = Number.isInteger(id) && id > 0;
  const { modules } = useAppConfig();
  const startChat = useStartChat('/admin/chat');
  const [assignOpen, setAssignOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  const q = useQuery({
    queryKey: ['admin', 'order', id],
    queryFn: () => api.get<AdminOrderDetail>(`/admin/orders/${id}`),
    enabled: valid,
  });
  const o = q.data;

  // Live rider position (admins receive every rider's location; the order room adds per-order events).
  useOrderRoom(valid ? id : null);
  const riderId = o?.deliveryManId ?? null;
  const [live, setLive] = useState<{ lat: number; lng: number; at: number } | null>(null);
  useEffect(() => setLive(null), [riderId]);
  useSocketEvent<DriverLocationEvent>('driver:location', (p) => {
    if (riderId && p.deliveryManId === riderId) setLive({ lat: p.lat, lng: p.lng, at: Date.now() });
  });
  const now = useNow(5000);

  const payment = useMutation({
    mutationFn: (paymentStatus: 'paid' | 'unpaid') => api.post<{ ok: boolean; paymentStatus: string }>(`/admin/orders/${id}/payment-status`, { paymentStatus }),
    onSuccess: (r) => {
      toast.success(r.paymentStatus === 'paid' ? 'Payment marked as paid' : 'Payment marked as unpaid');
      invalidateOrderData();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const cancel = useMutation({
    mutationFn: (reason: string) => api.post(`/admin/orders/${id}/status`, { status: 'canceled', reason: reason.slice(0, 300) }),
    onSuccess: () => {
      toast.success(`Order #${o?.code} canceled`);
      invalidateOrderData();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const back = (
    <Link to="/admin/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-ink">
      <ArrowLeft className="h-4 w-4" /> Orders
    </Link>
  );

  if (!valid || (q.isError && q.error instanceof ApiError && q.error.status === 404)) {
    return (
      <>
        <PageHeader title="Order not found" back={back} />
        <Card>
          <EmptyState
            icon={<SearchX />}
            title="We couldn't find this order"
            description="It may have been removed, or the link is wrong."
            action={
              <LinkButton to="/admin/orders" variant="outline" size="sm">
                Back to orders
              </LinkButton>
            }
          />
        </Card>
      </>
    );
  }
  if (q.isLoading) return <DetailSkeleton back={back} />;
  if (q.isError || !o) {
    return (
      <>
        <PageHeader title="Order" back={back} />
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      </>
    );
  }

  const isParcel = o.orderType === 'parcel';
  const isTakeaway = o.orderType === 'takeaway';
  const targets = statusTargets(o);
  const moduleIcon = modules.find((m) => m.id === o.moduleId)?.icon || undefined;

  // Map points
  const pickup = isParcel
    ? o.senderInfo && { lat: o.senderInfo.lat, lng: o.senderInfo.lng, label: `Pickup · ${personName(o.senderInfo) || 'Sender'}`, emoji: '📦' }
    : o.store && { lat: o.store.lat, lng: o.store.lng, label: o.store.name, emoji: moduleIcon };
  const dropInfo = isParcel ? o.receiverInfo || o.deliveryAddress : isTakeaway ? null : o.deliveryAddress;
  const drop = dropInfo && { lat: dropInfo.lat, lng: dropInfo.lng, label: `Drop-off · ${personName(dropInfo) || o.customer?.name || 'Customer'}` };
  const riderActive = !!o.deliveryMan && RIDER_ACTIVE.includes(o.status);
  const riderPos = riderActive ? live || (o.deliveryMan?.lat != null && o.deliveryMan?.lng != null ? { lat: o.deliveryMan.lat, lng: o.deliveryMan.lng } : null) : null;
  const liveFresh = !!live && now - live.at < 60_000;
  const items = o.items || [];

  const togglePayment = async () => {
    const next = o.paymentStatus === 'paid' ? 'unpaid' : 'paid';
    const ok = await confirm({
      title: next === 'paid' ? `Mark #${o.code} as paid?` : `Mark #${o.code} as unpaid?`,
      message:
        next === 'paid'
          ? 'Use this after you have confirmed the payment yourself (for example, a bank transfer). No money is moved.'
          : 'The order will show as unpaid. No money is moved or refunded.',
      confirmText: next === 'paid' ? 'Mark as paid' : 'Mark unpaid',
      tone: next === 'unpaid' ? 'danger' : 'default',
    });
    if (ok) payment.mutate(next);
  };

  const onCancel = async () => {
    const reason = await prompt({
      title: `Cancel order #${o.code}?`,
      message:
        o.paymentStatus === 'paid'
          ? `The customer, store and rider are notified, stock is restored and ${money(o.total)} is refunded to the customer's wallet.`
          : 'The customer, store and rider are notified and stock is restored.',
      inputLabel: 'Reason',
      options: ADMIN_CANCEL_REASONS,
      required: true,
      tone: 'danger',
      confirmText: 'Cancel order',
      cancelText: 'Keep order',
    });
    if (reason) cancel.mutate(reason);
  };

  return (
    <>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            Order #{o.code}
            <StatusBadge status={o.status} />
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Placed {dateTime(o.createdAt)}</span>
            <span className="text-slate-300">·</span>
            <ModuleTag module={o.module} className="text-muted" />
            <span className="text-slate-300">·</span>
            <span>{TYPE_LABEL[o.orderType] || o.orderType}</span>
            {o.zone && (
              <>
                <span className="text-slate-300">·</span>
                <span>{o.zone.name}</span>
              </>
            )}
          </span>
        }
        actions={
          <>
            {canAssign(o) && (
              <Button variant="outline" size="sm" leftIcon={<Bike className="h-4 w-4" />} onClick={() => setAssignOpen(true)}>
                {o.deliveryManId ? 'Reassign rider' : 'Assign rider'}
              </Button>
            )}
            {targets.length > 0 && (
              <Button variant="outline" size="sm" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => setStatusOpen(true)}>
                Change status
              </Button>
            )}
            {(o.paymentStatus === 'paid' || o.paymentStatus === 'unpaid') && !['refunded', 'refund_requested'].includes(o.status) && (
              <Button variant="outline" size="sm" leftIcon={<CircleDollarSign className="h-4 w-4" />} loading={payment.isPending} onClick={togglePayment}>
                {o.paymentStatus === 'paid' ? 'Mark unpaid' : 'Mark as paid'}
              </Button>
            )}
            {canCancel(o) && (
              <Button variant="danger-soft" size="sm" leftIcon={<Ban className="h-4 w-4" />} loading={cancel.isPending} onClick={onCancel}>
                Cancel order
              </Button>
            )}
          </>
        }
      />

      {/* Quick facts */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Total" value={money(o.total)} />
        <Fact
          label="Payment"
          value={
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="truncate">{paymentLabel(o.paymentMethod)}</span>
              <Badge tone={PAYMENT_STATUS_TONE[o.paymentStatus] || 'gray'} className="capitalize">
                {o.paymentStatus}
              </Badge>
            </span>
          }
        />
        <Fact label={isTakeaway ? 'Pickup' : 'Distance'} value={isTakeaway ? 'At the store' : o.distanceKm != null ? km(o.distanceKm) : '—'} />
        <Fact
          label={o.scheduledAt ? 'Scheduled for' : 'Last update'}
          value={o.scheduledAt ? dateTime(o.scheduledAt) : timeAgo(o.updatedAt)}
          icon={o.scheduledAt ? <CalendarClock className="h-4 w-4 text-violet-500" /> : undefined}
        />
      </div>

      {(o.status === 'canceled' || o.status === 'failed') && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">
              {o.status === 'failed' ? 'This order failed' : 'This order was canceled'}
              {o.canceledBy ? ` by ${o.canceledBy}` : ''}
              {o.canceledAt ? ` · ${dateTime(o.canceledAt)}` : ''}
            </p>
            {o.cancelReason && <p className="mt-0.5">{o.cancelReason}</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main column */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {o.refund && (
            <Card className={cn(o.refund.status === 'pending' && 'border-amber-200 ring-4 ring-amber-50')}>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-amber-600" /> Refund request
                  </span>
                }
                subtitle={`Requested ${timeAgo(o.refund.createdAt)}`}
                action={<Badge tone={o.refund.status === 'approved' ? 'green' : o.refund.status === 'rejected' ? 'red' : 'amber'} className="capitalize">{o.refund.status}</Badge>}
              />
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                  <p className="font-semibold text-ink">{o.refund.reason}</p>
                  {o.refund.note && <p className="text-slate-600">“{o.refund.note}”</p>}
                  <p className="text-muted">
                    Amount: <span className="font-semibold text-ink">{money(o.refund.amount)}</span>
                  </p>
                  {o.refund.adminNote && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-600">
                      <span className="font-semibold text-ink">Admin note: </span>
                      {o.refund.adminNote}
                    </p>
                  )}
                </div>
                {o.refund.image && (
                  <a href={assetUrl(o.refund.image)} target="_blank" rel="noreferrer" className="shrink-0">
                    <Img src={o.refund.image} alt="Refund evidence" className="h-28 w-28 rounded-xl border border-line" />
                  </a>
                )}
              </div>
              {o.refund.status === 'pending' && (
                <div className="mt-4 border-t border-line pt-4">
                  <RefundDecision refundId={o.refund.id} amount={o.refund.amount} orderTotal={o.total} orderCode={o.code} />
                </div>
              )}
            </Card>
          )}

          {isParcel ? (
            <ParcelCard order={o} />
          ) : (
            <Card padded={false}>
              <div className="flex items-center justify-between px-5 pb-1 pt-5">
                <h3 className="text-base font-bold text-ink">Items</h3>
                <span className="text-sm text-muted">
                  {items.reduce((s, i) => s + i.quantity, 0)} {items.reduce((s, i) => s + i.quantity, 0) === 1 ? 'item' : 'items'}
                </span>
              </div>
              {items.length === 0 ? (
                <EmptyState icon={<Package />} title="No items on this order" className="py-8" />
              ) : (
                <ul className="divide-y divide-line px-5">
                  {items.map((it) => (
                    <li key={it.id} className="flex gap-3 py-3.5">
                      <Img src={it.image} alt={it.name} className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">{it.name}</p>
                        {it.variation.length > 0 && <p className="mt-0.5 text-xs text-muted">{it.variation.map((v) => `${v.name}: ${v.option}`).join(' · ')}</p>}
                        {it.addons.length > 0 && <p className="mt-0.5 text-xs text-muted">Add-ons: {it.addons.map((a) => a.name).join(', ')}</p>}
                        <p className="mt-1 text-xs text-slate-600">
                          {money(it.price - it.discount)} × {it.quantity}
                          {it.discount > 0 && <span className="ml-1.5 text-muted line-through">{money(it.price)}</span>}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">{money(it.total)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader title="Bill" />
              <KeyValue
                rows={[
                  !isParcel && ['Item subtotal', money(o.subtotal)],
                  o.itemDiscount > 0 && ['Item discount', money(-o.itemDiscount)],
                  o.couponDiscount > 0 && [`Coupon${o.couponCode ? ` · ${o.couponCode}` : ''}`, money(-o.couponDiscount)],
                  o.tax > 0 && ['Tax', money(o.tax)],
                  !isTakeaway && ['Delivery fee', o.deliveryFee > 0 ? money(o.deliveryFee) : 'Free'],
                  o.serviceFee > 0 && ['Service fee', money(o.serviceFee)],
                  o.tip > 0 && ['Rider tip', money(o.tip)],
                ]}
              />
              <div className="mt-1 flex items-center justify-between border-t border-line pt-3">
                <span className="text-sm font-bold text-ink">Total</span>
                <span className="text-lg font-bold tabular-nums text-ink">{money(o.total)}</span>
              </div>
            </Card>
            <Card>
              <CardHeader title="Earnings split" subtitle="Who receives what once delivered" />
              <KeyValue
                rows={[
                  !!o.storeId && [<Dot color="bg-violet-500">Store earning</Dot>, money(o.storeEarning)],
                  !!o.storeId && [<Dot color="bg-emerald-500">Store commission</Dot>, money(o.adminCommission)],
                  !isTakeaway && [<Dot color="bg-orange-500">Rider earning</Dot>, money(o.driverEarning)],
                  !isTakeaway && [<Dot color="bg-emerald-500">{(o.adminDeliveryCommission ?? 0) < 0 ? 'Free delivery covered' : 'Delivery commission'}</Dot>, money(o.adminDeliveryCommission)],
                  o.serviceFee > 0 && [<Dot color="bg-emerald-500">Service fee</Dot>, money(o.serviceFee)],
                ]}
              />
              <div className="mt-1 flex items-center justify-between border-t border-line pt-3">
                <span className="text-sm font-bold text-ink">Platform keeps</span>
                <span className="text-lg font-bold tabular-nums text-brand-700">{money((o.adminCommission || 0) + (o.adminDeliveryCommission || 0) + (o.serviceFee || 0))}</span>
              </div>
            </Card>
          </div>

          {(pickup || drop) && (
            <Card>
              <CardHeader
                title={isTakeaway ? 'Store location' : 'Delivery route'}
                subtitle={riderActive ? (riderPos ? 'Rider position updates live' : 'Waiting for the rider’s location') : undefined}
                action={
                  riderActive &&
                  liveFresh && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                      </span>
                      Live
                    </span>
                  )
                }
              />
              <TrackingMap from={pickup || null} to={drop || null} rider={riderPos} riderHeading={o.status === 'picked_up' ? 'to' : 'from'} className="h-80" />
            </Card>
          )}

          {o.payments.length > 0 && <PaymentsCard payments={o.payments} />}

          <Card>
            <CardHeader title="Activity log" subtitle="Every status change and who made it" />
            {!o.logs?.length ? (
              <p className="py-4 text-sm text-muted">No activity recorded yet.</p>
            ) : (
              <ol className="space-y-0">
                {o.logs
                  .slice()
                  .reverse()
                  .map((l, i, arr) => (
                    <li key={l.id} className="relative flex gap-3 pb-4 last:pb-0">
                      {i < arr.length - 1 && <span className="absolute left-[5px] top-4 h-[calc(100%-8px)] w-px bg-line" />}
                      <span className={cn('relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-white ring-1', i === 0 ? 'bg-brand-500 ring-brand-200' : 'bg-slate-300 ring-slate-200')} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-sm font-semibold text-ink">{LOG_LABEL[l.status] || statusLabel(l.status)}</span>
                          {l.actor && (
                            <Badge tone={ACTOR_TONE[l.actor] || 'gray'} className="capitalize">
                              {l.actor === 'driver' ? 'rider' : l.actor}
                            </Badge>
                          )}
                          <span className="text-xs text-muted">{dateTime(l.createdAt)}</span>
                        </div>
                        {l.note && <p className="mt-0.5 text-sm text-slate-600">{l.note}</p>}
                      </div>
                    </li>
                  ))}
              </ol>
            )}
          </Card>
        </div>

        {/* Side column */}
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Progress" subtitle={o.processingTime ? `Prep time ~${o.processingTime} min` : undefined} />
            <OrderTimeline order={o} />
            {o.otp && !['delivered', 'canceled', 'failed', 'refunded', 'refund_requested'].includes(o.status) && (
              <div className="mt-5 flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
                <KeyRound className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="flex-1 text-sm text-muted">{isTakeaway ? 'Pickup code' : 'Delivery code'}</span>
                <span className="font-mono text-base font-bold tracking-[0.2em] text-ink">{o.otp}</span>
              </div>
            )}
          </Card>

          {o.customer && (
            <PersonCard
              title="Customer"
              name={o.customer.name}
              avatar={o.customer.avatar}
              subtitle={o.customer.phone}
              phone={o.customer.phone}
              onChat={() => startChat({ userId: o.customer!.id })}
              to={`/admin/customers/${o.customer.id}`}
            >
              {!isParcel && o.deliveryAddress && <AddressBlock point={o.deliveryAddress} fallbackName={o.customer.name} />}
            </PersonCard>
          )}

          {o.store && (
            <PersonCard
              title="Store"
              name={o.store.name}
              avatar={o.store.logo}
              rounded="xl"
              subtitle={o.store.phone}
              phone={o.store.phone}
              onChat={() => startChat({ userId: o.store!.ownerId })}
              to={`/admin/stores/${o.store.id}`}
              toLabel="Store page"
            >
              <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                {o.store.address}
              </p>
            </PersonCard>
          )}

          {!isTakeaway &&
            (o.deliveryMan ? (
              <PersonCard
                title="Rider"
                name={o.deliveryMan.name || `Rider #${o.deliveryMan.id}`}
                avatar={o.deliveryMan.avatar}
                subtitle={
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span>{VEHICLE_LABEL[o.deliveryMan.vehicleType] || o.deliveryMan.vehicleType}</span>
                    {o.deliveryMan.vehicleNumber && <span className="font-mono text-xs">{o.deliveryMan.vehicleNumber}</span>}
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {o.deliveryMan.rating ? o.deliveryMan.rating.toFixed(1) : 'New'}
                    </span>
                  </span>
                }
                phone={o.deliveryMan.phone}
                onChat={() => startChat({ userId: o.deliveryMan!.userId })}
                to={`/admin/drivers/${o.deliveryMan.id}`}
                action={
                  canAssign(o) && (
                    <Button variant="link" size="sm" onClick={() => setAssignOpen(true)}>
                      Reassign
                    </Button>
                  )
                }
              >
                {riderActive && (
                  <p className="mt-3 text-xs text-muted">
                    {liveFresh ? 'Sharing live location' : live ? `Last location ${timeAgo(new Date(live.at))}` : o.dmAcceptedAt ? `Assigned ${timeAgo(o.dmAcceptedAt)}` : 'Assigned'}
                  </p>
                )}
              </PersonCard>
            ) : (
              <Card>
                <CardHeader title="Rider" />
                {canAssign(o) ? (
                  <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-5 text-center">
                    <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                      <AlertTriangle className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-semibold text-ink">No rider assigned yet</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {o.availableDrivers.filter((d) => d.isOnline).length} online {o.availableDrivers.filter((d) => d.isOnline).length === 1 ? 'rider' : 'riders'} in {o.zone?.name || 'this zone'}
                    </p>
                    <Button size="sm" className="mt-3" leftIcon={<Bike className="h-4 w-4" />} onClick={() => setAssignOpen(true)}>
                      Assign rider
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted">No rider was assigned to this order.</p>
                )}
              </Card>
            ))}

          {o.prescription && (
            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <Pill className="h-4 w-4 text-sky-600" /> Prescription
                  </span>
                }
              />
              {o.prescription.toLowerCase().endsWith('.pdf') ? (
                <a href={assetUrl(o.prescription)} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 text-sm font-semibold text-brand-700 hover:bg-slate-50">
                  <FileText className="h-5 w-5" /> Open prescription (PDF)
                </a>
              ) : (
                <a href={assetUrl(o.prescription)} target="_blank" rel="noreferrer" className="block">
                  <Img src={o.prescription} alt="Prescription" className="aspect-[4/3] w-full rounded-xl border border-line" fit="contain" />
                  <span className="mt-2 block text-xs font-semibold text-brand-700">Open full size</span>
                </a>
              )}
            </Card>
          )}

          {o.note && (
            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <MessageSquareText className="h-4 w-4 text-slate-500" /> Customer note
                  </span>
                }
              />
              <p className="whitespace-pre-wrap text-sm text-slate-700">{o.note}</p>
            </Card>
          )}
        </div>
      </div>

      {assignOpen && <AssignRiderModal order={o} open={assignOpen} onClose={() => setAssignOpen(false)} />}
      {statusOpen && <StatusModal order={o} open={statusOpen} onClose={() => setStatusOpen(false)} />}
    </>
  );
}

// ---------------------------------------------------------------- pieces

function Fact({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-white px-4 py-3 shadow-soft">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {icon}
        {label}
      </p>
      <div className="mt-1 truncate text-sm font-bold text-ink">{value}</div>
    </div>
  );
}

function Dot({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn('h-2 w-2 rounded-full', color)} />
      {children}
    </span>
  );
}

function PersonCard({
  title,
  name,
  avatar,
  subtitle,
  phone,
  onChat,
  to,
  toLabel,
  rounded = 'full',
  action,
  children,
}: {
  title: string;
  name: string;
  avatar?: string | null;
  subtitle?: ReactNode;
  phone?: string | null;
  onChat?: () => void;
  to?: string;
  toLabel?: string;
  rounded?: 'full' | 'xl';
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} action={action} />
      <div className="flex items-center gap-3">
        <Avatar src={avatar} name={name} size={44} rounded={rounded} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{name}</p>
          {subtitle && <div className="truncate text-xs text-muted">{subtitle}</div>}
        </div>
      </div>
      {children}
      <div className="mt-4">
        <ContactActions phone={phone} onChat={onChat} to={to} toLabel={toLabel} />
      </div>
    </Card>
  );
}

function AddressBlock({ point, fallbackName }: { point: ContactPoint; fallbackName?: string }) {
  const name = personName(point);
  const phone = personPhone(point);
  return (
    <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-sm">
      <p className="flex items-start gap-2 text-slate-700">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <span className="min-w-0">
          {point.label && <span className="mr-1.5 font-semibold text-ink">{point.label}</span>}
          {point.address}
        </span>
      </p>
      {point.details && <p className="mt-1 pl-6 text-xs text-muted">{point.details}</p>}
      {(name || phone) && (name !== fallbackName || phone) && (
        <p className="mt-1 pl-6 text-xs text-muted">
          {[name, phone].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  );
}

function ParcelCard({ order: o }: { order: AdminOrderDetail }) {
  const receiver = o.receiverInfo || o.deliveryAddress;
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Package className="h-4 w-4 text-brand-600" /> Parcel
          </span>
        }
        subtitle={[o.parcelCategory?.name, o.distanceKm != null ? km(o.distanceKm) : null, o.chargePayer ? `Paid by the ${o.chargePayer}` : null].filter(Boolean).join(' · ')}
        action={o.parcelCategory?.image ? <Img src={o.parcelCategory.image} alt="" className="h-10 w-10 rounded-xl" /> : undefined}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ParcelStop label="Pickup" point={o.senderInfo} tone="bg-slate-900" />
        <ParcelStop label="Drop-off" point={receiver} tone="bg-brand-600" />
      </div>
    </Card>
  );
}

function ParcelStop({ label, point, tone }: { label: string; point: ContactPoint | null; tone: string }) {
  return (
    <div className="rounded-xl border border-line px-3.5 py-3">
      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
        <span className={cn('h-2 w-2 rounded-full', tone)} />
        {label}
      </p>
      {point ? (
        <>
          <p className="text-sm font-semibold text-ink">{personName(point) || '—'}</p>
          {personPhone(point) && (
            <a href={`tel:${personPhone(point)}`} className="text-sm text-brand-700 hover:underline">
              {personPhone(point)}
            </a>
          )}
          <p className="mt-1 text-sm text-slate-600">{point.address}</p>
          {point.details && <p className="mt-0.5 text-xs text-muted">{point.details}</p>}
        </>
      ) : (
        <p className="text-sm text-muted">Not provided</p>
      )}
    </div>
  );
}

function PaymentsCard({ payments }: { payments: PaymentRecord[] }) {
  return (
    <Card>
      <CardHeader title="Payment attempts" subtitle="Online checkout sessions for this order" />
      <ul className="divide-y divide-line">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-600">{p.ref}</span>
            <span className="capitalize text-muted">{p.gateway}</span>
            <span className="font-semibold tabular-nums text-ink">{money(p.amount)}</span>
            <Badge tone={PAYMENT_TONE[p.status] || 'gray'} className="capitalize">
              {p.status}
            </Badge>
            <span className="w-full text-xs text-muted sm:w-auto">{dateTime(p.createdAt)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DetailSkeleton({ back }: { back: ReactNode }) {
  return (
    <>
      <div className="mb-6">
        <div className="mb-2">{back}</div>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[66px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      </div>
    </>
  );
}
