// Admin-only response shapes (catalog & people). Mirrors server/src/routes/admin/catalog.ts and people.ts.
import type { Address, BankInfo, Category, Coupon, DeliveryMan, ID, ISODate, LatLngTuple, Module, Order, Paged, ParcelCategory, PrivateStore, User, WalletTx } from '@/lib/types';

export interface Named {
  id: ID;
  name: string;
}

export interface AdminModule extends Module {
  createdAt: ISODate;
  counts: { stores: number; items: number; orders: number };
}

export interface AdminZone {
  id: ID;
  name: string;
  polygon: LatLngTuple[];
  center: LatLngTuple;
  status: boolean;
  minDeliveryCharge: number;
  perKmCharge: number;
  maxDeliveryCharge: number | null;
  surgePercent: number;
  surgeMessage: string | null;
  cod: boolean;
  digitalPayment: boolean;
  createdAt: ISODate;
  counts: { stores: number; drivers: number };
}

export interface AdminCategory extends Omit<Category, 'children'> {
  createdAt: ISODate;
  module: Named;
  parent: Named | null;
  itemCount: number;
  childCount: number;
}

export type BannerAction = 'default' | 'store' | 'item' | 'category' | 'url';

export interface AdminBanner {
  id: ID;
  moduleId: ID | null;
  zoneId: ID | null;
  title: string;
  image: string;
  type: BannerAction;
  targetId: ID | null;
  url: string | null;
  featured: boolean;
  status: boolean;
  createdAt: ISODate;
  module: Named | null;
  zone: Named | null;
}

export interface AdminCoupon extends Omit<Coupon, 'store' | 'module'> {
  createdAt: ISODate;
  store: Named | null;
  module: Named | null;
}

export interface CampaignItemLite {
  id: ID;
  name: string;
  image: string | null;
  price: number;
  storeName: string;
  sold: number;
}

export interface AdminCampaign {
  id: ID;
  moduleId: ID;
  title: string;
  description: string | null;
  image: string | null;
  discount: number;
  startAt: ISODate;
  endAt: ISODate;
  status: boolean;
  createdAt: ISODate;
  module: Named;
  items: CampaignItemLite[];
}

export interface AdminParcelCategory extends ParcelCategory {
  createdAt: ISODate;
  orderCount: number;
}

/** Paged list with per-status totals (stores, riders). */
export interface CountedPage<T> extends Paged<T> {
  counts: Record<string, number>;
}

export interface AdminStoreRow extends PrivateStore {
  itemCount: number;
  owner: { id: ID; name: string; phone: string | null; email: string | null };
}

export interface AdminWithdrawal {
  id: ID;
  userId: ID;
  type: 'store' | 'driver';
  amount: number;
  method: BankInfo | string | null;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  processedAt: ISODate | null;
  createdAt: ISODate;
}

export interface AdminReview {
  id: ID;
  rating: number;
  comment: string | null;
  createdAt: ISODate;
  user: { name: string };
}

export interface AdminStoreDetail extends PrivateStore {
  owner: User;
  stats: { items: number; orders: Record<string, number>; sales: number; commission: number; storeEarning: number };
  recentOrders: Order[];
  withdrawals: AdminWithdrawal[];
  reviews: AdminReview[];
}

export interface AdminDriverRow extends DeliveryMan {
  activeOrders: number;
}

export interface CashCollection {
  id: ID;
  deliveryManId: ID;
  amount: number;
  method: string;
  reference: string | null;
  createdAt: ISODate;
}

export interface AdminDriverDetail extends DeliveryMan {
  stats: Record<string, number>;
  recentOrders: Order[];
  reviews: AdminReview[];
  withdrawals: AdminWithdrawal[];
  cashCollections: CashCollection[];
}

export interface AdminCustomerRow extends User {
  orders: number;
  spent: number;
  isVendor: boolean;
  isDriver: boolean;
}

export interface AdminCustomerDetail extends User {
  addresses: Array<Omit<Address, 'zone'> & { createdAt?: ISODate }>;
  stats: { delivered: number; spent: number; totalOrders: number };
  orders: Order[];
  walletTransactions: WalletTx[];
}

export type PartnerStatus = 'pending' | 'approved' | 'suspended' | 'rejected';
