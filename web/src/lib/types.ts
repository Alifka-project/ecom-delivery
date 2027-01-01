// Shared API types. These mirror the server serializers in server/src/lib/serialize.ts.

export type ID = number;
export type ISODate = string;

export interface Paged<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

// ---------------------------------------------------------------- config

export interface Faq {
  q: string;
  a: string;
}

export interface PublicSettings {
  businessName: string;
  businessTagline: string;
  businessEmail: string;
  businessPhone: string;
  businessAddress: string;
  logo: string;
  currencySymbol: string;
  currencyCode: string;
  currencyPosition: 'left' | 'right';
  currencyDecimals: number;
  taxRate: number;
  serviceFee: number;
  freeDeliveryOver: number;
  codEnabled: boolean;
  walletEnabled: boolean;
  digitalPaymentEnabled: boolean;
  tipsEnabled: boolean;
  scheduleOrderEnabled: boolean;
  deliveryVerification: boolean;
  loyaltyEnabled: boolean;
  loyaltyPointsPerCurrency: number;
  loyaltyExchangeRate: number;
  loyaltyMinConvert: number;
  referralEnabled: boolean;
  referralBonus: number;
  walletTopupEnabled: boolean;
  minTopup: number;
  maxTopup: number;
  parcelPerKmCharge: number;
  parcelMinCharge: number;
  refundEnabled: boolean;
  refundDays: number;
  maintenanceMode: boolean;
  appStoreUrl: string;
  playStoreUrl: string;
  socialFacebook: string;
  socialInstagram: string;
  socialX: string;
  cancellationReasons: string[];
  storeCancellationReasons: string[];
  refundReasons: string[];
  faqs: Faq[];
  orderConfirmationModel: 'store' | 'deliveryman';
}

/** Full settings object (admin only) — public settings plus private business rules. */
export interface AdminSettings extends PublicSettings {
  defaultCommission: number;
  deliveryCommission: number;
  dmMaxActiveOrders: number;
  autoCancelUnpaidMinutes: number;
  pageAbout: string;
  pageTerms: string;
  pagePrivacy: string;
  pageRefund: string;
}

export type ModuleType = 'grocery' | 'food' | 'pharmacy' | 'ecommerce' | 'parcel';

export interface Module {
  id: ID;
  name: string;
  slug: string;
  type: ModuleType;
  description: string | null;
  icon: string | null; // emoji
  thumbnail: string | null;
  color: string;
  status: boolean;
  sortOrder: number;
  storeCount?: number;
}

export type LatLngTuple = [number, number];

export interface ZoneLite {
  id: ID;
  name: string;
  polygon: LatLngTuple[];
  center: LatLngTuple;
}

export interface ParcelCategory {
  id: ID;
  name: string;
  description: string | null;
  image: string | null;
  perKmCharge: number | null;
  minCharge: number | null;
  status: boolean;
}

export interface AppConfig {
  settings: PublicSettings;
  gateway: 'sandbox' | 'stripe';
  modules: Module[];
  parcelCategories: ParcelCategory[];
  zones: ZoneLite[];
  serverTime: ISODate;
}

// ---------------------------------------------------------------- people

export interface User {
  id: ID;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'customer' | 'admin';
  avatar: string | null;
  status: 'active' | 'blocked' | string;
  walletBalance: number;
  loyaltyPoints: number;
  referralCode: string;
  createdAt: ISODate;
}

export interface BankInfo {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  [k: string]: string | undefined;
}

export type StoreStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface MiniModule {
  id: ID;
  name: string;
  slug: string;
  type: ModuleType;
  color: string;
  icon?: string;
}

export interface Store {
  id: ID;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  logo: string | null;
  cover: string | null;
  phone: string | null;
  email: string | null;
  address: string;
  lat: number;
  lng: number;
  moduleId: ID;
  zoneId: ID | null;
  minDeliveryTime: number;
  maxDeliveryTime: number;
  minimumOrder: number;
  status: StoreStatus;
  isOpen: boolean;
  opensAt: string; // "HH:mm"
  closesAt: string;
  open: boolean; // computed: isOpen && within hours
  featured: boolean;
  freeDelivery: boolean;
  delivery: boolean;
  takeaway: boolean;
  scheduleOrder: boolean;
  veg: boolean;
  nonVeg: boolean;
  cuisine: string | null;
  rating: number;
  ratingCount: number;
  orderCount: number;
  createdAt: ISODate;
  module?: MiniModule;
  zone?: { id: ID; name: string };
  distanceKm?: number;
}

