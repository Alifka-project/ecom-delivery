import { create } from 'zustand';
import type { Tone } from '@/lib/format';
import type { LatLng } from '@/lib/geo';
import type { BankInfo, DeliveryMan, Module, Order, OrderType, Paged, PaymentMethod, WithdrawRequest } from '@/lib/types';

// ---------------------------------------------------------------- API shapes (server/src/routes/driver.ts)

/** Orders as the rider API returns them (`serializeOrder(o, 'driver')` + extras). */
export type DriverOrder = Order & {
  /** /driver/orders/available only: road distance from my last known position to the pickup. */
  pickupDistanceKm?: number | null;
  /** /driver/orders/:id only. */
  assignedToMe?: boolean;
};

export interface DriverMe {
  profile: DeliveryMan;
  stats: { todayEarning: number; todayOrders: number; activeOrders: number; totalDelivered: number; maxActiveOrders?: number };
  /** Last 7 days, oldest first (the last entry is today). */
  week: Array<{ date: string; earning: number; orders: number }>;
}

export interface WalletEarning {
  id: number;
  code: string;
  total: number;
  driverEarning: number;
  tip: number;
  deliveryFee: number;
  paymentMethod: PaymentMethod;
  deliveredAt: string | null;
  orderType: OrderType;
}

export interface CashCollection {
  id: number;
  deliveryManId: number;
  amount: number;
  method: string;
  reference: string | null;
  createdAt: string;
}

export type DriverWithdrawal = Omit<WithdrawRequest, 'method'> & { method: BankInfo | null };

export interface DriverWallet {
  balance: number;
  withdrawable: number;
  pendingWithdraw: number;
  cashInHand: number;
  totalEarning: number;
  bankInfo: BankInfo | null;
  withdrawals: DriverWithdrawal[];
  cashCollections: CashCollection[];
  earnings: Paged<WalletEarning>;
}

export interface DriverReview {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
  orderCode: string;
  user: { name: string };
}

/**
 * Query keys. Order data contains 'orders' / 'order', wallets 'wallet' and the dashboard 'me',
 * so the app-level RealtimeBridge refreshes them on every order event.
 */
export const driverKeys = {
  all: ['driver'] as const,
  me: ['driver', 'me'] as const,
  available: ['driver', 'orders', 'available'] as const,
  active: ['driver', 'orders', 'active'] as const,
  history: ['driver', 'orders', 'history'] as const,
  order: (id: number) => ['driver', 'order', id] as const,
  wallet: (page: number) => ['driver', 'wallet', page] as const,
  reviews: ['driver', 'reviews'] as const,
};

// ---------------------------------------------------------------- order helpers

export interface Stop extends LatLng {
  name: string;
  phone: string | null;
  address: string;
  details?: string | null;
}

const validPoint = (p: { lat?: unknown; lng?: unknown } | null | undefined) =>
  !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Where the rider collects the order: the store, or the parcel sender. */
export function pickupStop(o: Order): Stop | null {
  if (o.orderType === 'parcel') {
    const s = o.senderInfo;
    if (!s || !validPoint(s)) return null;
    return { name: s.name || s.contactName || 'Sender', phone: s.phone || s.contactPhone || null, address: s.address, details: s.details, lat: s.lat, lng: s.lng };
  }
  if (!o.store || !validPoint(o.store)) return null;
  return { name: o.store.name, phone: o.store.phone, address: o.store.address, lat: o.store.lat, lng: o.store.lng };
}

/** Where the rider hands the order over: the customer, or the parcel receiver. */
export function dropoffStop(o: Order): Stop | null {
  const r = (o.orderType === 'parcel' ? o.receiverInfo : null) || o.deliveryAddress;
  if (!r || !validPoint(r)) return null;
  return {
    name: r.contactName || r.name || o.customer?.name || (o.orderType === 'parcel' ? 'Receiver' : 'Customer'),
    phone: r.contactPhone || r.phone || o.customer?.phone || null,
    address: r.address,
    details: r.details,
    lat: r.lat,
    lng: r.lng,
  };
}

/** Cash the rider must collect (unpaid cash-on-delivery), and where. */
export function cashToCollect(o: Order): { amount: number; at: 'pickup' | 'dropoff' } | null {
  if (o.paymentMethod !== 'cod' || o.paymentStatus !== 'unpaid') return null;
  return { amount: o.total, at: o.orderType === 'parcel' && o.chargePayer === 'sender' ? 'pickup' : 'dropoff' };
}

/** A sender-paid cash parcel whose cash the rider already took at pickup. */
export const cashTakenAtPickup = (o: Order) => o.orderType === 'parcel' && o.chargePayer === 'sender' && o.paymentMethod === 'cod' && o.paymentStatus === 'paid';

export const itemCount = (o: Order) => (o.items || []).reduce((s, i) => s + i.quantity, 0);

/** When the order left the rider's hands (for history grouping). */
export const finishedAt = (o: Order) => o.deliveredAt || o.canceledAt || o.updatedAt;

export const isCompleted = (o: Pick<Order, 'status'>) => ['delivered', 'refund_requested', 'refunded'].includes(o.status);

export function orderEmoji(o: Pick<Order, 'orderType' | 'moduleId'>, modules: Module[]) {
  if (o.orderType === 'parcel') return '📦';
  return modules.find((m) => m.id === o.moduleId)?.icon || '🛍️';
}

