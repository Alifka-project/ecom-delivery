import type { DeliveryMan, Item, Module, Order, Store, User } from '@prisma/client';
import { isWithinHours, parseJSON, round2 } from './util.js';
import { roadKm } from './geo.js';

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

export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  avatar: u.avatar,
  status: u.status,
  walletBalance: round2(u.walletBalance),
  loyaltyPoints: u.loyaltyPoints,
  referralCode: u.referralCode,
  createdAt: u.createdAt,
});

export const miniModule = (m?: Module | null) =>
  m ? { id: m.id, name: m.name, slug: m.slug, type: m.type, color: m.color, icon: m.icon } : undefined;

export const isStoreOpen = (s: Pick<Store, 'isOpen' | 'opensAt' | 'closesAt'>) =>
  s.isOpen && isWithinHours(s.opensAt, s.closesAt);

export function serializeStore(
  s: Store & { module?: Module | null; zone?: { id: number; name: string } | null },
  ctx: { lat?: number; lng?: number; private?: boolean } = {},
) {
  const base = {
    id: s.id,
    name: s.name,
    slug: s.slug,
    tagline: s.tagline,
    description: s.description,
    logo: s.logo,
    cover: s.cover,
    phone: s.phone,
    email: s.email,
    address: s.address,
    lat: s.lat,
    lng: s.lng,
    moduleId: s.moduleId,
    zoneId: s.zoneId,
    minDeliveryTime: s.minDeliveryTime,
    maxDeliveryTime: s.maxDeliveryTime,
    minimumOrder: s.minimumOrder,
    status: s.status,
    isOpen: s.isOpen,
    opensAt: s.opensAt,
    closesAt: s.closesAt,
    open: isStoreOpen(s),
    featured: s.featured,
    freeDelivery: s.freeDelivery,
    delivery: s.delivery,
    takeaway: s.takeaway,
    scheduleOrder: s.scheduleOrder,
    veg: s.veg,
    nonVeg: s.nonVeg,
    cuisine: s.cuisine,
    rating: round2(s.rating),
    ratingCount: s.ratingCount,
    orderCount: s.orderCount,
    createdAt: s.createdAt,
    module: miniModule(s.module),
    zone: s.zone ? { id: s.zone.id, name: s.zone.name } : undefined,
    distanceKm:
      ctx.lat !== undefined && ctx.lng !== undefined ? roadKm(ctx.lat, ctx.lng, s.lat, s.lng) : undefined,
  };
  if (!ctx.private) return base;
  return {
    ...base,
    ownerId: s.ownerId,
    commissionRate: s.commissionRate,
    walletBalance: round2(s.walletBalance),
    cashInHand: round2(s.cashInHand),
    totalEarning: round2(s.totalEarning),
    bankInfo: parseJSON<Record<string, string> | null>(s.bankInfo, null),
    rejectReason: s.rejectReason,
  };
}

export type CampaignInfo = { id: number; title: string; discount: number; endAt: Date };

export function unitDiscount(
  price: number,
  item: Pick<Item, 'discount' | 'discountType'>,
  campaignPct?: number,
) {
  let d = item.discountType === 'percent' ? (price * item.discount) / 100 : Math.min(item.discount, price);
  if (campaignPct) d = Math.max(d, (price * campaignPct) / 100);
  return round2(Math.max(0, d));
}

