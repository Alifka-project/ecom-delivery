import type { Coupon, Item, Store, Zone } from '@prisma/client';
import { prisma } from '../db.js';
import { badRequest, notFound } from './errors.js';
import { detectZone, roadKm } from './geo.js';
import { formatMoney, getSettings } from './settings.js';
import { isStoreOpen, unitDiscount, type Addon, type Variation } from './serialize.js';
import { isWithinHours, parseJSON, round2 } from './util.js';

export interface CartLineInput {
  itemId: number;
  quantity: number;
  variation?: { name: string; option: string }[];
  addons?: string[];
}

export interface QuoteInput {
  userId?: number;
  storeId: number;
  lines: CartLineInput[];
  orderType: 'delivery' | 'takeaway';
  lat?: number;
  lng?: number;
  couponCode?: string;
  tip?: number;
  scheduledAt?: Date | null;
}

export interface QuoteLine {
  itemId: number;
  name: string;
  image: string | null;
  quantity: number;
  unitPrice: number;
  unitDiscount: number;
  variation: { name: string; option: string; price: number }[];
  addons: Addon[];
  total: number;
  requiresPrescription: boolean;
}

export async function activeCampaignMap(itemIds: number[]) {
  const now = new Date();
  const rows = await prisma.campaignItem.findMany({
    where: { itemId: { in: itemIds }, campaign: { status: true, startAt: { lte: now }, endAt: { gte: now } } },
    include: { campaign: true },
  });
  const map = new Map<number, { id: number; title: string; discount: number; endAt: Date }>();
  for (const r of rows) {
    const cur = map.get(r.itemId);
    if (!cur || r.campaign.discount > cur.discount) {
      map.set(r.itemId, { id: r.campaign.id, title: r.campaign.title, discount: r.campaign.discount, endAt: r.campaign.endAt });
    }
  }
  return map;
}

function priceLine(item: Item, line: CartLineInput, campaignPct?: number): QuoteLine {
  const variations = parseJSON<Variation[]>(item.variations, []);
  const addonDefs = parseJSON<Addon[]>(item.addons, []);
  const chosenVariations: QuoteLine['variation'] = [];
  let variationTotal = 0;
  for (const v of variations) {
    const picked = (line.variation || []).filter((x) => x.name === v.name);
    if (v.required && picked.length === 0) throw badRequest(`Please choose "${v.name}" for ${item.name}`);
    if (v.type === 'single' && picked.length > 1) throw badRequest(`Only one "${v.name}" can be chosen for ${item.name}`);
    for (const p of picked) {
      const opt = v.options.find((o) => o.label === p.option);
      if (!opt) throw badRequest(`"${p.option}" is not available for ${item.name}`);
      variationTotal += Number(opt.price) || 0;
      chosenVariations.push({ name: v.name, option: opt.label, price: Number(opt.price) || 0 });
    }
  }
  const chosenAddons: Addon[] = [];
  let addonTotal = 0;
  for (const name of line.addons || []) {
    const a = addonDefs.find((x) => x.name === name);
    if (!a) throw badRequest(`Add-on "${name}" is not available for ${item.name}`);
    addonTotal += Number(a.price) || 0;
    chosenAddons.push({ name: a.name, price: Number(a.price) || 0 });
  }
  const discountable = item.price + variationTotal;
  const unitPrice = round2(discountable + addonTotal);
  const disc = unitDiscount(discountable, item, campaignPct);
  return {
    itemId: item.id,
    name: item.name,
    image: item.image,
    quantity: line.quantity,
    unitPrice,
    unitDiscount: disc,
    variation: chosenVariations,
    addons: chosenAddons,
    total: round2((unitPrice - disc) * line.quantity),
    requiresPrescription: item.requiresPrescription,
  };
}

