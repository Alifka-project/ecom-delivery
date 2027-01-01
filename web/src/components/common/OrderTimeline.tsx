import { Check, CircleX, Clock } from 'lucide-react';
import { cn } from '@/lib/cn';
import { timeOnly } from '@/lib/format';
import type { Order } from '@/lib/types';

interface Step {
  key: string;
  label: string;
  at: string | null;
  hint?: string;
}

export function orderSteps(o: Order): Step[] {
  if (o.orderType === 'parcel') {
    return [
      { key: 'pending', label: 'Request placed', at: o.createdAt },
      { key: 'confirmed', label: 'Rider assigned', at: o.dmAcceptedAt || o.confirmedAt },
      { key: 'picked_up', label: 'Parcel picked up', at: o.pickedUpAt },
      { key: 'delivered', label: 'Delivered', at: o.deliveredAt },
    ];
  }
  if (o.orderType === 'takeaway') {
    return [
      { key: 'pending', label: 'Order placed', at: o.createdAt },
      { key: 'confirmed', label: 'Confirmed', at: o.confirmedAt },
      { key: 'processing', label: 'Preparing', at: o.processingAt, hint: o.processingTime ? `~${o.processingTime} min` : undefined },
      { key: 'handover', label: 'Ready for pickup', at: o.handoverAt },
      { key: 'delivered', label: 'Collected', at: o.deliveredAt },
    ];
  }
  return [
    { key: 'pending', label: 'Order placed', at: o.createdAt },
    { key: 'confirmed', label: 'Confirmed', at: o.confirmedAt },
    { key: 'processing', label: 'Preparing', at: o.processingAt, hint: o.processingTime ? `~${o.processingTime} min` : undefined },
    { key: 'handover', label: 'Ready for pickup', at: o.handoverAt },
    { key: 'picked_up', label: 'On the way', at: o.pickedUpAt },
    { key: 'delivered', label: 'Delivered', at: o.deliveredAt },
  ];
}

/** Vertical progress of an order. Shows a final red step when canceled/failed. */
export function OrderTimeline({ order, className }: { order: Order; className?: string }) {
  const steps = orderSteps(order);
  const ended = order.status === 'canceled' || order.status === 'failed';
  const delivered = ['delivered', 'refund_requested', 'refunded'].includes(order.status);
  const reachedIdx = delivered ? steps.length - 1 : steps.reduce((acc, s, i) => (s.at ? i : acc), 0);
  return (
    <ol className={cn('relative space-y-0', className)}>
      {steps.map((s, i) => {
        const done = i <= reachedIdx && !!(s.at || delivered);
        const current = !ended && !delivered && i === reachedIdx + 1;
        const last = i === steps.length - 1 && !ended;
        return (
          <li key={s.key} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!last && <span className={cn('absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5', i < reachedIdx ? 'bg-brand-500' : 'bg-slate-200')} />}
            <span
              className={cn(
                'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
                done ? 'border-brand-500 bg-brand-500 text-white' : current ? 'border-brand-500 bg-white text-brand-600' : 'border-slate-200 bg-white text-slate-300',
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : current ? <Clock className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-sm font-semibold', done || current ? 'text-ink' : 'text-slate-400')}>{s.label}</p>
              <p className="text-xs text-muted">
                {s.at ? timeOnly(s.at) : current ? 'In progress' : ''}
                {s.hint && (done || current) ? ` · ${s.hint}` : ''}
              </p>
            </div>
          </li>
        );
      })}
      {ended && (
        <li className="relative flex gap-3.5">
          <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white">
            <CircleX className="h-4 w-4" />
          </span>
          <div className="pt-0.5">
            <p className="text-sm font-semibold text-rose-700">{order.status === 'failed' ? 'Payment failed' : 'Canceled'}</p>
            <p className="text-xs text-muted">
              {order.canceledAt ? timeOnly(order.canceledAt) : ''}
              {order.cancelReason ? ` · ${order.cancelReason}` : ''}
            </p>
          </div>
        </li>
      )}
    </ol>
  );
}
