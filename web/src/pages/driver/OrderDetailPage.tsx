import type { ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  CalendarClock,
  Check,
  ChevronDown,
  CircleCheckBig,
  CircleX,
  Hourglass,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  PackageCheck,
  PackageX,
  Phone,
  Power,
  Route,
  ShoppingBag,
  StickyNote,
  Store as StoreIcon,
} from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, km, money, paymentLabel, plural, timeAgo, timeOnly, type Tone } from '@/lib/format';
import { haversineKm, navigationUrl } from '@/lib/geo';
import { useOrderRoom } from '@/lib/socket';
import { useAppConfig } from '@/hooks/useConfig';
import { useNow } from '@/hooks/useUtils';
import { TrackingMap, useRouteEta } from '@/components/map/TrackingMap';
import { useStartChat } from '@/components/common/ChatPanel';
import { OrderTimeline } from '@/components/common/OrderTimeline';
import { Badge, Button, buttonClass, Card, CardHeader, EmptyState, ErrorState, Img, KeyValue, LinkButton, Skeleton } from '@/components/ui';
import { MetaChip, PaymentChip, useDeliveryFlow } from './components';
import { useAcceptOrder, useDriverMe, useIsOnline, useOnlineToggle, usePickupFlow, useRiderPosition } from './hooks';
import {
  cashTakenAtPickup,
  cashToCollect,
  driverKeys,
  dropoffStop,
  itemCount,
  orderEmoji,
  phaseInfo,
  pickupStop,
  riderPhase,
  type DriverOrder,
  type RiderPhase,
  type Stop,
} from './lib';

export default function OrderDetailPage() {
  const { id } = useParams();
  const orderId = Number(id);
  const valid = Number.isInteger(orderId) && orderId > 0;
  const q = useQuery({
    queryKey: driverKeys.order(orderId),
    queryFn: () => api.get<DriverOrder>(`/driver/orders/${orderId}`),
    enabled: valid,
  });
  const gone = !valid || (q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403));
  if (gone) return <Unavailable />;
  if (q.data) return <OrderDetail order={q.data} />;
  if (q.isError) {
    return (
      <Card padded={false}>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Card>
    );
  }
  return <DetailSkeleton />;
}