export function serializeItem(
  i: Item & {
    store?: (Store & { module?: Module | null }) | null;
    category?: { id: number; name: string } | null;
  },
  campaign?: CampaignInfo,
) {
  const discountAmount = unitDiscount(i.price, i, campaign?.discount);
  return {
    id: i.id,
    storeId: i.storeId,
    moduleId: i.moduleId,
    categoryId: i.categoryId,
    name: i.name,
    description: i.description,
    image: i.image,
    images: parseJSON<string[]>(i.images, []),
    price: round2(i.price),
    discount: i.discount,
    discountType: i.discountType,
    discountAmount,
    finalPrice: round2(i.price - discountAmount),
    unit: i.unit,
    stock: i.stock,
    maxOrderQty: i.maxOrderQty,
    veg: i.veg,
    brand: i.brand,
    requiresPrescription: i.requiresPrescription,
    variations: parseJSON<Variation[]>(i.variations, []),
    addons: parseJSON<Addon[]>(i.addons, []),
    availableFrom: i.availableFrom,
    availableTo: i.availableTo,
    status: i.status,
    isRecommended: i.isRecommended,
    rating: round2(i.rating),
    ratingCount: i.ratingCount,
    orderCount: i.orderCount,
    createdAt: i.createdAt,
    campaign: campaign ? { id: campaign.id, title: campaign.title, discount: campaign.discount, endAt: campaign.endAt } : undefined,
    category: i.category ? { id: i.category.id, name: i.category.name } : undefined,
    store: i.store
      ? {
          id: i.store.id,
          name: i.store.name,
          slug: i.store.slug,
          logo: i.store.logo,
          open: isStoreOpen(i.store),
          minDeliveryTime: i.store.minDeliveryTime,
          maxDeliveryTime: i.store.maxDeliveryTime,
          rating: round2(i.store.rating),
          freeDelivery: i.store.freeDelivery,
          minimumOrder: i.store.minimumOrder,
          moduleId: i.store.moduleId,
          zoneId: i.store.zoneId,
        }
      : undefined,
  };
}

export const serializeDriver = (
  d: DeliveryMan & { user?: User | null; zone?: { id: number; name: string } | null },
  privateView = false,
) => ({
  id: d.id,
  userId: d.userId,
  name: d.user?.name,
  phone: d.user?.phone,
  email: privateView ? d.user?.email : undefined,
  avatar: d.user?.avatar,
  zoneId: d.zoneId,
  zone: d.zone ? { id: d.zone.id, name: d.zone.name } : undefined,
  vehicleType: d.vehicleType,
  vehicleNumber: d.vehicleNumber,
  status: d.status,
  isOnline: d.isOnline,
  lat: d.lat,
  lng: d.lng,
  locationUpdatedAt: d.locationUpdatedAt,
  rating: round2(d.rating),
  ratingCount: d.ratingCount,
  orderCount: d.orderCount,
  createdAt: d.createdAt,
  ...(privateView
    ? {
        identityType: d.identityType,
        identityNumber: d.identityNumber,
        identityImage: d.identityImage,
        walletBalance: round2(d.walletBalance),
        cashInHand: round2(d.cashInHand),
        totalEarning: round2(d.totalEarning),
        bankInfo: parseJSON<Record<string, string> | null>(d.bankInfo, null),
        rejectReason: d.rejectReason,
      }
    : {}),
});

type OrderWith = Order & {
  items?: Array<{ id: number; itemId: number | null; name: string; image: string | null; price: number; discount: number; quantity: number; variation: string; addons: string; total: number }>;
  store?: (Store & { module?: Module | null }) | null;
  deliveryMan?: (DeliveryMan & { user?: User | null }) | null;
  user?: User | null;
  module?: Module | null;
  logs?: Array<{ id: number; status: string; note: string | null; actor: string | null; createdAt: Date }>;
  refund?: { id: number; reason: string; note: string | null; image: string | null; amount: number; status: string; adminNote: string | null; createdAt: Date } | null;
  reviews?: Array<{ id: number; itemId: number | null; storeId: number | null; deliveryManId: number | null; rating: number; comment: string | null }>;
  parcelCategory?: { id: number; name: string; image: string | null } | null;
  zone?: { id: number; name: string } | null;
};

export type OrderViewer = 'customer' | 'store' | 'driver' | 'admin';

