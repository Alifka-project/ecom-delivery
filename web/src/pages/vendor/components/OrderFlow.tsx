import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChefHat, KeyRound, PackageCheck, Timer, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Chip, confirm, Field, Input, Modal, prompt, type ButtonSize, type ButtonVariant } from '@/components/ui';
import { useSettings } from '@/hooks/useConfig';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { invalidateOrderData } from '@/lib/queryClient';
import type { Order } from '@/lib/types';
import type { StatusBody } from '../types';

export type OrderActionKey = 'accept' | 'reject' | 'prepare' | 'ready' | 'complete';

export interface OrderActionDef {
  key: OrderActionKey;
  label: string;
  variant: ButtonVariant;
  icon: ReactNode;
}

/** Store-side transitions allowed by storeUpdateStatus() (server/src/lib/orderFlow.ts). */
export function availableActions(o: Pick<Order, 'status' | 'orderType'>): OrderActionDef[] {
  const reject: OrderActionDef = { key: 'reject', label: o.status === 'pending' ? 'Reject' : 'Cancel order', variant: 'danger-soft', icon: <X className="h-4 w-4" /> };
  switch (o.status) {
    case 'pending':
      return [{ key: 'accept', label: 'Accept', variant: 'primary', icon: <Check className="h-4 w-4" /> }, reject];
    case 'confirmed':
      return [
        { key: 'prepare', label: 'Start preparing', variant: 'primary', icon: <ChefHat className="h-4 w-4" /> },
        { key: 'ready', label: 'Mark ready', variant: 'outline', icon: <PackageCheck className="h-4 w-4" /> },
        reject,
      ];
    case 'processing':
      return [{ key: 'ready', label: 'Mark ready for pickup', variant: 'primary', icon: <PackageCheck className="h-4 w-4" /> }, reject];
    case 'handover':
      return o.orderType === 'takeaway' ? [{ key: 'complete', label: 'Complete order', variant: 'primary', icon: <KeyRound className="h-4 w-4" /> }] : [];
    default:
      return [];
  }
}

/** One-line explanation of what happens next (shown when there is no store action). */
export function waitingHint(o: Pick<Order, 'status' | 'orderType' | 'deliveryManId'>) {
  if (o.status === 'handover') return o.orderType === 'takeaway' ? 'Waiting for the customer' : o.deliveryManId ? 'Rider is coming to pick up' : 'Waiting for a rider';
  if (o.status === 'picked_up') return 'On the way to the customer';
  return null;
}

/**
 * Store order actions with their dialogs (reject reason, processing time, takeaway code).
 * Render `element` once in the page that uses the hook.
 */
export function useOrderFlow() {
  const settings = useSettings();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<{ id: number; key: OrderActionKey } | null>(null);
  const [prepFor, setPrepFor] = useState<Order | null>(null);
  const [completeFor, setCompleteFor] = useState<Order | null>(null);

  const send = async (o: Order, key: OrderActionKey, body: StatusBody, success: string) => {
    setBusy({ id: o.id, key });
    try {
      const updated = await api.post<Order>(`/vendor/orders/${o.id}/status`, body);
      qc.setQueryData(['vendor', 'order', o.id], updated);
      toast.success(success);
      void invalidateOrderData();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      // the order may have changed meanwhile (e.g. canceled by the customer) — show its real state
      void invalidateOrderData();
      return false;
    } finally {
      setBusy(null);
    }
  };

  const act = async (o: Order, key: OrderActionKey) => {
    switch (key) {
      case 'accept':
        await send(o, key, { status: 'confirmed' }, `Order #${o.code} accepted`);
        return;
      case 'reject': {
        const isNew = o.status === 'pending';
        const reasons = [...(settings.storeCancellationReasons?.length ? settings.storeCancellationReasons : [])];
        if (!reasons.some((r) => r.toLowerCase() === 'other')) reasons.push('Other');
        const reason = await prompt({
          title: isNew ? `Reject order #${o.code}?` : `Cancel order #${o.code}?`,
          message:
            o.paymentStatus === 'paid'
              ? 'The customer will be notified and the amount refunded to their wallet.'
              : 'The customer will be notified right away.',
          inputLabel: 'Reason',
          options: reasons,
          placeholder: 'Tell the customer why…',
          required: true,
          tone: 'danger',
          confirmText: isNew ? 'Reject order' : 'Cancel order',
          cancelText: 'Keep order',
        });
        if (!reason) return;
        await send(o, key, { status: 'canceled', reason: reason.slice(0, 200) }, `Order #${o.code} ${isNew ? 'rejected' : 'canceled'}`);
        return;
      }
      case 'prepare':
        setPrepFor(o);
        return;
      case 'ready':
        await send(
          o,
          key,
          { status: 'handover' },
          o.orderType === 'takeaway' ? `Order #${o.code} is ready — the customer has been notified` : `Order #${o.code} is ready for the rider`,
        );
        return;
      case 'complete':
        if (!settings.deliveryVerification) {
          const ok = await confirm({ title: `Complete order #${o.code}?`, message: 'Confirm that the customer has collected the order.', confirmText: 'Mark as collected' });
          if (ok) await send(o, key, { status: 'delivered' }, `Order #${o.code} completed`);
          return;
        }
        setCompleteFor(o);
        return;
    }
  };

  const element = (
    <>
      <PrepareModal
        order={prepFor}
        busy={!!prepFor && busy?.id === prepFor.id}
        onClose={() => setPrepFor(null)}
        onSubmit={async (minutes) => {
          if (!prepFor) return;
          const ok = await send(prepFor, 'prepare', { status: 'processing', processingTime: minutes }, `Preparing order #${prepFor.code} — ready in ~${minutes} min`);
          if (ok) setPrepFor(null);
        }}
      />
      <CompleteModal
        order={completeFor}
        busy={!!completeFor && busy?.id === completeFor.id}
        onClose={() => setCompleteFor(null)}
        onSubmit={async (otp) => {
          if (!completeFor) return;
          const ok = await send(completeFor, 'complete', { status: 'delivered', otp }, `Order #${completeFor.code} completed`);
          if (ok) setCompleteFor(null);
        }}
      />
    </>
  );

  return { act, busy, element };
}

