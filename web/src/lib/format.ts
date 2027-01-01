import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import type { OrderStatus, PaymentMethod, PublicSettings } from './types';

dayjs.extend(relativeTime);

let currency = { symbol: '$', position: 'left' as 'left' | 'right', decimals: 2, code: 'USD' };

/** Called once the public config loads so every money() call uses the admin's currency settings. */
export function configureCurrency(s: Pick<PublicSettings, 'currencySymbol' | 'currencyPosition' | 'currencyDecimals' | 'currencyCode'>) {
  currency = { symbol: s.currencySymbol, position: s.currencyPosition, decimals: s.currencyDecimals, code: s.currencyCode };
}
export const currencySymbol = () => currency.symbol;

export function money(n: number | null | undefined, opts: { sign?: boolean } = {}) {
  const v = Number(n) || 0;
  const abs = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: currency.decimals, maximumFractionDigits: currency.decimals });
  const body = currency.position === 'right' ? `${abs}${currency.symbol}` : `${currency.symbol}${abs}`;
  if (v < 0) return `−${body}`;
  return opts.sign && v > 0 ? `+${body}` : body;
}

/** Compact money for charts and stat tiles: $12.4k */
export function moneyCompact(n: number) {
  const v = Number(n) || 0;
  if (Math.abs(v) < 10000) return money(v);
  const s = Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  return currency.position === 'right' ? `${s}${currency.symbol}` : `${currency.symbol}${s}`;
}

export const num = (n: number | null | undefined) => (Number(n) || 0).toLocaleString('en-US');
export const km = (n?: number | null) => (n === undefined || n === null ? '' : n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1)} km`);
export const minutesRange = (min: number, max: number) => (min === max ? `${min} min` : `${min}–${max} min`);
export const rating = (n?: number | null) => (n ? n.toFixed(1) : 'New');

export const timeAgo = (d?: string | Date | null) => (d ? dayjs(d).fromNow() : '');
export const dateTime = (d?: string | Date | null) => (d ? dayjs(d).format('MMM D, YYYY · h:mm A') : '');
export const dateOnly = (d?: string | Date | null) => (d ? dayjs(d).format('MMM D, YYYY') : '');
export const timeOnly = (d?: string | Date | null) => (d ? dayjs(d).format('h:mm A') : '');
export const shortDate = (d?: string | Date | null) => (d ? dayjs(d).format('MMM D') : '');

export const initials = (name?: string | null) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export type Tone = 'gray' | 'green' | 'blue' | 'amber' | 'red' | 'violet' | 'sky' | 'orange';

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone; customer: string }> = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'amber', customer: 'Waiting for your payment' },
  pending: { label: 'Pending', tone: 'amber', customer: 'Waiting for the store to confirm' },
  confirmed: { label: 'Confirmed', tone: 'blue', customer: 'Order confirmed' },
  processing: { label: 'Preparing', tone: 'violet', customer: 'Your order is being prepared' },
  handover: { label: 'Ready for pickup', tone: 'sky', customer: 'Packed and ready for the rider' },
  picked_up: { label: 'On the way', tone: 'orange', customer: 'Your order is on the way' },
  delivered: { label: 'Delivered', tone: 'green', customer: 'Delivered' },
  canceled: { label: 'Canceled', tone: 'red', customer: 'Order canceled' },
  failed: { label: 'Failed', tone: 'red', customer: 'Order failed' },
  refund_requested: { label: 'Refund requested', tone: 'amber', customer: 'Refund under review' },
  refunded: { label: 'Refunded', tone: 'gray', customer: 'Refunded to your wallet' },
};
export const statusLabel = (s: string) => ORDER_STATUS[s as OrderStatus]?.label ?? s.replace(/_/g, ' ');
export const statusTone = (s: string): Tone => ORDER_STATUS[s as OrderStatus]?.tone ?? 'gray';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cod: 'Cash on delivery',
  wallet: 'Wallet',
  digital: 'Card / online',
};
export const paymentLabel = (m: string) => PAYMENT_METHOD_LABEL[m as PaymentMethod] ?? m;

export const PAYMENT_STATUS_TONE: Record<string, Tone> = { paid: 'green', unpaid: 'amber', refunded: 'gray', failed: 'red' };

export const VEHICLE_LABEL: Record<string, string> = { bike: 'Motorbike', scooter: 'Scooter', bicycle: 'Bicycle', car: 'Car' };

export const WALLET_TX_LABEL: Record<string, string> = {
  add_fund: 'Wallet top-up',
  order_payment: 'Order payment',
  order_refund: 'Refund',
  loyalty_convert: 'Loyalty points converted',
  referral_bonus: 'Referral bonus',
  admin_credit: 'Added by support',
  admin_debit: 'Adjusted by support',
};

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