/** Store as seen by its owner or the admin. */
export interface PrivateStore extends Store {
  ownerId: ID;
  commissionRate: number | null;
  walletBalance: number;
  cashInHand: number;
  totalEarning: number;
  bankInfo: BankInfo | null;
  rejectReason: string | null;
}

export interface StoreDetail extends Store {
  categories: Array<{ id: ID; name: string; image: string | null; itemCount: number }>;
  coupons: Coupon[];
}

export type DriverStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface DeliveryMan {
  id: ID;
  userId: ID;
  name?: string;
  phone?: string | null;
  email?: string | null;
  avatar?: string | null;
  zoneId: ID | null;
  zone?: { id: ID; name: string };
  vehicleType: string;
  vehicleNumber: string | null;
  status: DriverStatus;
  isOnline: boolean;
  lat: number | null;
  lng: number | null;
  locationUpdatedAt: ISODate | null;
  rating: number;
  ratingCount: number;
  orderCount: number;
  createdAt: ISODate;
  // private view only
  identityType?: string | null;
  identityNumber?: string | null;
  identityImage?: string | null;
  walletBalance?: number;
  cashInHand?: number;
  totalEarning?: number;
  bankInfo?: BankInfo | null;
  rejectReason?: string | null;
}

export interface Session {
  user: User;
  store: PrivateStore | null;
  deliveryMan: DeliveryMan | null;
}

export interface AuthResponse extends Session {
  token: string;
}

// ---------------------------------------------------------------- catalog

export interface VariationOption {
  label: string;
  price: number;
}
export interface Variation {
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  options: VariationOption[];
}
export interface Addon {
  name: string;
  price: number;
}

export interface Category {
  id: ID;
  moduleId: ID;
  parentId: ID | null;
  name: string;
  slug: string;
  image: string | null;
  status: boolean;
  priority: number;
  itemCount?: number;
  children?: Category[];
}

export interface Item {
  id: ID;
  storeId: ID;
  moduleId: ID;
  categoryId: ID | null;
  name: string;
  description: string | null;
  image: string | null;
  images: string[];
  price: number;
  discount: number;
  discountType: 'percent' | 'amount';
  discountAmount: number;
  finalPrice: number;
  unit: string | null;
  stock: number | null; // null = unlimited
  maxOrderQty: number | null;
  veg: boolean;
  brand: string | null;
  requiresPrescription: boolean;
  variations: Variation[];
  addons: Addon[];
  availableFrom: string | null;
  availableTo: string | null;
  status: boolean;
  isRecommended: boolean;
  rating: number;
  ratingCount: number;
  orderCount: number;
  createdAt: ISODate;
  campaign?: { id: ID; title: string; discount: number; endAt: ISODate };
  campaignStock?: number | null;
  campaignSold?: number;
  category?: { id: ID; name: string };
  store?: {
    id: ID;
    name: string;
    slug: string;
    logo: string | null;
    open: boolean;
    minDeliveryTime: number;
    maxDeliveryTime: number;
    rating: number;
    freeDelivery: boolean;
    minimumOrder?: number;
    moduleId: ID;
    zoneId: ID | null;
  };
}

export interface ItemDetail extends Item {
  related: Item[];
}

export interface Banner {
  id: ID;
  moduleId: ID | null;
  zoneId: ID | null;
  title: string;
  image: string;
  type: 'default' | 'store' | 'item' | 'category' | 'url';
  targetId: ID | null;
  url: string | null;
  featured: boolean;
  status: boolean;
}

export interface Coupon {
  id: ID;
  code: string;
  title: string;
  description: string | null;
  type: 'percent' | 'amount' | 'free_delivery';
  discount: number;
  maxDiscount: number | null;
  minPurchase: number;
  limitPerUser: number;
  totalLimit: number | null;
  usedCount: number;
  firstOrderOnly: boolean;
  startAt: ISODate;
  expireAt: ISODate;
  storeId: ID | null;
  moduleId: ID | null;
  createdBy: string;
  status: boolean;
  store?: { id: ID; name: string; slug: string; logo: string | null } | null;
  module?: { id: ID; name: string } | null;
}