export type OrderFlow = ReturnType<typeof useOrderFlow>;

/** Action buttons for one order. `compact` shows only the main step (+ reject for new orders). */
export function OrderQuickActions({
  order,
  flow,
  compact,
  size = 'sm',
  className,
  full,
}: {
  order: Order;
  flow: OrderFlow;
  compact?: boolean;
  size?: ButtonSize;
  className?: string;
  full?: boolean;
}) {
  let actions = availableActions(order);
  if (compact) actions = order.status === 'pending' ? actions : actions.slice(0, 1);
  if (!actions.length) {
    const hint = compact ? waitingHint(order) : null;
    return hint ? <span className={cn('text-xs font-medium text-muted', className)}>{hint}</span> : null;
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} onClick={(e) => e.stopPropagation()}>
      {actions.map((a) => (
        <Button
          key={a.key}
          size={size}
          variant={a.variant}
          leftIcon={a.icon}
          full={full}
          className={full ? 'flex-1' : undefined}
          loading={flow.busy?.id === order.id && flow.busy.key === a.key}
          disabled={!!flow.busy && flow.busy.id === order.id}
          onClick={() => flow.act(order, a.key)}
        >
          {compact && a.key === 'ready' ? 'Mark ready' : compact && a.key === 'complete' ? 'Complete' : a.label}
        </Button>
      ))}
    </div>
  );
}

const PREP_PRESETS = [5, 10, 15, 20, 30, 45, 60];

function PrepareModal({ order, busy, onClose, onSubmit }: { order: Order | null; busy: boolean; onClose: () => void; onSubmit: (minutes: number) => void }) {
  const [minutes, setMinutes] = useState('15');
  useEffect(() => {
    if (order) setMinutes('15');
  }, [order]);
  const n = Number(minutes);
  const valid = Number.isInteger(n) && n >= 1 && n <= 240;
  return (
    <Modal
      open={!!order}
      onClose={onClose}
      size="sm"
      title={order ? `Start preparing #${order.code}` : ''}
      description="Let the customer know when the order will be ready."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<ChefHat className="h-4 w-4" />} disabled={!valid} loading={busy} onClick={() => onSubmit(n)}>
            Start preparing
          </Button>
        </>
      }
    >
      <div className="space-y-4 pt-1">
        <div className="flex flex-wrap gap-2">
          {PREP_PRESETS.map((p) => (
            <Chip key={p} active={n === p} onClick={() => setMinutes(String(p))}>
              {p} min
            </Chip>
          ))}
        </div>
        <Field label="Processing time" hint="Between 1 and 240 minutes" error={minutes && !valid ? 'Enter a whole number between 1 and 240' : undefined}>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            icon={<Timer />}
            suffix="min"
            onKeyDown={(e) => e.key === 'Enter' && valid && onSubmit(n)}
          />
        </Field>
      </div>
    </Modal>
  );
}

function CompleteModal({ order, busy, onClose, onSubmit }: { order: Order | null; busy: boolean; onClose: () => void; onSubmit: (otp: string) => void }) {
  const [otp, setOtp] = useState('');
  useEffect(() => {
    if (order) setOtp('');
  }, [order]);
  const valid = /^\d{4}$/.test(otp);
  return (
    <Modal
      open={!!order}
      onClose={onClose}
      size="sm"
      title={order ? `Complete order #${order.code}` : ''}
      description="Ask the customer for the 4-digit code shown in their app."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<Check className="h-4 w-4" />} disabled={!valid} loading={busy} onClick={() => onSubmit(otp)}>
            Confirm pickup
          </Button>
        </>
      }
    >
      <div className="pt-2">
        <label className="sr-only" htmlFor="pickup-code">
          Pickup code
        </label>
        <input
          id="pickup-code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
          onKeyDown={(e) => e.key === 'Enter' && valid && onSubmit(otp)}
          placeholder="••••"
          className="h-16 w-full rounded-2xl border border-line bg-white text-center text-3xl font-bold tracking-[0.6em] text-ink placeholder:text-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
        />
        <p className="mt-3 text-center text-xs text-muted">The order is marked as collected and your earnings are added to your wallet.</p>
      </div>
    </Modal>
  );
}