export async function validateCoupon(
  code: string,
  ctx: { userId?: number; moduleId: number; storeId?: number; amount: number },
): Promise<{ coupon: Coupon | null; error?: string }> {
  const coupon = await prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  const now = new Date();
  if (!coupon || !coupon.status) return { coupon: null, error: 'This coupon code is not valid' };
  if (coupon.startAt > now) return { coupon: null, error: 'This coupon is not active yet' };
  if (coupon.expireAt < now) return { coupon: null, error: 'This coupon has expired' };
  if (coupon.moduleId && coupon.moduleId !== ctx.moduleId) return { coupon: null, error: 'This coupon is not valid for this category' };
  if (coupon.storeId && coupon.storeId !== ctx.storeId) return { coupon: null, error: 'This coupon is not valid for this store' };
  if (ctx.amount < coupon.minPurchase) {
    const settings = await getSettings();
    return { coupon: null, error: `Add items worth ${formatMoney(coupon.minPurchase - ctx.amount, settings)} more to use this coupon` };
  }
  if (coupon.totalLimit && coupon.usedCount >= coupon.totalLimit) return { coupon: null, error: 'This coupon has reached its usage limit' };
  if (ctx.userId) {
    const used = await prisma.order.count({
      where: { userId: ctx.userId, couponCode: coupon.code, status: { notIn: ['canceled', 'failed', 'awaiting_payment'] } },
    });
    if (used >= coupon.limitPerUser) return { coupon: null, error: 'You have already used this coupon' };
    if (coupon.firstOrderOnly) {
      const orders = await prisma.order.count({ where: { userId: ctx.userId, status: { notIn: ['canceled', 'failed', 'awaiting_payment'] } } });
      if (orders > 0) return { coupon: null, error: 'This coupon is only valid on your first order' };
    }
  }
  return { coupon };
}

export function couponValue(coupon: Coupon, amount: number) {
  if (coupon.type === 'percent') {
    const d = (amount * coupon.discount) / 100;
    return round2(coupon.maxDiscount ? Math.min(d, coupon.maxDiscount) : d);
  }
  if (coupon.type === 'amount') return round2(Math.min(coupon.discount, amount));
  return 0;
}

export function deliveryChargeFor(zone: Zone, km: number) {
  let fee = Math.max(zone.minDeliveryCharge, km * zone.perKmCharge);
  if (zone.maxDeliveryCharge && zone.maxDeliveryCharge > 0) fee = Math.min(fee, zone.maxDeliveryCharge);
  if (zone.surgePercent > 0) fee = fee * (1 + zone.surgePercent / 100);
  return round2(fee);
}

