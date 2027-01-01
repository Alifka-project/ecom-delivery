import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Bike, MapPin, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { km, statusLabel, VEHICLE_LABEL } from '@/lib/format';
import { invalidateOrderData } from '@/lib/queryClient';
import type { AdminSettings, Order, OrderStatus } from '@/lib/types';
import { Avatar, Badge, Button, confirm, EmptyState, Field, Modal, RadioCards, SearchInput, SegmentedControl, Textarea } from '@/components/ui';
import type { AdminOrderDetail, AvailableDriver } from './types';

// Mirrors ADMIN_FLOW in server/src/lib/orderFlow.ts: target status → statuses it can be set from.
const ADMIN_FLOW: Record<string, OrderStatus[]> = {
  pending: ['awaiting_payment'],
  confirmed: ['pending'],
  processing: ['pending', 'confirmed'],
  handover: ['pending', 'confirmed', 'processing'],
  picked_up: ['confirmed', 'processing', 'handover'],
  delivered: ['confirmed', 'processing', 'handover', 'picked_up'],
  canceled: ['awaiting_payment', 'pending', 'confirmed', 'processing', 'handover', 'picked_up'],
  failed: ['picked_up', 'handover'],
};

const TARGET_HINT: Record<string, string> = {
  pending: 'Payment received — send the order to the store',
  confirmed: 'Confirm on behalf of the store',
  processing: 'The store is preparing the order',
  handover: 'Packed and waiting for the rider',
  picked_up: 'The rider has collected the order',
  delivered: 'Completes the order and settles earnings',
  canceled: 'Stops the order; paid amounts go back to the wallet',
  failed: 'Delivery failed; paid amounts go back to the wallet',
};

export const CLOSED_STATUSES: OrderStatus[] = ['delivered', 'canceled', 'failed', 'refunded', 'refund_requested'];

/** Statuses the admin may move this order to (parcel and takeaway orders skip the steps they don't have). */
export function statusTargets(o: Pick<Order, 'status' | 'orderType'>) {
  return Object.keys(ADMIN_FLOW).filter((to) => {
    if (!ADMIN_FLOW[to].includes(o.status)) return false;
    if (o.orderType === 'takeaway' && to === 'picked_up') return false;
    if (o.orderType === 'parcel' && (to === 'processing' || to === 'handover')) return false;
    return true;
  }) as OrderStatus[];
}

export const canCancel = (o: Pick<Order, 'status'>) => ADMIN_FLOW.canceled.includes(o.status);
export const canAssign = (o: Pick<Order, 'status' | 'orderType'>) => o.orderType !== 'takeaway' && !CLOSED_STATUSES.includes(o.status);

export const ADMIN_CANCEL_REASONS = [
  'Requested by the customer',
  'The store cannot fulfil the order',
  'No rider available',
  'Payment problem',
  'Suspected fraud',
  'Other',
];

// ---------------------------------------------------------------- status override

