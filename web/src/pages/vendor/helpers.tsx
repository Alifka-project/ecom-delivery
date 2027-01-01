import type { ReactNode } from 'react';
import { Bike, CalendarClock, ShoppingBag } from 'lucide-react';
import dayjs from 'dayjs';
import { Badge } from '@/components/ui';
import { useAppConfig } from '@/hooks/useConfig';
import { cn } from '@/lib/cn';
import { money, PAYMENT_STATUS_TONE, paymentLabel } from '@/lib/format';
import type { ModuleType, Order, PrivateStore } from '@/lib/types';
import { useAuth } from '@/store/auth';
import type { VendorCoupon } from './types';

/** The signed-in vendor's store (RequireVendor guarantees it exists inside the seller center). */
export function useVendorStore(): PrivateStore {
  return useAuth((s) => s.store) as PrivateStore;
}

/** Business module type of the store (food, grocery, pharmacy, ecommerce …). */
export function useStoreModule() {
  const store = useVendorStore();
  const { modules } = useAppConfig();
  const mod = modules.find((m) => m.id === store?.moduleId);
  const type: ModuleType = (store?.module?.type || mod?.type || 'grocery') as ModuleType;
  return { type, module: mod, emoji: mod?.icon || '🏪', name: store?.module?.name || mod?.name || '' };
}

export const itemCount = (o: Pick<Order, 'items'>) => (o.items || []).reduce((s, l) => s + l.quantity, 0);

export const isScheduled = (o: Pick<Order, 'scheduledAt'>) => !!o.scheduledAt;

export function OrderTypeBadge({ order, className }: { order: Pick<Order, 'orderType' | 'scheduledAt'>; className?: string }) {
  const takeaway = order.orderType === 'takeaway';
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <Badge tone={takeaway ? 'violet' : 'sky'}>
        {takeaway ? <ShoppingBag className="h-3 w-3" /> : <Bike className="h-3 w-3" />}
        {takeaway ? 'Takeaway' : 'Delivery'}
      </Badge>
      {order.scheduledAt && (
        <Badge tone="orange">
          <CalendarClock className="h-3 w-3" />
          <span className="sr-only">Scheduled for </span>
          {dayjs(order.scheduledAt).format('MMM D, h:mm A')}
        </Badge>
      )}
    </span>
  );
}

export function PaymentInfo({ order, className, compact }: { order: Pick<Order, 'paymentMethod' | 'paymentStatus'>; className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      {!compact && <span className="text-xs text-muted">{paymentLabel(order.paymentMethod)}</span>}
      <Badge tone={PAYMENT_STATUS_TONE[order.paymentStatus] || 'gray'} className="capitalize">
        {compact ? `${order.paymentMethod === 'cod' ? 'COD' : paymentLabel(order.paymentMethod)} · ${order.paymentStatus}` : order.paymentStatus}
      </Badge>
    </span>
  );
}

export function couponSummary(c: Pick<VendorCoupon, 'type' | 'discount' | 'maxDiscount'>) {
  if (c.type === 'free_delivery') return 'Free delivery';
  if (c.type === 'percent') return `${c.discount}% off${c.maxDiscount ? ` · up to ${money(c.maxDiscount)}` : ''}`;
  return `${money(c.discount)} off`;
}

export type CouponState = 'active' | 'scheduled' | 'expired' | 'paused' | 'used_up';

export function couponState(c: VendorCoupon, now = Date.now()): CouponState {
  if (c.totalLimit && c.usedCount >= c.totalLimit) return 'used_up';
  if (new Date(c.expireAt).getTime() < now) return 'expired';
  if (!c.status) return 'paused';
  if (new Date(c.startAt).getTime() > now) return 'scheduled';
  return 'active';
}

export const COUPON_STATE: Record<CouponState, { label: string; tone: 'green' | 'blue' | 'gray' | 'amber' | 'red' }> = {
  active: { label: 'Active', tone: 'green' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  expired: { label: 'Expired', tone: 'gray' },
  paused: { label: 'Paused', tone: 'amber' },
  used_up: { label: 'Limit reached', tone: 'red' },
};

/** "07:00" → "7:00 AM" */
export function hhmmLabel(v?: string | null) {
  if (!v) return '';
  const [h, m] = v.split(':').map(Number);
  if (!Number.isFinite(h)) return v;
  return dayjs().hour(h).minute(m || 0).format('h:mm A');
}

/** Small "label: value" stack used inside cards. */
export function InfoRow({ icon, label, children, className }: { icon?: ReactNode; label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-3', className)}>
      {icon && <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">{label}</p>
        <div className="mt-0.5 text-sm font-medium text-ink">{children}</div>
      </div>
    </div>
  );
}

/** Parses a numeric text field; returns undefined for empty input and NaN for garbage. */
export function parseNum(v: string): number | undefined {
  const t = v.trim();
  if (!t) return undefined;
  return Number(t);
}

export const VENDOR_ORDER_PATH = (id: number) => `/vendor/orders/${id}`;
