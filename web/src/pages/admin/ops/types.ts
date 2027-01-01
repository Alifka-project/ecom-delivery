// Response shapes of the admin operations endpoints (server/src/routes/admin/dashboard.ts, orders.ts, people.ts).
import type { BankInfo, DeliveryMan, ID, ISODate, Item, Order, OrderStatus, Paged, PaymentMethod, Store } from '@/lib/types';

export interface SeriesPoint {
  /** Server-side label; can be a day off depending on the server time zone, so charts label points by index. */
  date: string;
  orders: number;
  delivered: number;
  sales: number;
  earning: number;
}

export interface DashboardData {
  totals: {
    orders: number;
    revenue: number;
    adminEarning: number;
    commission: number;
    deliveryCommission: number;
    customers: number;
    stores: number;
    drivers: number;
    onlineDrivers: number;
    items: number;
  };
  pending: { stores: number; drivers: number; withdrawals: number; refunds: number };
  statusCounts: {
    pending: number;
    confirmed: number;
    processing: number;
    handover: number;
    picked_up: number;
    delivered: number;
    canceled: number;
    refund: number;
    unassigned: number;
  };
  period: { orders: number; sales: number; earning: number };
  series: SeriesPoint[];
  byModule: Array<{ id: ID; name: string; color: string; type: string; orders: number; sales: number }>;
  topStores: Store[];
  topItems: Item[];
  topCustomers: Array<{ id: ID; name?: string; phone?: string | null; avatar?: string | null; orders: number; spent: number }>;
  recentOrders: Order[];
}

export type AdminOrderList = Paged<Order> & { counts: Record<string, number> };

export interface PaymentRecord {
  id: ID;
  ref: string;
  purpose: string;
  amount: number;
  gateway: string;
  status: string;
  externalId: string | null;
  createdAt: ISODate;
}

export interface AvailableDriver extends DeliveryMan {
  activeOrders: number;
  distanceKm: number | null;
}

export interface AdminOrderDetail extends Order {
  payments: PaymentRecord[];
  availableDrivers: AvailableDriver[];
}

export interface LiveOrderRef {
  id: ID;
  code: string;
  status: OrderStatus;
  deliveryManId: ID;
}

/** GET /admin/drivers/live — approved riders that are online right now. */
export interface LiveDriver extends DeliveryMan {
  activeOrders: LiveOrderRef[];
}

/** GET /admin/drivers rows. */
export interface DriverRow extends DeliveryMan {
  activeOrders: number;
}

export interface DriverLocationEvent {
  deliveryManId: ID;
  lat: number;
  lng: number;
  at?: ISODate;
  orderId?: ID;
}

export interface RefundRow {
  id: ID;
  reason: string;
  note: string | null;
  image: string | null;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  createdAt: ISODate;
  customer: { id: ID; name: string; phone: string | null };
  order: { id: ID; code: string; total: number; paymentMethod: PaymentMethod; storeName?: string; deliveredAt: ISODate | null };
}

export interface WithdrawalRow {
  id: ID;
  type: 'store' | 'driver';
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  method: BankInfo | null;
  createdAt: ISODate;
  processedAt: ISODate | null;
  requester: { id: ID; name: string; phone: string | null };
  store: { id: ID; name: string; logo: string | null; balance: number } | null;
  deliveryMan: { id: ID; balance: number } | null;
}

export interface ReportData {
  from: ISODate;
  to: ISODate;
  summary: {
    orders: number;
    delivered: number;
    canceled: number;
    refunded: number;
    sales: number;
    itemSales: number;
    discounts: number;
    tax: number;
    deliveryFees: number;
    serviceFees: number;
    tips: number;
    commission: number;
    deliveryCommission: number;
    adminEarning: number;
    storeEarning: number;
    driverEarning: number;
    averageOrder: number;
  };
  series: SeriesPoint[];
  byStore: Array<{ id: ID; name: string; logo: string | null; orders: number; sales: number; commission: number; storeEarning: number }>;
  byPayment: Array<{ method: PaymentMethod; orders: number; amount: number }>;
  byModule: Array<{ id: ID; name: string; color: string; orders: number; sales: number }>;
}

export type BroadcastTarget = 'customers' | 'vendors' | 'drivers' | 'all';

export interface BroadcastRow {
  id: ID;
  title: string;
  body: string;
  target: BroadcastTarget;
  zoneId: ID | null;
  recipients: number;
  createdAt: ISODate;
}