function OrderDetail({ order: o }: { order: DriverOrder }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { modules, settings } = useAppConfig();
  const me = useDriverMe();
  const isOnline = useIsOnline();
  const online = useOnlineToggle();
  const myPos = useRiderPosition();
  const now = useNow(30_000);
  const accept = useAcceptOrder();
  const pickupFlow = usePickupFlow();
  const delivery = useDeliveryFlow();
  const startChat = useStartChat('/driver/chat');
  const assigned = !!o.assignedToMe;
  useOrderRoom(assigned ? o.id : null);

  const phase = riderPhase(o, assigned);
  const info = phaseInfo(o, phase, now);
  const pickup = pickupStop(o);
  const drop = dropoffStop(o);
  const cash = cashToCollect(o);
  const parcel = o.orderType === 'parcel';
  const items = itemCount(o);
  const live = phase !== 'delivered' && phase !== 'canceled';
  const contactable = assigned && live;

  const profile = me.data?.profile;
  const rider = myPos || (profile?.lat != null && profile?.lng != null ? { lat: profile.lat, lng: profile.lng } : null);
  const heading: 'from' | 'to' = o.status === 'picked_up' ? 'to' : 'from';
  const next = live ? (heading === 'to' ? drop : pickup) : null;
  const eta = useRouteEta(live ? rider : null, next);
  const roughKm = rider && next ? haversineKm(rider, next) * 1.3 : null;

  const back = () => (location.key !== 'default' ? navigate(-1) : navigate('/driver'));
  const chatPickup = () => (parcel ? startChat({ userId: o.userId }) : o.storeId ? startChat({ storeId: o.storeId }) : undefined);
  const chatDropoff = parcel ? undefined : () => startChat({ userId: o.customer?.id ?? o.userId });

  const navLink = next && (
    <a href={navigationUrl(next)} target="_blank" rel="noreferrer" aria-label="Open navigation" className={buttonClass('outline', 'icon-lg')}>
      <Navigation className="h-5 w-5" />
    </a>
  );

  let bar: ReactNode = null;
  if (phase === 'available') {
    bar = isOnline ? (
      <Button size="lg" full className="h-14! text-base!" loading={accept.isPending} onClick={() => accept.mutate(o)} leftIcon={<Check className="h-5 w-5" />}>
        Accept order · {money(o.driverEarning)}
      </Button>
    ) : (
      <>
        <BarHint icon={<Power />} className="text-slate-600">
          You're offline — go online to accept this order.
        </BarHint>
        <Button size="lg" full variant="secondary" loading={online.pending} onClick={online.toggle} leftIcon={<Power className="h-5 w-5" />}>
          Go online to accept
        </Button>
      </>
    );
  } else if (phase === 'waiting') {
    bar = (
      <>
        <BarHint icon={<Hourglass />} className="text-violet-700">
          {info.hint}. Pickup unlocks once the store marks it ready.
        </BarHint>
        <div className="flex gap-2">
          {navLink}
          <Button size="lg" className="flex-1" disabled leftIcon={<PackageCheck className="h-5 w-5" />}>
            Confirm pickup
          </Button>
        </div>
      </>
    );
  } else if (phase === 'ready') {
    bar = (
      <>
        {cash?.at === 'pickup' && (
          <BarHint icon={<Banknote />} className="text-amber-800">
            Collect {money(cash.amount)} in cash from the sender.
          </BarHint>
        )}
        <div className="flex gap-2">
          {navLink}
          <Button size="lg" className="flex-1" loading={pickupFlow.pendingId === o.id} onClick={() => pickupFlow.start(o)} leftIcon={<PackageCheck className="h-5 w-5" />}>
            Confirm pickup
          </Button>
        </div>
      </>
    );
  } else if (phase === 'delivering') {
    bar = (
      <>
        {cash?.at === 'dropoff' && (
          <BarHint icon={<Banknote />} className="text-amber-800">
            Collect {money(cash.amount)} in cash before handing over.
          </BarHint>
        )}
        <div className="flex gap-2">
          {navLink}
          <Button size="lg" className="flex-1" loading={delivery.pendingId === o.id} onClick={() => delivery.start(o)} leftIcon={<CircleCheckBig className="h-5 w-5" />}>
            Deliver order
          </Button>
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="-mx-4 -mt-4">
        <div className="flex h-14 items-center gap-1.5 border-b border-line bg-white pl-1.5 pr-4">
          <button
            type="button"
            onClick={back}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 active:bg-slate-100"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-bold text-ink">Order #{o.code}</p>
            <p className="truncate text-xs text-muted">
              {parcel ? 'Parcel delivery' : o.module?.name || 'Delivery'} · placed {timeAgo(o.createdAt)}
            </p>
          </div>
          <Badge tone={info.tone} dot>
            {info.label}
          </Badge>
        </div>
        <div className="relative">
          <TrackingMap
            className="h-60! rounded-none!"
            from={pickup ? { lat: pickup.lat, lng: pickup.lng, label: pickup.name, emoji: parcel ? '📦' : orderEmoji(o, modules) } : null}
            to={drop ? { lat: drop.lat, lng: drop.lng, label: drop.name, emoji: parcel ? '📍' : '🏠' } : null}
            rider={live ? rider : null}
            riderHeading={heading}
          />
          {next && (
            <div className="pointer-events-none absolute inset-x-3 bottom-6 z-10 flex items-end justify-between gap-2">
              <div className="pointer-events-auto min-w-0 rounded-2xl bg-white/95 px-3 py-2 shadow-lift backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{heading === 'to' ? 'To drop-off' : 'To pickup'}</p>
                <p className="truncate text-sm font-bold text-ink">
                  {eta ? `${eta.minutes} min · ${km(eta.km)}` : roughKm != null ? `≈ ${km(roughKm)}` : 'Locating you…'}
                </p>
              </div>
              <a
                href={navigationUrl(next)}
                target="_blank"
                rel="noreferrer"
                className="pointer-events-auto flex h-12 shrink-0 items-center gap-2 rounded-full bg-brand-600 px-4 text-sm font-bold text-white shadow-lift transition active:scale-95"
              >
                <Navigation className="h-4 w-4" />
                Navigate
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <Card padded={false} className="p-4">
          <div className="flex items-start gap-3">
            {parcel ? (
              o.parcelCategory?.image ? (
                <Img src={o.parcelCategory.image} fit="contain" className="h-12 w-12 shrink-0 rounded-2xl bg-orange-50 p-1.5" />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-2xl">📦</span>
              )
            ) : o.store?.logo ? (
              <Img src={o.store.logo} className="h-12 w-12 shrink-0 rounded-2xl border border-line" />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-2xl">{orderEmoji(o, modules)}</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-ink">{parcel ? `${o.parcelCategory?.name || 'Parcel'} delivery` : o.store?.name || 'Store order'}</p>
              <p className="text-sm text-muted">{info.hint}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xl font-extrabold leading-none tracking-tight text-brand-700">{money(o.driverEarning)}</p>
              <p className="mt-1 text-[11px] font-medium text-muted">your earning</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {live && <PaymentChip order={o} />}
            {o.distanceKm != null && <MetaChip icon={<Route />}>{km(o.distanceKm)} trip</MetaChip>}
            {!parcel && items > 0 && <MetaChip icon={<ShoppingBag />}>{plural(items, 'item')}</MetaChip>}
            {o.scheduledAt && <MetaChip icon={<CalendarClock />}>Scheduled · {dateTime(o.scheduledAt)}</MetaChip>}
          </div>
          {assigned && phase !== 'canceled' && <RiderStepper order={o} className="mt-4 border-t border-line pt-4" />}
        </Card>

        <PhaseBanner order={o} phase={phase} isOnline={isOnline} verification={settings.deliveryVerification} hint={info.hint} />

        <StopCard
          label="Pickup"
          icon={parcel ? <Package /> : <StoreIcon />}
          stop={pickup}
          state={phase === 'delivering' || phase === 'delivered' ? 'done' : phase === 'waiting' || phase === 'ready' ? 'current' : 'idle'}
          contactable={contactable}
          locked={phase === 'available'}
          onChat={chatPickup}
        />
        <StopCard
          label="Drop-off"
          icon={<MapPin />}
          stop={drop}
          state={phase === 'delivering' ? 'current' : phase === 'delivered' ? 'done' : 'idle'}
          contactable={contactable}
          locked={phase === 'available'}
          onChat={chatDropoff}
        />

        <Card padded={false} className="p-4">
          <CardHeader title="Payment" className="mb-3" />
          {live &&
            (cash ? (
              <div className="flex items-center gap-3 rounded-2xl bg-amber-50 p-3.5 ring-1 ring-inset ring-amber-200">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Banknote className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-800">
                    Collect in cash {cash.at === 'pickup' ? 'from the sender at pickup' : parcel ? 'from the receiver' : 'from the customer'}
                  </p>
                  <p className="text-2xl font-extrabold tracking-tight text-amber-900">{money(cash.amount)}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-inset ring-emerald-200">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <BadgeCheck className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-emerald-800">{cashTakenAtPickup(o) ? 'Paid in cash at pickup' : 'Already paid'}</p>
                  <p className="text-xs text-emerald-700">
                    {cashTakenAtPickup(o) ? `You collected ${money(o.total)} from the sender — nothing to collect at drop-off.` : `${paymentLabel(o.paymentMethod)} — nothing to collect.`}
                  </p>
                </div>
              </div>
            ))}
          <KeyValue
            className={live ? 'mt-2' : ''}
            rows={[
              ['Order total', money(o.total)],
              ['Payment method', paymentLabel(o.paymentMethod)],
              ['Delivery earning', money(Math.max(0, (o.driverEarning ?? 0) - o.tip))],
              o.tip > 0 && ['Customer tip', money(o.tip)],
              ['You earn', <span className="font-bold text-brand-700">{money(o.driverEarning)}</span>],
            ]}
          />
        </Card>

        {!parcel && o.items && o.items.length > 0 && (
          <Card padded={false} className="p-4">
            <CardHeader
              title={`Items · ${plural(items, 'item')}`}
              subtitle={phase === 'waiting' || phase === 'ready' ? 'Check everything before you leave the store' : undefined}
              className="mb-1"
            />
            <ul className="divide-y divide-line">
              {o.items.map((it) => {
                const extras = [...it.variation.map((v) => v.option), ...it.addons.map((a) => `+ ${a.name}`)];
                return (
                  <li key={it.id} className="flex items-center gap-3 py-2.5">
                    <Img src={it.image} className="h-12 w-12 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{it.name}</p>
                      {extras.length > 0 && <p className="text-xs text-muted">{extras.join(' · ')}</p>}
                    </div>
                    <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-bold tabular-nums text-ink">×{it.quantity}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {parcel && (
          <Card padded={false} className="p-4">
            <CardHeader title="Parcel details" className="mb-3" />
            <KeyValue
              rows={[
                ['Category', o.parcelCategory?.name || 'Parcel'],
                ['Delivery charge paid by', o.chargePayer === 'receiver' ? 'Receiver' : 'Sender'],
                o.distanceKm != null && ['Distance', km(o.distanceKm)],
              ]}
            />
            {o.note && (
              <div className="mt-3 rounded-2xl bg-amber-50/70 p-3.5 ring-1 ring-inset ring-amber-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Instructions</p>
                <p className="mt-1 whitespace-pre-line text-sm text-amber-950">{o.note}</p>
              </div>
            )}
          </Card>
        )}

        {!parcel && o.note && (
          <Card padded={false} className="flex gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <StickyNote className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Note from the customer</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-slate-700">{o.note}</p>
            </div>
          </Card>
        )}

        <details className="group rounded-2xl border border-line bg-white shadow-soft">
          <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4 text-base font-bold text-ink [&::-webkit-details-marker]:hidden">
            Order timeline
            <ChevronDown className="h-5 w-5 text-muted transition group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4">
            <OrderTimeline order={o} />
          </div>
        </details>
      </div>

      {bar && (
        <>
          <div className="h-24" aria-hidden />
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mx-auto w-full max-w-md border-t border-line bg-white/95 px-4 pb-3 pt-2.5 shadow-[0_-8px_24px_-12px_rgba(15,23,42,.18)] backdrop-blur">
            {bar}
          </div>
        </>
      )}
      {delivery.ui}
    </div>
  );
}

function BarHint({ icon, children, className }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <p className={cn('mb-2 flex items-start gap-1.5 text-xs font-semibold leading-snug [&_svg]:mt-px [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0', className)}>
      {icon}
      <span>{children}</span>
    </p>
  );
}

const BANNER_TONE: Partial<Record<Tone, string>> = {
  amber: 'bg-amber-50 text-amber-900 ring-amber-200 [&_.ico]:bg-amber-100 [&_.ico]:text-amber-700',
  violet: 'bg-violet-50 text-violet-900 ring-violet-200 [&_.ico]:bg-violet-100 [&_.ico]:text-violet-700',
  sky: 'bg-sky-50 text-sky-900 ring-sky-200 [&_.ico]:bg-sky-100 [&_.ico]:text-sky-700',
  orange: 'bg-orange-50 text-orange-900 ring-orange-200 [&_.ico]:bg-orange-100 [&_.ico]:text-orange-700',
  green: 'bg-emerald-50 text-emerald-900 ring-emerald-200 [&_.ico]:bg-emerald-100 [&_.ico]:text-emerald-700',
  red: 'bg-rose-50 text-rose-900 ring-rose-200 [&_.ico]:bg-rose-100 [&_.ico]:text-rose-700',
};

function Banner({ tone, icon, title, text }: { tone: Tone; icon: ReactNode; title: ReactNode; text?: ReactNode }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl p-3.5 ring-1 ring-inset', BANNER_TONE[tone])}>
      <span className="ico flex h-10 w-10 shrink-0 items-center justify-center rounded-xl [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-bold">{title}</p>
        {text && <p className="mt-0.5 text-[13px] leading-snug opacity-80">{text}</p>}
      </div>
    </div>
  );
}

function PhaseBanner({ order: o, phase, isOnline, verification, hint }: { order: DriverOrder; phase: RiderPhase; isOnline: boolean; verification: boolean; hint: string }) {
  const parcel = o.orderType === 'parcel';
  const drop = dropoffStop(o);
  switch (phase) {
    case 'available':
      return isOnline ? null : <Banner tone="amber" icon={<Power />} title="You're offline" text="Go online to accept this order." />;
    case 'waiting':
      return (
        <Banner
          tone="violet"
          icon={<Hourglass />}
          title={hint}
          text={parcel ? 'You can pick it up as soon as it is confirmed.' : "Head to the store now — you can confirm pickup as soon as it's marked ready. We'll notify you."}
        />
      );
    case 'ready':
      return parcel ? (
        <Banner tone="sky" icon={<Package />} title="Collect the parcel" text="Meet the sender, check the parcel matches the details below, then confirm pickup." />
      ) : (
        <Banner tone="sky" icon={<PackageCheck />} title="Order is packed and ready" text="Collect it at the counter, check the items and confirm pickup." />
      );
    case 'delivering':
      return (
        <Banner
          tone="orange"
          icon={<Navigation />}
          title={`Deliver to ${drop?.name || 'the customer'}`}
          text={verification ? 'Ask for the 4-digit delivery code when you hand over the order.' : 'Hand over the order and mark it as delivered.'}
        />
      );
    case 'delivered':
      return (
        <Banner
          tone="green"
          icon={<CircleCheckBig />}
          title={`Delivered${o.deliveredAt ? ` ${timeAgo(o.deliveredAt)}` : ''}`}
          text={`You earned ${money(o.driverEarning)} on this order.`}
        />
      );
    case 'canceled':
      return <Banner tone="red" icon={<CircleX />} title={o.status === 'failed' ? 'This order failed' : 'This order was canceled'} text={o.cancelReason || 'No further action is needed.'} />;
  }
}

function RiderStepper({ order: o, className }: { order: DriverOrder; className?: string }) {
  const steps =
    o.orderType === 'parcel'
      ? [
          { key: 'accepted', label: 'Accepted', at: o.dmAcceptedAt },
          { key: 'picked', label: 'Picked up', at: o.pickedUpAt },
          { key: 'delivered', label: 'Delivered', at: o.deliveredAt },
        ]
      : [
          { key: 'accepted', label: 'Accepted', at: o.dmAcceptedAt },
          { key: 'ready', label: 'Ready', at: o.handoverAt },
          { key: 'picked', label: 'Picked up', at: o.pickedUpAt },
          { key: 'delivered', label: 'Delivered', at: o.deliveredAt },
        ];
  const current = steps.findIndex((s) => !s.at);
  return (
    <ol className={cn('flex items-start', className)} aria-label="Delivery progress">
      {steps.map((s, i) => {
        const done = !!s.at;
        const isCurrent = i === current;
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span aria-hidden className={cn('absolute right-1/2 top-[13px] h-0.5 w-full', done ? 'bg-brand-500' : 'bg-slate-200')} />}
            <span
              className={cn(
                'relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2',
                done ? 'border-brand-500 bg-brand-500 text-white' : isCurrent ? 'border-brand-500 bg-white' : 'border-slate-200 bg-white text-slate-300',
              )}
            >
              {done ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : isCurrent ? (
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-500" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              )}
            </span>
            <span className={cn('mt-1.5 text-[11px] font-semibold leading-tight', done || isCurrent ? 'text-ink' : 'text-slate-400')}>{s.label}</span>
            <span className="h-3.5 text-[10px] leading-tight text-muted">{s.at ? timeOnly(s.at) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

const ACTION_BTN =
  'flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-2 text-[13px] font-semibold text-ink transition hover:bg-slate-50 active:scale-[0.98] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-brand-600';

function StopCard({
  label,
  icon,
  stop,
  state,
  contactable,
  locked,
  onChat,
}: {
  label: string;
  icon: ReactNode;
  stop: Stop | null;
  state: 'idle' | 'current' | 'done';
  contactable: boolean;
  locked?: boolean;
  onChat?: () => void;
}) {
  if (!stop) return null;
  const cols = contactable ? (onChat ? 'grid-cols-3' : 'grid-cols-2') : 'grid-cols-1';
  return (
    <Card padded={false} className={cn('p-4', state === 'current' && 'border-brand-300! ring-4 ring-brand-500/10')}>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-5 [&_svg]:w-5',
            state === 'current' ? 'bg-brand-600 text-white' : state === 'done' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600',
          )}
        >
          {state === 'done' ? <Check /> : icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
            {state === 'done' && <span className="text-[11px] font-semibold text-emerald-600">Done</span>}
            {state === 'current' && <span className="text-[11px] font-semibold text-brand-700">Next stop</span>}
          </div>
          <p className="mt-0.5 font-semibold text-ink">{stop.name}</p>
          <p className="text-sm leading-snug text-muted">{stop.address}</p>
          {stop.details && <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{stop.details}</p>}
        </div>
      </div>
      <div className={cn('mt-3.5 grid gap-2', cols)}>
        <a href={navigationUrl(stop)} target="_blank" rel="noreferrer" className={ACTION_BTN}>
          <Navigation />
          Navigate
        </a>
        {contactable &&
          (stop.phone ? (
            <a href={`tel:${stop.phone}`} className={ACTION_BTN}>
              <Phone />
              Call
            </a>
          ) : (
            <span className={cn(ACTION_BTN, 'cursor-not-allowed opacity-50')}>
              <Phone />
              No phone
            </span>
          ))}
        {contactable && onChat && (
          <button type="button" onClick={onChat} className={ACTION_BTN}>
            <MessageCircle />
            Chat
          </button>
        )}
      </div>
      {locked && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted">
          <Lock className="h-3.5 w-3.5" /> Call and chat unlock after you accept.
        </p>
      )}
    </Card>
  );
}

function Unavailable() {
  return (
    <Card padded={false} className="mt-2">
      <EmptyState
        icon={<PackageX />}
        title="This order isn't available"
        description="It may have been accepted by another rider or canceled."
        action={
          <LinkButton to="/driver" size="lg">
            Back to home
          </LinkButton>
        }
      />
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <div>
      <div className="-mx-4 -mt-4">
        <Skeleton className="h-14 rounded-none!" />
        <Skeleton className="mt-px h-60 rounded-none!" />
      </div>
      <div className="mt-4 space-y-3">
        <Skeleton className="h-40 rounded-2xl!" />
        <Skeleton className="h-36 rounded-2xl!" />
        <Skeleton className="h-36 rounded-2xl!" />
      </div>
    </div>
  );
}
