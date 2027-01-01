import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Banknote, BadgeCheck, Check, CircleCheckBig, LoaderCircle, MapPin, Navigation, PackageCheck, ShoppingBag, X } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { km, money, plural, timeAgo, type Tone } from '@/lib/format';
import { navigationUrl } from '@/lib/geo';
import { useAppConfig } from '@/hooks/useConfig';
import { Badge, Button, buttonClass, confirm, LinkButton, Modal } from '@/components/ui';
import { useOnlineToggle } from './hooks';
import {
  areaOf,
  cashTakenAtPickup,
  cashToCollect,
  driverKeys,
  dropoffStop,
  itemCount,
  orderEmoji,
  phaseInfo,
  pickupStop,
  riderPhase,
  streetOf,
  type DriverOrder,
  type RiderPhase,
} from './lib';

// ---------------------------------------------------------------- small building blocks

export function ScreenTitle({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[22px] font-extrabold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function SectionHeader({ title, count, action, className }: { title: ReactNode; count?: number; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-2.5 flex min-h-9 items-center gap-2', className)}>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      {!!count && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white">{count}</span>}
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

const TONE_BG: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  violet: 'bg-violet-50 text-violet-600',
  sky: 'bg-sky-50 text-sky-600',
  orange: 'bg-orange-50 text-orange-600',
};

export function StatTile({ icon, label, value, hint, tone = 'green', to }: { icon: ReactNode; label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: Tone; to?: string }) {
  const body = (
    <>
      <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]', TONE_BG[tone])}>{icon}</span>
      <p className="mt-3 truncate text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 truncate text-xl font-extrabold tracking-tight text-ink">{value}</p>
      {hint && <p className="truncate text-[11px] text-muted">{hint}</p>}
    </>
  );
  const cls = 'block min-w-0 rounded-2xl border border-line bg-white p-3.5 shadow-soft';
  return to ? (
    <Link to={to} className={cn(cls, 'transition active:scale-[0.98]')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

// Colours live in one place: clsx doesn't dedupe, and Tailwind orders same-property utilities alphabetically.
const CHIP_TONE = {
  gray: 'bg-slate-100 text-slate-700',
  amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  violet: 'bg-violet-50 text-violet-700',
} as const;

export function MetaChip({ icon, children, tone = 'gray', className }: { icon?: ReactNode; children: ReactNode; tone?: keyof typeof CHIP_TONE; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold [&_svg]:h-3.5 [&_svg]:w-3.5', CHIP_TONE[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

/** "Collect $12.00 cash" for unpaid cash orders, otherwise "Prepaid". For live orders only. */
export function PaymentChip({ order }: { order: DriverOrder }) {
  const cash = cashToCollect(order);
  if (cash) {
    return (
      <MetaChip icon={<Banknote />} tone="amber">
        Collect {money(cash.amount)} cash{order.orderType === 'parcel' ? (cash.at === 'pickup' ? ' at pickup' : ' at drop-off') : ''}
      </MetaChip>
    );
  }
  return (
    <MetaChip icon={<BadgeCheck />} tone="green">
      {cashTakenAtPickup(order) ? 'Cash collected at pickup' : 'Prepaid'}
    </MetaChip>
  );
}

export function PhaseBadge({ order, phase, now }: { order: DriverOrder; phase: RiderPhase; now?: number }) {
  const info = phaseInfo(order, phase, now);
  return (
    <Badge tone={info.tone} dot>
      {info.label}
    </Badge>
  );
}

// ---------------------------------------------------------------- online switch

export function OnlinePill() {
  const { isOnline, toggle, pending } = useOnlineToggle();
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={isOnline}
      aria-label={isOnline ? 'You are online. Tap to go offline' : 'You are offline. Tap to go online'}
      className={cn(
        'inline-flex h-11 shrink-0 items-center gap-2 rounded-full pl-2 pr-3.5 text-[13px] font-bold ring-1 ring-inset transition active:scale-95 disabled:opacity-70',
        isOnline ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200',
      )}
    >
      <span className={cn('relative flex h-7 w-12 items-center rounded-full p-0.5 transition-colors', isOnline ? 'bg-emerald-500' : 'bg-slate-300')}>
        <span className={cn('flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-transform', isOnline && 'translate-x-5')}>
          {pending && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-slate-500" />}
        </span>
      </span>
      {isOnline ? 'Online' : 'Offline'}
    </button>
  );
}

// ---------------------------------------------------------------- route summary

interface RoutePoint {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
}

/** Pickup → drop-off summary with a dashed connector. */
export function RouteStops({ pickup, dropoff, active, className }: { pickup: RoutePoint | null; dropoff: RoutePoint | null; active?: 'pickup' | 'dropoff'; className?: string }) {
  return (
    <ol className={cn('relative space-y-3', className)}>
      <li className="relative flex gap-3">
        {/* connector: from below this dot to the top of the next one (space-y-3 gap + dot offset) */}
        <span aria-hidden className="absolute -bottom-[14px] left-[9px] top-[22px] border-l-2 border-dashed border-slate-300" />
        <span
          className={cn(
            'relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 bg-white',
            active === 'pickup' ? 'border-brand-600' : 'border-slate-800',
          )}
        >
          <span className={cn('h-2 w-2 rounded-full', active === 'pickup' ? 'bg-brand-600' : 'bg-slate-800')} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted">
            Pickup{pickup?.meta ? <span className="normal-case tracking-normal"> · {pickup.meta}</span> : null}
          </p>
          <p className="truncate text-sm font-semibold text-ink">{pickup?.title || 'Pickup point'}</p>
          {pickup?.subtitle && <p className="truncate text-xs text-muted">{pickup.subtitle}</p>}
        </div>
      </li>
      <li className="relative flex gap-3">
        <span className={cn('relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', active === 'dropoff' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-700')}>
          <MapPin className="h-3 w-3" strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted">
            Drop-off{dropoff?.meta ? <span className="normal-case tracking-normal"> · {dropoff.meta}</span> : null}
          </p>
          <p className="truncate text-sm font-semibold text-ink">{dropoff?.title || 'Drop-off point'}</p>
          {dropoff?.subtitle && <p className="truncate text-xs text-muted">{dropoff.subtitle}</p>}
        </div>
      </li>
    </ol>
  );
}

// ---------------------------------------------------------------- order cards

/** A new delivery request on the home screen. */
export function RequestCard({
  order,
  accepting,
  atLimit,
  onAccept,
  onIgnore,
}: {
  order: DriverOrder;
  accepting?: boolean;
  /** The rider already carries the maximum number of orders. */
  atLimit?: boolean;
  onAccept: () => void;
  onIgnore: () => void;
}) {
  const { modules } = useAppConfig();
  const pickup = pickupStop(order);
  const drop = dropoffStop(order);
  const parcel = order.orderType === 'parcel';
  const items = itemCount(order);
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
      <Link to={`/driver/orders/${order.id}`} className="block p-4 pb-3 transition active:bg-slate-50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {parcel ? (
                <Badge tone="orange">📦 Parcel</Badge>
              ) : (
                <Badge tone="gray">
                  {orderEmoji(order, modules)} {order.module?.name || 'Order'}
                </Badge>
              )}
              {order.status === 'handover' && <Badge tone="sky">Ready now</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-muted">
              #{order.code} · {timeAgo(order.createdAt)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xl font-extrabold leading-none tracking-tight text-brand-700">{money(order.driverEarning)}</p>
            <p className="mt-1 text-[11px] font-medium text-muted">you earn</p>
          </div>
        </div>
        <RouteStops
          className="mt-3.5"
          pickup={{
            title: pickup?.name || (parcel ? 'Sender' : 'Store'),
            subtitle: areaOf(pickup?.address),
            meta: order.pickupDistanceKm != null ? `${km(order.pickupDistanceKm)} away` : undefined,
          }}
          dropoff={{
            title: areaOf(drop?.address) || 'Customer',
            subtitle: streetOf(drop?.address),
            meta: order.distanceKm != null ? `${km(order.distanceKm)} trip` : undefined,
          }}
        />
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          <PaymentChip order={order} />
          {parcel && order.parcelCategory && <MetaChip>{order.parcelCategory.name}</MetaChip>}
          {!parcel && items > 0 && <MetaChip icon={<ShoppingBag />}>{plural(items, 'item')}</MetaChip>}
          {order.tip > 0 && <MetaChip tone="violet">+{money(order.tip)} tip</MetaChip>}
        </div>
      </Link>
      <div className="flex gap-2 border-t border-line p-3">
        <Button variant="ghost" size="lg" className="px-4! text-slate-500!" onClick={onIgnore} leftIcon={<X className="h-5 w-5" />}>
          Ignore
        </Button>
        <Button size="lg" className="flex-1" loading={accepting} disabled={atLimit} onClick={onAccept} leftIcon={atLimit ? undefined : <Check className="h-5 w-5" />}>
          {atLimit ? 'Limit reached' : 'Accept'}
        </Button>
      </div>
    </article>
  );
}

/** One of my ongoing deliveries, with its next action. */
export function ActiveOrderCard({
  order,
  now,
  onPickup,
  onDeliver,
  pickupPending,
  deliverPending,
}: {
  order: DriverOrder;
  now: number;
  onPickup: (o: DriverOrder) => void;
  onDeliver: (o: DriverOrder) => void;
  pickupPending?: boolean;
  deliverPending?: boolean;
}) {
  const phase = riderPhase(order, true);
  const info = phaseInfo(order, phase, now);
  const pickup = pickupStop(order);
  const drop = dropoffStop(order);
  const cash = cashToCollect(order);
  const target = phase === 'delivering' ? drop : pickup;
  return (
    <article className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-soft ring-4 ring-brand-500/5">
      <div className="flex items-center gap-2 bg-brand-50/70 px-4 py-2.5">
        <Badge tone={info.tone} dot>
          {info.label}
        </Badge>
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600">{info.hint}</span>
        <span className="shrink-0 text-sm font-extrabold text-brand-700">{money(order.driverEarning)}</span>
      </div>
      <Link to={`/driver/orders/${order.id}`} className="block p-4 transition active:bg-slate-50">
        <RouteStops
          active={phase === 'delivering' ? 'dropoff' : 'pickup'}
          pickup={{ title: pickup?.name || 'Pickup', subtitle: pickup?.address, meta: phase === 'delivering' ? 'done' : undefined }}
          dropoff={{ title: drop?.name || 'Customer', subtitle: drop?.address }}
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-muted">#{order.code}</span>
          {order.orderType === 'parcel' && <Badge tone="orange">📦 Parcel</Badge>}
          {cash && <PaymentChip order={order} />}
        </div>
      </Link>
      <div className="flex gap-2 border-t border-line p-3">
        {phase === 'waiting' ? (
          <>
            <LinkButton to={`/driver/orders/${order.id}`} variant="outline" size="lg" className="px-4!">
              Details
            </LinkButton>
            {pickup && (
              <a href={navigationUrl(pickup)} target="_blank" rel="noreferrer" className={buttonClass('primary', 'lg', false, 'flex-1')}>
                <Navigation className="h-5 w-5" />
                Head to pickup
              </a>
            )}
          </>
        ) : (
          <>
            {target && (
              <a href={navigationUrl(target)} target="_blank" rel="noreferrer" aria-label="Open navigation" className={buttonClass('outline', 'icon-lg')}>
                <Navigation className="h-5 w-5" />
              </a>
            )}
            {phase === 'ready' && (
              <Button size="lg" className="flex-1" loading={pickupPending} onClick={() => onPickup(order)} leftIcon={<PackageCheck className="h-5 w-5" />}>
                Confirm pickup
              </Button>
            )}
            {phase === 'delivering' && (
              <Button size="lg" className="flex-1" loading={deliverPending} onClick={() => onDeliver(order)} leftIcon={<CircleCheckBig className="h-5 w-5" />}>
                Deliver
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- delivery (OTP) flow

export function OtpInput({ value, onChange, length = 4, invalid, autoFocus }: { value: string; onChange: (v: string) => void; length?: number; invalid?: boolean; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  return (
    <div className="relative mx-auto flex w-fit gap-3" onClick={() => ref.current?.focus()}>
      {Array.from({ length }).map((_, i) => {
        const current = focused && (value.length === i || (i === length - 1 && value.length === length));
        return (
          <div
            key={i}
            className={cn(
              'flex h-16 w-14 items-center justify-center rounded-2xl border-2 text-[26px] font-extrabold tabular-nums text-ink transition',
              invalid
                ? 'border-rose-400 bg-rose-50'
                : current
                  ? 'border-brand-500 bg-white ring-4 ring-brand-500/15'
                  : value[i]
                    ? 'border-slate-300 bg-white'
                    : 'border-line bg-white',
            )}
          >
            {value[i] || (current ? <span className="h-7 w-0.5 animate-pulse rounded bg-brand-500" /> : '')}
          </div>
        );
      })}
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length}
        autoFocus={autoFocus}
        aria-label="Delivery code"
        className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
      />
    </div>
  );
}

interface DeliveredInfo {
  id: number;
  code: string;
  earning: number;
  tip: number;
  cash: number | null;
}

function OtpSheet({
  order,
  pending,
  error,
  onClose,
  onSubmit,
  onEdit,
}: {
  order: DriverOrder | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (otp: string) => void;
  onEdit: () => void;
}) {
  const [code, setCode] = useState('');
  useEffect(() => {
    setCode('');
  }, [order?.id]);
  useEffect(() => {
    if (error) setCode('');
  }, [error]);
  const drop = order ? dropoffStop(order) : null;
  const cash = order ? cashToCollect(order) : null;
  return (
    <Modal
      open={!!order}
      onClose={pending ? () => {} : onClose}
      size="sm"
      title="Enter delivery code"
      description={
        order?.orderType === 'parcel'
          ? 'Ask the receiver for the 4-digit delivery code (the sender can find it in their app).'
          : `Ask ${drop?.name || 'the customer'} for the 4-digit code shown in their app.`
      }
    >
      <form
        className="pb-1 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) onSubmit(code);
        }}
      >
        <OtpInput
          value={code}
          onChange={(v) => {
            setCode(v);
            if (error) onEdit();
          }}
          invalid={!!error}
          autoFocus
        />
        <p className={cn('mt-3 min-h-5 text-center text-sm', error ? 'font-medium text-rose-600' : 'text-muted')}>{error || `Order #${order?.code ?? ''}`}</p>
        {cash && cash.at === 'dropoff' && (
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <Banknote className="h-5 w-5 shrink-0 text-amber-600" />
            <span>
              Collect <b>{money(cash.amount)}</b> in cash before handing over the order.
            </span>
          </div>
        )}
        <Button type="submit" size="lg" full className="mt-4" disabled={code.length < 4} loading={pending} leftIcon={<CircleCheckBig className="h-5 w-5" />}>
          Confirm delivery
        </Button>
      </form>
    </Modal>
  );
}

function DeliveredScreen({ info, onClose }: { info: DeliveredInfo; onClose: () => void }) {
  const navigate = useNavigate();
  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  return createPortal(
    <div className="fixed inset-0 z-[2100] flex animate-fade-in justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label="Order delivered">
      <div className="flex w-full max-w-md animate-slide-up flex-col items-center overflow-y-auto bg-white px-6 pb-safe pt-safe text-center">
        <div className="my-auto w-full py-10">
          <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-brand-200 opacity-60 [animation-iteration-count:3]" />
            <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
              <Check className="h-14 w-14" strokeWidth={3} />
            </span>
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Order delivered!</h2>
          <p className="mt-1 text-sm text-muted">#{info.code} · Great job 🎉</p>
          <div className="mt-7 rounded-3xl bg-brand-50 p-5 ring-1 ring-inset ring-brand-100">
            <p className="text-sm font-semibold text-brand-800">You earned</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight text-brand-700">{money(info.earning)}</p>
            <p className="mt-1.5 text-xs font-medium text-brand-800/70">{info.tip > 0 ? `Includes a ${money(info.tip)} tip · ` : ''}Added to your wallet</p>
          </div>
          {!!info.cash && (
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-50 p-4 text-left text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
              <Banknote className="h-5 w-5 shrink-0 text-amber-600" />
              <span>
                <b>{money(info.cash)}</b> cash collected — it's added to your cash in hand to deposit later.
              </span>
            </div>
          )}
          <div className="mt-8 space-y-2.5">
            <Button size="lg" full onClick={() => go('/driver')}>
              Find new orders
            </Button>
            <Button size="lg" full variant="outline" onClick={() => go('/driver/earnings')}>
              View earnings
            </Button>
            <button type="button" onClick={onClose} className="h-11 w-full text-sm font-semibold text-muted hover:text-ink">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Deliver flow: OTP sheet when delivery verification is on (otherwise a confirm dialog),
 * then a success screen with the earning. Render `ui` once in the page.
 */
export function useDeliveryFlow() {
  const { settings } = useAppConfig();
  const qc = useQueryClient();
  const [target, setTarget] = useState<DriverOrder | null>(null);
  const [done, setDone] = useState<DeliveredInfo | null>(null);
  const m = useMutation({
    mutationFn: ({ order, otp }: { order: DriverOrder; otp?: string }) => api.post(`/driver/orders/${order.id}/deliver`, otp ? { otp } : {}),
    onSuccess: (_d, { order }) => {
      setTarget(null);
      setDone({ id: order.id, code: order.code, earning: order.driverEarning ?? 0, tip: order.tip || 0, cash: cashToCollect(order)?.amount ?? null });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: driverKeys.all }),
  });

  const start = async (order: DriverOrder) => {
    m.reset();
    if (settings.deliveryVerification) {
      setTarget(order);
      return;
    }
    const cash = cashToCollect(order);
    const drop = dropoffStop(order);
    const ok = await confirm({
      title: 'Mark as delivered?',
      message: cash ? `Make sure you've collected ${money(cash.amount)} in cash from ${drop?.name || 'the customer'}.` : `Confirm you've handed the order to ${drop?.name || 'the customer'}.`,
      confirmText: 'Delivered',
    });
    if (ok) m.mutate({ order }, { onError: (e) => toast.error(errorMessage(e)) });
  };

  const ui = (
    <>
      <OtpSheet
        order={target}
        pending={m.isPending}
        error={target && m.error ? errorMessage(m.error) : null}
        onClose={() => setTarget(null)}
        onEdit={() => m.reset()}
        onSubmit={(otp) => target && m.mutate({ order: target, otp })}
      />
      {done && <DeliveredScreen info={done} onClose={() => setDone(null)} />}
    </>
  );
  return { start, ui, pendingId: m.isPending ? m.variables?.order.id : undefined };
}