export function StatusModal({ order, open, onClose }: { order: AdminOrderDetail; open: boolean; onClose: () => void }) {
  const targets = statusTargets(order);
  const [to, setTo] = useState<OrderStatus | null>(null);
  const [reason, setReason] = useState('');
  const needsReason = to === 'canceled' || to === 'failed';
  const noRider = !order.deliveryManId && order.orderType !== 'takeaway' && (to === 'picked_up' || to === 'delivered');

  const save = useMutation({
    mutationFn: () => api.post(`/admin/orders/${order.id}/status`, { status: to, reason: reason.trim().slice(0, 300) || undefined }),
    onSuccess: () => {
      toast.success(`Order #${order.code} marked as ${statusLabel(to!).toLowerCase()}`);
      invalidateOrderData();
      close();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const close = () => {
    setTo(null);
    setReason('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => !save.isPending && close()}
      size="lg"
      title="Change order status"
      description={
        <>
          Currently <span className="font-semibold text-ink">{statusLabel(order.status)}</span>. The customer, store and rider are notified of the change.
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            variant={needsReason ? 'danger' : 'primary'}
            disabled={!to || (needsReason && !reason.trim())}
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            {to ? `Mark as ${statusLabel(to).toLowerCase()}` : 'Update status'}
          </Button>
        </>
      }
    >
      {targets.length === 0 ? (
        <EmptyState title="No status changes available" description="This order is closed and can't be moved to another status." className="py-8" />
      ) : (
        <div className="space-y-4 pt-2">
          <RadioCards
            columns={2}
            value={to}
            onChange={setTo}
            options={targets.map((t) => ({ value: t, label: statusLabel(t), description: TARGET_HINT[t] }))}
          />
          {to === 'delivered' && order.paymentMethod === 'cod' && order.paymentStatus !== 'paid' && (
            <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-sm text-sky-800">Cash on delivery: the order is marked as paid and the cash is added to the rider's cash in hand.</p>
          )}
          {noRider && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              No rider is assigned to this order yet.
            </p>
          )}
          <Field label={needsReason ? 'Reason' : 'Note'} required={needsReason} hint="Saved in the order history and shown to the customer for cancellations.">
            <Textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={needsReason ? 'Why is this order being stopped?' : 'Optional'} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- rider assignment

export function AssignRiderModal({ order, open, onClose }: { order: AdminOrderDetail; open: boolean; onClose: () => void }) {
  const [filter, setFilter] = useState<'online' | 'all'>('online');
  const [search, setSearch] = useState('');
  const settings = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.get<AdminSettings>('/admin/settings'),
    staleTime: 5 * 60_000,
    enabled: open,
  });
  const maxActive = settings.data?.dmMaxActiveOrders;

  const assign = useMutation({
    mutationFn: (d: AvailableDriver) => api.post(`/admin/orders/${order.id}/assign`, { deliveryManId: d.id }),
    onSuccess: (_r, d) => {
      toast.success(`${d.name || 'Rider'} assigned to #${order.code}`);
      invalidateOrderData();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const drivers = order.availableDrivers;
  const onlineCount = drivers.filter((d) => d.isOnline).length;
  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return drivers.filter(
      (d) =>
        (filter === 'all' || d.isOnline) &&
        (!s || [d.name, d.phone, d.vehicleNumber].some((v) => v?.toLowerCase().includes(s))),
    );
  }, [drivers, filter, search]);

  const pick = async (d: AvailableDriver) => {
    if (order.deliveryMan && order.deliveryManId !== d.id) {
      const ok = await confirm({
        title: `Reassign #${order.code}?`,
        message: `${order.deliveryMan.name || 'The current rider'} will be told the order was reassigned to ${d.name || 'another rider'}.`,
        confirmText: 'Reassign',
      });
      if (!ok) return;
    }
    assign.mutate(d);
  };

  return (
    <Modal
      open={open}
      onClose={() => !assign.isPending && onClose()}
      size="lg"
      title={order.deliveryManId ? 'Reassign rider' : 'Assign a rider'}
      description={`Approved riders in ${order.zone?.name || 'this zone'}, sorted by online status and distance to the pickup point.`}
    >
      <div className="space-y-3 pt-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone or plate" className="min-w-0 flex-1" />
          <SegmentedControl
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'online', label: `Online (${onlineCount})` },
              { value: 'all', label: `All (${drivers.length})` },
            ]}
          />
        </div>
        {list.length === 0 ? (
          <EmptyState
            icon={<Bike />}
            title={drivers.length === 0 ? 'No riders in this zone' : filter === 'online' && !search ? 'No riders online right now' : 'No riders match'}
            description={drivers.length === 0 ? 'Approve riders for this zone to assign them orders.' : filter === 'online' ? 'Switch to "All" to assign an offline rider.' : undefined}
            className="py-8"
          />
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {list.map((d) => {
              const current = d.id === order.deliveryManId;
              const full = maxActive !== undefined && d.activeOrders >= maxActive;
              return (
                <li key={d.id} className={cn('flex items-center gap-3 px-3.5 py-3', current && 'bg-brand-50/50')}>
                  <span className="relative shrink-0">
                    <Avatar src={d.avatar} name={d.name} size={42} />
                    <span className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white', d.isOnline ? 'bg-emerald-500' : 'bg-slate-300')} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                      <span className="truncate">{d.name || `Rider #${d.id}`}</span>
                      {current && <Badge tone="green">Current</Badge>}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                      <span>{d.isOnline ? 'Online' : 'Offline'}</span>
                      <span>{VEHICLE_LABEL[d.vehicleType] || d.vehicleType}</span>
                      {d.distanceKm !== null && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {km(d.distanceKm)} to pickup
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {d.rating ? d.rating.toFixed(1) : 'New'}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <Badge tone={full ? 'red' : d.activeOrders ? 'amber' : 'gray'}>
                      {d.activeOrders}
                      {maxActive !== undefined ? `/${maxActive}` : ''} active
                    </Badge>
                    <Button size="sm" variant={current ? 'outline' : 'primary'} disabled={current || assign.isPending} loading={assign.isPending && assign.variables?.id === d.id} onClick={() => pick(d)}>
                      {current ? 'Assigned' : 'Assign'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