export async function buildQuote(input: QuoteInput) {
  const settings = await getSettings();
  const errors: string[] = [];
  const warnings: string[] = [];

  const store = await prisma.store.findUnique({ where: { id: input.storeId }, include: { zone: true, module: true } });
  if (!store) throw notFound('Store not found');
  if (store.status !== 'approved') errors.push('This store is not accepting orders right now');
  if (!store.module.status) errors.push(`${store.module.name} is temporarily unavailable`);
  const scheduled = input.scheduledAt && input.scheduledAt.getTime() > Date.now() + 10 * 60000;
  if (!isStoreOpen(store) && !scheduled) {
    errors.push(
      store.scheduleOrder && settings.scheduleOrderEnabled
        ? `${store.name} is closed now. Schedule your order for later.`
        : `${store.name} is closed now`,
    );
  }
  if (scheduled && (!store.scheduleOrder || !settings.scheduleOrderEnabled)) errors.push('This store does not accept scheduled orders');

  if (!input.lines.length) throw badRequest('Your cart is empty');
  const items = await prisma.item.findMany({ where: { id: { in: input.lines.map((l) => l.itemId) } } });
  const campaigns = await activeCampaignMap(items.map((i) => i.id));
  const lines: QuoteLine[] = [];
  for (const line of input.lines) {
    const item = items.find((i) => i.id === line.itemId);
    if (!item || item.storeId !== store.id) {
      errors.push('Some items in your cart are no longer available');
      continue;
    }
    if (!item.status) {
      errors.push(`${item.name} is currently unavailable`);
      continue;
    }
    if (item.availableFrom && item.availableTo && !isWithinHours(item.availableFrom, item.availableTo, scheduled && input.scheduledAt ? input.scheduledAt : new Date())) {
      errors.push(`${item.name} is only available from ${item.availableFrom} to ${item.availableTo}`);
    }
    if (line.quantity < 1) throw badRequest('Quantity must be at least 1');
    if (item.maxOrderQty && line.quantity > item.maxOrderQty) errors.push(`You can order at most ${item.maxOrderQty} × ${item.name}`);
    const totalQtyForItem = input.lines.filter((l) => l.itemId === item.id).reduce((s, l) => s + l.quantity, 0);
    if (item.stock !== null && totalQtyForItem > item.stock) {
      errors.push(item.stock > 0 ? `Only ${item.stock} × ${item.name} left in stock` : `${item.name} is out of stock`);
    }
    lines.push(priceLine(item, line, campaigns.get(item.id)?.discount));
  }

  const subtotal = round2(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  const itemDiscount = round2(lines.reduce((s, l) => s + l.unitDiscount * l.quantity, 0));
  const afterItemDiscount = round2(subtotal - itemDiscount);
  if (afterItemDiscount < store.minimumOrder) {
    errors.push(`Minimum order for ${store.name} is ${formatMoney(store.minimumOrder, settings)}. Add ${formatMoney(store.minimumOrder - afterItemDiscount, settings)} more.`);
  }

  // Delivery
  let deliveryFeeOriginal = 0;
  let distanceKm = 0;
  let addressZone: Zone | null = null;
  if (input.orderType === 'delivery') {
    if (!store.delivery) errors.push('This store offers takeaway only');
    if (input.lat === undefined || input.lng === undefined) {
      errors.push('Please choose a delivery address');
    } else {
      addressZone = await detectZone(input.lat, input.lng);
      if (!addressZone) errors.push('Sorry, we do not deliver to this address yet');
      else if (addressZone.id !== store.zoneId) errors.push(`${store.name} does not deliver to the selected address`);
      distanceKm = roadKm(store.lat, store.lng, input.lat, input.lng);
      deliveryFeeOriginal = deliveryChargeFor(store.zone, distanceKm);
    }
  } else if (!store.takeaway) {
    errors.push('This store does not offer takeaway');
  }

  // Coupon
  let couponDiscount = 0;
  let couponError: string | undefined;
  let coupon: Coupon | null = null;
  if (input.couponCode) {
    const res = await validateCoupon(input.couponCode, {
      userId: input.userId,
      moduleId: store.moduleId,
      storeId: store.id,
      amount: afterItemDiscount,
    });
    coupon = res.coupon;
    couponError = res.error;
    if (coupon) {
      if (coupon.type === 'free_delivery' && input.orderType !== 'delivery') {
        couponError = 'Free delivery coupons apply to home delivery orders only';
        coupon = null;
      } else {
        couponDiscount = couponValue(coupon, afterItemDiscount);
      }
    }
  }

  let freeDeliveryBy: 'store' | 'admin' | null = null;
  if (input.orderType === 'delivery' && deliveryFeeOriginal > 0) {
    if (store.freeDelivery) freeDeliveryBy = 'store';
    else if (coupon?.type === 'free_delivery') freeDeliveryBy = 'admin';
    else if (settings.freeDeliveryOver > 0 && afterItemDiscount >= settings.freeDeliveryOver) freeDeliveryBy = 'admin';
  }
  const deliveryFee = freeDeliveryBy ? 0 : deliveryFeeOriginal;
  const taxable = Math.max(0, afterItemDiscount - couponDiscount);
  const tax = round2((taxable * settings.taxRate) / 100);
  const serviceFee = round2(settings.serviceFee || 0);
  const tip = input.orderType === 'delivery' && settings.tipsEnabled ? round2(Math.max(0, input.tip || 0)) : 0;
  const total = round2(taxable + tax + deliveryFee + serviceFee + tip);

  // Earnings split (projected; settled on delivery)
  const couponFundedBy = coupon ? (coupon.storeId ? 'store' : 'admin') : null;
  const commissionBase = Math.max(0, afterItemDiscount - (couponFundedBy === 'store' ? couponDiscount : 0));
  const commissionRate = store.commissionRate ?? settings.defaultCommission;
  const adminCommission = round2((commissionBase * commissionRate) / 100);
  const driverDeliveryEarning = round2(deliveryFeeOriginal * (1 - settings.deliveryCommission / 100));
  const storeEarning = round2(commissionBase - adminCommission + tax - (freeDeliveryBy === 'store' ? deliveryFeeOriginal : 0));
  const adminDeliveryCommission = round2(deliveryFee - driverDeliveryEarning + (freeDeliveryBy === 'store' ? deliveryFeeOriginal : 0));
  const driverEarning = round2(driverDeliveryEarning + tip);

  const zone = addressZone || store.zone;
  const paymentMethods = {
    cod: settings.codEnabled && zone.cod,
    wallet: settings.walletEnabled,
    digital: settings.digitalPaymentEnabled && zone.digitalPayment,
  };

  const requiresPrescription = lines.some((l) => l.requiresPrescription);
  if (requiresPrescription) warnings.push('Some items require a valid prescription. Please upload it before placing the order.');
  if (zone.surgePercent > 0 && input.orderType === 'delivery') {
    warnings.push(zone.surgeMessage || `Delivery fees are ${zone.surgePercent}% higher right now due to high demand`);
  }

  return {
    store,
    lines,
    subtotal,
    itemDiscount,
    couponCode: coupon?.code ?? null,
    couponDiscount,
    couponError,
    couponFundedBy,
    freeDelivery: !!freeDeliveryBy,
    deliveryFeeOriginal,
    deliveryFee,
    distanceKm,
    tax,
    taxRate: settings.taxRate,
    serviceFee,
    tip,
    total,
    adminCommission,
    adminDeliveryCommission,
    storeEarning,
    driverEarning,
    zoneId: zone.id,
    paymentMethods,
    requiresPrescription,
    errors: [...new Set(errors)],
    warnings,
  };
}

export type Quote = Awaited<ReturnType<typeof buildQuote>>;

export const publicQuote = (q: Quote) => ({
  storeId: q.store.id,
  lines: q.lines,
  subtotal: q.subtotal,
  itemDiscount: q.itemDiscount,
  couponCode: q.couponCode,
  couponDiscount: q.couponDiscount,
  couponError: q.couponError,
  freeDelivery: q.freeDelivery,
  deliveryFeeOriginal: q.deliveryFeeOriginal,
  deliveryFee: q.deliveryFee,
  distanceKm: q.distanceKm,
  tax: q.tax,
  taxRate: q.taxRate,
  serviceFee: q.serviceFee,
  tip: q.tip,
  total: q.total,
  paymentMethods: q.paymentMethods,
  requiresPrescription: q.requiresPrescription,
  errors: q.errors,
  warnings: q.warnings,
});

export async function parcelQuote(input: {
  parcelCategoryId: number;
  sender: { lat: number; lng: number };
  receiver: { lat: number; lng: number };
  tip?: number;
}) {
  const settings = await getSettings();
  const errors: string[] = [];
  const category = await prisma.parcelCategory.findUnique({ where: { id: input.parcelCategoryId } });
  if (!category || !category.status) throw notFound('Parcel category not found');
  const zone = await detectZone(input.sender.lat, input.sender.lng);
  if (!zone) errors.push('Pickup location is outside our service area');
  const distanceKm = roadKm(input.sender.lat, input.sender.lng, input.receiver.lat, input.receiver.lng);
  if (distanceKm > 80) errors.push('Parcel deliveries are limited to 80 km');
  const perKm = category.perKmCharge ?? settings.parcelPerKmCharge;
  const min = category.minCharge ?? settings.parcelMinCharge;
  let fee = Math.max(min, distanceKm * perKm);
  if (zone && zone.surgePercent > 0) fee *= 1 + zone.surgePercent / 100;
  const deliveryFee = round2(fee);
  const tip = settings.tipsEnabled ? round2(Math.max(0, input.tip || 0)) : 0;
  const driverDeliveryEarning = round2(deliveryFee * (1 - settings.deliveryCommission / 100));
  return {
    category,
    zone,
    distanceKm,
    deliveryFee,
    tip,
    total: round2(deliveryFee + tip),
    driverEarning: round2(driverDeliveryEarning + tip),
    adminDeliveryCommission: round2(deliveryFee - driverDeliveryEarning),
    paymentMethods: {
      cod: settings.codEnabled && (zone?.cod ?? true),
      wallet: settings.walletEnabled,
      digital: settings.digitalPaymentEnabled && (zone?.digitalPayment ?? true),
    },
    errors,
  };
}