export interface Campaign {
  id: ID;
  moduleId: ID;
  title: string;
  description: string | null;
  image: string | null;
  discount: number;
  startAt: ISODate;
  endAt: ISODate;
  items: Item[];
}

export interface Review {
  id: ID;
  rating: number;
  comment: string | null;
  reply: string | null;
  createdAt: ISODate;
  user: { name: string; avatar: string | null };
}

export interface HomeFeed {
  module: Module;
  banners: Banner[];
  categories: Category[];
  campaigns: Campaign[];
  coupons: Coupon[];
  featuredStores: Store[];
  popularStores: Store[];
  topRatedStores: Store[];
  newStores: Store[];
  nearbyStores: Store[];
  storeCount: number;
  popularItems: Item[];
  discountedItems: Item[];
  recommendedItems: Item[];
  newItems: Item[];
  topRatedItems: Item[];
}

export interface LandingFeed {
  modules: Module[];
  banners: Banner[];
  featuredStores: Store[];
  stats: { customers: number; stores: number; orders: number };
  businessName: string;
}

// ---------------------------------------------------------------- customer

export interface Address {
  id: ID;
  userId: ID;
  label: string;
  contactName: string;
  contactPhone: string;
  address: string;
  details: string | null;
  lat: number;
  lng: number;
  zoneId: ID | null;
  isDefault: boolean;
  zone?: { id: ID; name: string } | null;
}

export interface WalletTx {
  id: ID;
  type: string;
  amount: number;
  balance: number;
  reference: string | null;
  note: string | null;
  createdAt: ISODate;
}

export interface LoyaltyTx {
  id: ID;
  type: 'earned' | 'converted' | string;
  points: number;
  reference: string | null;
  createdAt: ISODate;
}

export interface AppNotification {
  id: ID;
  title: string;
  body: string;
  type: 'order' | 'promo' | 'system' | 'chat' | 'general' | string;
  data: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: ISODate;
}

// ---------------------------------------------------------------- orders

export type OrderStatus =
  | 'awaiting_payment'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'handover'
  | 'picked_up'
  | 'delivered'
  | 'canceled'
  | 'failed'
  | 'refund_requested'
  | 'refunded';

export type PaymentMethod = 'cod' | 'wallet' | 'digital';
export type OrderType = 'delivery' | 'takeaway' | 'parcel';

export interface OrderLine {
  id: ID;
  itemId: ID | null;
  name: string;
  image: string | null;
  price: number; // unit price incl. variations & add-ons
  discount: number; // unit discount
  quantity: number;
  variation: Array<{ name: string; option: string; price: number }>;
  addons: Addon[];
  total: number;
}

export interface OrderLog {
  id: ID;
  status: string;
  note: string | null;
  actor: string | null;
  createdAt: ISODate;
}

export interface ContactPoint {
  name?: string;
  contactName?: string;
  phone?: string;
  contactPhone?: string;
  address: string;
  details?: string | null;
  label?: string;
  lat: number;
  lng: number;
}

export interface Refund {
  id: ID;
  reason: string;
  note: string | null;
  image: string | null;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  createdAt: ISODate;
}

