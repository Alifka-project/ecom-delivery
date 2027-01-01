import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Package } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { ID, Order, OrderStatus } from '@/lib/types';
import { Img } from '@/components/ui';
import { reorderToCart } from '@/components/shop';

export const RUNNING: OrderStatus[] = ['awaiting_payment', 'pending', 'confirmed', 'processing', 'handover', 'picked_up'];
export const isRunning = (o: Pick<Order, 'status'>) => RUNNING.includes(o.status);
export const isDeliveredLike = (o: Pick<Order, 'status'>) => ['delivered', 'refund_requested', 'refunded'].includes(o.status);

export const orderTitle = (o: Order) => (o.orderType === 'parcel' ? `Parcel${o.parcelCategory ? ` · ${o.parcelCategory.name}` : ''}` : o.store?.name ?? 'Order');

export function itemsSummary(o: Order, max = 3) {
  if (o.orderType === 'parcel') {
    const to = o.receiverInfo;
    return to ? `To ${to.name || to.contactName || 'receiver'} · ${to.address}` : 'Parcel delivery';
  }
  const items = o.items ?? [];
  const head = items.slice(0, max).map((i) => `${i.quantity}× ${i.name}`);
  return head.join(', ') + (items.length > max ? ` +${items.length - max} more` : '');
}

/** One-line, customer-friendly status headline for the current state of an order. */
export function statusHeadline(o: Order) {
  const takeaway = o.orderType === 'takeaway';
  const parcel = o.orderType === 'parcel';
  switch (o.status) {
    case 'awaiting_payment':
      return 'Complete your payment to place this order';
    case 'pending':
      return parcel ? 'Looking for a rider near you' : o.scheduledAt ? 'Scheduled — waiting for the store to confirm' : 'Waiting for the store to confirm';
    case 'confirmed':
      return parcel ? 'A rider is heading to the pickup point' : 'Order confirmed by the store';
    case 'processing':
      return takeaway ? 'Your order is being prepared' : 'The store is preparing your order';
    case 'handover':
      return takeaway ? 'Ready! Collect it at the store' : 'Packed and waiting for the rider';
    case 'picked_up':
      return parcel ? 'Your parcel is on the way' : 'The rider is on the way to you';
    case 'delivered':
      return takeaway ? 'Collected — enjoy!' : parcel ? 'Parcel delivered' : 'Delivered — enjoy!';
    case 'canceled':
      return 'This order was canceled';
    case 'failed':
      return 'This order could not be completed';
    case 'refund_requested':
      return 'Your refund request is under review';
    case 'refunded':
      return 'Refunded to your wallet';
  }
}

export function OrderThumb({ order, className }: { order: Order; className?: string }) {
  if (order.orderType === 'parcel') {
    return (
      <span className={cn('flex shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600', className)}>
        {order.parcelCategory?.image ? <Img src={order.parcelCategory.image} alt="" className="h-full w-full rounded-xl" /> : <Package className="h-1/2 w-1/2" />}
      </span>
    );
  }
  return <Img src={order.store?.logo} alt="" className={cn('shrink-0 rounded-xl border border-line', className)} />;
}

/** "Order again": refills the cart from a past order and opens checkout. */
export function useReorder() {
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<ID | null>(null);
  const reorder = async (o: Order) => {
    setBusyId(o.id);
    try {
      const res = await reorderToCart(o);
      if (!res) return;
      if (!res.added) {
        toast.error('These items are no longer available');
        if (o.store) navigate(`/store/${o.store.slug}`);
        return;
      }
      if (res.skipped.length) toast.warning(`${res.skipped.join(', ')} ${res.skipped.length === 1 ? 'is' : 'are'} no longer available, so we left ${res.skipped.length === 1 ? 'it' : 'them'} out.`);
      else toast.success('Your items are back in the cart');
      navigate(`/checkout/${res.moduleId}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };
  return { reorder, busyId };
}