const UNIT_RE = /^(apt|apartment|suite|ste|unit|floor|fl|room|rm|bldg|building|flat|house)\b/i;
const POSTAL_RE = /^([A-Z]{2}\s+)?\d{4,}(-\d+)?$/;

/** "112 MacDougal St, Greenwich Village, New York" → "Greenwich Village". */
export function areaOf(address?: string | null) {
  const parts = (address || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  const rest = parts.slice(1).filter((p) => !UNIT_RE.test(p) && !p.startsWith('#') && !POSTAL_RE.test(p));
  return rest[0] || parts[0];
}

export const streetOf = (address?: string | null) => (address || '').split(',')[0]?.trim() || '';

// ---------------------------------------------------------------- rider workflow

/** The rider's view of an order's progress. */
export type RiderPhase = 'available' | 'waiting' | 'ready' | 'delivering' | 'delivered' | 'canceled';

export function riderPhase(o: Order, assigned: boolean): RiderPhase {
  if (o.status === 'canceled' || o.status === 'failed') return 'canceled';
  if (isCompleted(o)) return 'delivered';
  if (!assigned) return 'available';
  if (o.status === 'picked_up') return 'delivering';
  // Store orders can be picked up once the store marks them "handover"; parcels once confirmed.
  if (o.orderType === 'parcel') return o.status === 'confirmed' ? 'ready' : 'waiting';
  return o.status === 'handover' ? 'ready' : 'waiting';
}

/** Minutes until a "processing" order should be ready (null when unknown). */
export function readyInMinutes(o: Order, now = Date.now()) {
  if (o.status !== 'processing' || !o.processingAt || !o.processingTime) return null;
  return Math.ceil((new Date(o.processingAt).getTime() + o.processingTime * 60_000 - now) / 60_000);
}

export function phaseInfo(o: Order, phase: RiderPhase, now = Date.now()): { label: string; tone: Tone; hint: string } {
  const parcel = o.orderType === 'parcel';
  switch (phase) {
    case 'available':
      return { label: 'New request', tone: 'blue', hint: o.status === 'handover' ? 'Packed and ready for pickup' : parcel ? 'Parcel waiting for a rider' : 'Being prepared at the store' };
    case 'waiting': {
      if (parcel) return { label: 'Waiting', tone: 'amber', hint: 'Waiting for the parcel to be confirmed' };
      if (o.status === 'pending') return { label: 'Awaiting store', tone: 'amber', hint: 'Waiting for the store to confirm the order' };
      if (o.status === 'processing') {
        const mins = readyInMinutes(o, now);
        return {
          label: 'Preparing',
          tone: 'violet',
          hint: mins === null ? 'The store is preparing the order' : mins > 0 ? `Ready in about ${mins} min` : 'Should be ready any minute',
        };
      }
      return { label: 'Confirmed', tone: 'blue', hint: 'The store will start preparing soon' };
    }
    case 'ready':
      return parcel
        ? { label: 'Pick up parcel', tone: 'sky', hint: 'Meet the sender and collect the parcel' }
        : { label: 'Ready for pickup', tone: 'sky', hint: 'Packed and waiting at the store' };
    case 'delivering':
      return { label: 'On the way', tone: 'orange', hint: `Deliver to ${dropoffStop(o)?.name || 'the customer'}` };
    case 'delivered':
      return { label: 'Delivered', tone: 'green', hint: 'Completed' };
    case 'canceled':
      return { label: o.status === 'failed' ? 'Failed' : 'Canceled', tone: 'red', hint: o.cancelReason || 'No further action is needed' };
  }
}

// ---------------------------------------------------------------- client state

export interface RiderLocationState {
  pos: LatLng | null;
  accuracy: number | null;
  /** ms timestamp of the last GPS fix */
  at: number | null;
  error: string | null;
  watching: boolean;
}

/** Live GPS position of this rider (filled by useLocationStreaming while online). */
export const useRiderLocation = create<RiderLocationState>(() => ({ pos: null, accuracy: null, at: null, error: null, watching: false }));

/** Requests the rider swiped away this session. */
export const useIgnoredRequests = create<{ ids: number[]; ignore: (id: number) => void; reset: () => void }>((set) => ({
  ids: [],
  ignore: (id) => set((s) => ({ ids: s.ids.includes(id) ? s.ids : [...s.ids, id] })),
  reset: () => set({ ids: [] }),
}));

// Bank details typed in the profile when the server could not store them yet (see ProfilePage).
const BANK_KEY = 'martly-rider-bank';
export function loadLocalBank(): BankInfo | null {
  try {
    const v = localStorage.getItem(BANK_KEY);
    return v ? (JSON.parse(v) as BankInfo) : null;
  } catch {
    return null;
  }
}
export function saveLocalBank(b: BankInfo | null) {
  try {
    if (b) localStorage.setItem(BANK_KEY, JSON.stringify(b));
    else localStorage.removeItem(BANK_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const sameBank = (a?: BankInfo | null, b?: BankInfo | null) =>
  !!a && !!b && a.bankName === b.bankName && a.accountName === b.accountName && a.accountNumber === b.accountNumber;

export const maskAccount = (n?: string) => (!n ? '' : n.length <= 4 ? n : `•••• ${n.slice(-4)}`);

export const VEHICLES = [
  { value: 'bike', label: 'Motorbike' },
  { value: 'scooter', label: 'Scooter' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'car', label: 'Car' },
] as const;
export type VehicleType = (typeof VEHICLES)[number]['value'];