export interface Order {
  id: ID;
  code: string;
  userId: ID;
  storeId: ID | null;
  moduleId: ID;
  zoneId: ID | null;
  deliveryManId: ID | null;
  orderType: OrderType;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: 'unpaid' | 'paid' | 'refunded' | 'failed';
  subtotal: number;
  itemDiscount: number;
  couponCode: string | null;
  couponDiscount: number;
  tax: number;
  deliveryFee: number;
  serviceFee: number;
  tip: number;
  total: number;
  distanceKm: number | null;
  deliveryAddress: ContactPoint | null;
  senderInfo: ContactPoint | null;
  receiverInfo: ContactPoint | null;
  chargePayer: 'sender' | 'receiver' | null;
  parcelCategory?: { id: ID; name: string; image: string | null };
  note: string | null;
  scheduledAt: ISODate | null;
  otp?: string;
  prescription: string | null;
  processingTime: number | null;
  cancelReason: string | null;
  canceledBy: string | null;
  confirmedAt: ISODate | null;
  processingAt: ISODate | null;
  handoverAt: ISODate | null;
  dmAcceptedAt: ISODate | null;
  pickedUpAt: ISODate | null;
  deliveredAt: ISODate | null;
  canceledAt: ISODate | null;
  createdAt: ISODate;
  updatedAt: ISODate;
  adminCommission?: number;
  storeEarning?: number;
  driverEarning?: number;
  adminDeliveryCommission?: number;
  module?: MiniModule;
  zone?: { id: ID; name: string };
  items?: OrderLine[];
  store?: {
    id: ID;
    name: string;
    slug: string;
    logo: string | null;
    phone: string | null;
    address: string;
    lat: number;
    lng: number;
    ownerId: ID;
    module?: MiniModule;
  };
  deliveryMan?: {
    id: ID;
    userId: ID;
    name?: string;
    phone?: string | null;
    avatar?: string | null;
    rating: number;
    vehicleType: string;
    vehicleNumber: string | null;
    lat: number | null;
    lng: number | null;
  };
  customer?: { id: ID; name: string; phone: string | null; avatar: string | null };
  logs?: OrderLog[];
  refund?: Refund;
  reviews?: Array<{ id: ID; itemId: ID | null; storeId: ID | null; deliveryManId: ID | null; rating: number; comment: string | null }>;
  reviewed?: boolean;
  /** customer detail only */
  payment?: { ref: string; status: string; gateway: string } | null;
}

export interface QuoteLine {
  itemId: ID;
  name: string;
  image: string | null;
  quantity: number;
  unitPrice: number;
  unitDiscount: number;
  variation: Array<{ name: string; option: string; price: number }>;
  addons: Addon[];
  total: number;
  requiresPrescription: boolean;
}

export interface Quote {
  storeId: ID;
  lines: QuoteLine[];
  subtotal: number;
  itemDiscount: number;
  couponCode: string | null;
  couponDiscount: number;
  couponError: string | null;
  freeDelivery: boolean;
  deliveryFeeOriginal: number;
  deliveryFee: number;
  distanceKm: number | null;
  tax: number;
  taxRate: number;
  serviceFee: number;
  tip: number;
  total: number;
  paymentMethods: Record<PaymentMethod, boolean>;
  requiresPrescription: boolean;
  errors: string[];
  warnings: string[];
}

export interface PaymentStart {
  ref: string;
  gateway: 'sandbox' | 'stripe';
  redirectPath?: string;
  redirectUrl?: string;
}

export interface PlaceOrderResponse {
  order: { id: ID; code: string; status: OrderStatus; total: number };
  payment: PaymentStart | null;
}

export interface PaymentView {
  ref: string;
  purpose: 'order' | 'wallet_topup';
  amount: number;
  gateway: string;
  status: 'pending' | 'success' | 'failed' | 'canceled';
  createdAt: ISODate;
  merchant: string;
  order: { id: ID; code: string; status: OrderStatus; orderType: OrderType; storeName?: string } | null;
}

// ---------------------------------------------------------------- chat

export interface ChatParticipant {
  id: ID;
  name: string;
  avatar: string | null;
  kind: 'store' | 'driver' | 'customer' | 'support' | string;
  subtitle?: string | null;
  storeId?: ID;
  phone?: string | null;
}

export interface Conversation {
  id: ID;
  lastMessage: string | null;
  lastMessageAt: ISODate | null;
  unread: number;
  other: ChatParticipant;
}

export interface ChatMessage {
  id: ID;
  conversationId: ID;
  senderId: ID;
  body: string | null;
  image: string | null;
  readAt: ISODate | null;
  createdAt: ISODate;
}

export interface WithdrawRequest {
  id: ID;
  userId: ID;
  type: 'store' | 'driver';
  storeId: ID | null;
  deliveryManId: ID | null;
  amount: number;
  method: BankInfo | string | null;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  processedAt: ISODate | null;
  createdAt: ISODate;
}