export function serializeOrder(o: OrderWith, viewer: OrderViewer) {
  return {
    id: o.id,
    code: o.code,
    userId: o.userId,
    storeId: o.storeId,
    moduleId: o.moduleId,
    zoneId: o.zoneId,
    deliveryManId: o.deliveryManId,
    orderType: o.orderType,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    subtotal: round2(o.subtotal),
    itemDiscount: round2(o.itemDiscount),
    couponCode: o.couponCode,
    couponDiscount: round2(o.couponDiscount),
    tax: round2(o.tax),
    deliveryFee: round2(o.deliveryFee),
    serviceFee: round2(o.serviceFee),
    tip: round2(o.tip),
    total: round2(o.total),
    distanceKm: o.distanceKm,
    deliveryAddress: parseJSON<Record<string, unknown> | null>(o.deliveryAddress, null),
    senderInfo: parseJSON<Record<string, unknown> | null>(o.senderInfo, null),
    receiverInfo: parseJSON<Record<string, unknown> | null>(o.receiverInfo, null),
    chargePayer: o.chargePayer,
    parcelCategory: o.parcelCategory ? { id: o.parcelCategory.id, name: o.parcelCategory.name, image: o.parcelCategory.image } : undefined,
    note: o.note,
    scheduledAt: o.scheduledAt,
    otp: viewer === 'customer' || viewer === 'admin' ? o.otp : undefined,
    prescription: o.prescription,
    processingTime: o.processingTime,
    cancelReason: o.cancelReason,
    canceledBy: o.canceledBy,
    confirmedAt: o.confirmedAt,
    processingAt: o.processingAt,
    handoverAt: o.handoverAt,
    dmAcceptedAt: o.dmAcceptedAt,
    pickedUpAt: o.pickedUpAt,
    deliveredAt: o.deliveredAt,
    canceledAt: o.canceledAt,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    ...(viewer === 'store' || viewer === 'admin'
      ? { adminCommission: round2(o.adminCommission), storeEarning: round2(o.storeEarning) }
      : {}),
    ...(viewer === 'driver' || viewer === 'admin' ? { driverEarning: round2(o.driverEarning) } : {}),
    ...(viewer === 'admin' ? { adminDeliveryCommission: round2(o.adminDeliveryCommission) } : {}),
    module: miniModule(o.module),
    zone: o.zone ? { id: o.zone.id, name: o.zone.name } : undefined,
    items: o.items?.map((it) => ({
      id: it.id,
      itemId: it.itemId,
      name: it.name,
      image: it.image,
      price: round2(it.price),
      discount: round2(it.discount),
      quantity: it.quantity,
      variation: parseJSON<Array<{ name: string; option: string; price: number }>>(it.variation, []),
      addons: parseJSON<Addon[]>(it.addons, []),
      total: round2(it.total),
    })),
    store: o.store
      ? {
          id: o.store.id,
          name: o.store.name,
          slug: o.store.slug,
          logo: o.store.logo,
          phone: o.store.phone,
          address: o.store.address,
          lat: o.store.lat,
          lng: o.store.lng,
          ownerId: o.store.ownerId,
          module: miniModule(o.store.module),
        }
      : undefined,
    deliveryMan: o.deliveryMan
      ? {
          id: o.deliveryMan.id,
          userId: o.deliveryMan.userId,
          name: o.deliveryMan.user?.name,
          phone: o.deliveryMan.user?.phone,
          avatar: o.deliveryMan.user?.avatar,
          rating: round2(o.deliveryMan.rating),
          vehicleType: o.deliveryMan.vehicleType,
          vehicleNumber: o.deliveryMan.vehicleNumber,
          lat: o.deliveryMan.lat,
          lng: o.deliveryMan.lng,
        }
      : undefined,
    customer:
      o.user && viewer !== 'customer'
        ? { id: o.user.id, name: o.user.name, phone: o.user.phone, avatar: o.user.avatar }
        : undefined,
    logs: o.logs?.map((l) => ({ id: l.id, status: l.status, note: l.note, actor: l.actor, createdAt: l.createdAt })),
    refund: o.refund ?? undefined,
    reviews: o.reviews,
    reviewed: o.reviews ? o.reviews.length > 0 : undefined,
  };
}

export const orderInclude = {
  items: true,
  store: { include: { module: true } },
  deliveryMan: { include: { user: true } },
  user: true,
  module: true,
  zone: true,
  logs: { orderBy: { createdAt: 'asc' as const } },
  refund: true,
  reviews: true,
  parcelCategory: true,
};
