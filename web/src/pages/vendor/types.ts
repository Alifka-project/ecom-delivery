// Response shapes of the seller-center endpoints (server/src/routes/vendor.ts) that are not covered by lib/types.ts.
import type { BankInfo, Coupon, ID, ISODate, Item, Order, Paged } from '@/lib/types';

export interface DashboardData {
  counts: {
    pending: number;
    confirmed: number;
    processing: number;
    handover: number;
    picked_up: number;
    delivered: number;
    canceled: number;
    refunded: number;
    total: number;
  };
  today: { orders: number; earning: number };
  wallet: { balance: number; totalEarning: number; cashInHand: number };
  rating: { value: number; count: number; unanswered: number };
  series: Array<{ date: string; orders: number; earning: number; sales: number }>;
  recentOrders: Order[];
  topItems: Item[];
}

/** Status groups accepted by GET /vendor/orders?status= (STATUS_GROUPS on the server). */
export type OrderGroup = 'pending' | 'confirmed' | 'processing' | 'handover' | 'picked_up' | 'delivered' | 'canceled' | 'refund' | 'active';

export interface VendorOrdersPage extends Paged<Order> {
  counts: Record<OrderGroup, number>;
}

/** Coupons are returned as raw rows (no store/module relation). */
export type VendorCoupon = Omit<Coupon, 'store' | 'module'> & { createdAt?: ISODate };

export interface VendorCampaign {
  id: ID;
  title: string;
  description: string | null;
  image: string | null;
  /** Percent off for every item in the campaign. */
  discount: number;
  startAt: ISODate;
  endAt: ISODate;
  running: boolean;
  joinedItemIds: ID[];
  totalItems: number;
}

export interface VendorReview {
  id: ID;
  rating: number;
  comment: string | null;
  reply: string | null;
  createdAt: ISODate;
  orderCode: string;
  item: { id: ID; name: string; image: string | null } | null;
  user: { name: string; avatar: string | null };
}

export interface EarningRow {
  id: ID;
  code: string;
  total: number;
  storeEarning: number;
  adminCommission: number;
  paymentMethod: string;
  deliveredAt: ISODate | null;
  status: string;
}

export interface VendorWithdrawal {
  id: ID;
  amount: number;
  method: BankInfo | null;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  processedAt: ISODate | null;
  createdAt: ISODate;
}

export interface WalletData {
  balance: number;
  withdrawable: number;
  pendingWithdraw: number;
  totalEarning: number;
  cashInHand: number;
  bankInfo: BankInfo | null;
  withdrawals: VendorWithdrawal[];
  earnings: Paged<EarningRow>;
}

/** Body of POST /vendor/orders/:id/status */
export interface StatusBody {
  status: 'confirmed' | 'processing' | 'handover' | 'delivered' | 'canceled';
  processingTime?: number;
  reason?: string;
  otp?: string;
}
