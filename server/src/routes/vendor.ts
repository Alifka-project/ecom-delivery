import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { requireVendor } from '../middleware/auth.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { detectZone } from '../lib/geo.js';
import { notifyAdmins } from '../lib/notify.js';
import { storeUpdateStatus } from '../lib/orderFlow.js';
import { activeCampaignMap } from '../lib/pricing.js';
import { formatMoney, getSettings } from '../lib/settings.js';
import { orderInclude, serializeItem, serializeOrder, serializeStore } from '../lib/serialize.js';
import { dateKey, daysAgo, idParam, paged, pageParams, qNum, qStr, round2, startOfDay, validate } from '../lib/util.js';
import { sessionPayload } from './auth.js';

const router = Router();

// Store status is visible even before approval
router.get('/vendor/status', requireVendor(true), async (req, res) => {
  res.json(await sessionPayload(req.user!.id));
});

router.use('/vendor', requireVendor());

// ----------------------------------------------------------------------------
// Store profile & settings

router.get('/vendor/store', async (req, res) => {
  const store = await prisma.store.findUniqueOrThrow({ where: { id: req.store!.id }, include: { module: true, zone: true } });
  res.json(serializeStore(store, { private: true }));
});

const hhmm = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm');

router.put('/vendor/store', async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).max(80).optional(),
      tagline: z.string().trim().max(120).optional().nullable(),
      description: z.string().trim().max(1000).optional().nullable(),
      logo: z.string().optional().nullable(),
      cover: z.string().optional().nullable(),
      phone: z.string().trim().max(20).optional().nullable(),
      email: z.string().trim().email().optional().or(z.literal('')).nullable(),
      address: z.string().trim().min(3).optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
      minDeliveryTime: z.number().int().min(5).max(240).optional(),
      maxDeliveryTime: z.number().int().min(5).max(300).optional(),
      minimumOrder: z.number().min(0).optional(),
      opensAt: hhmm.optional(),
      closesAt: hhmm.optional(),
      freeDelivery: z.boolean().optional(),
      delivery: z.boolean().optional(),
      takeaway: z.boolean().optional(),
      scheduleOrder: z.boolean().optional(),
      veg: z.boolean().optional(),
      nonVeg: z.boolean().optional(),
      cuisine: z.string().trim().max(120).optional().nullable(),
      bankInfo: z.object({ bankName: z.string(), accountName: z.string(), accountNumber: z.string() }).optional().nullable(),
    }),
    req.body,
  );
  const { bankInfo, ...rest } = body;
  const data: Prisma.StoreUpdateInput = { ...rest };
  if (body.email === '') data.email = null;
  if (bankInfo !== undefined) data.bankInfo = bankInfo ? JSON.stringify(bankInfo) : null;
  if (body.lat !== undefined && body.lng !== undefined) {
    const zone = await detectZone(body.lat, body.lng);
    if (!zone) throw badRequest('The new location is outside our service zones');
    data.zone = { connect: { id: zone.id } };
  }
  if (!(body.delivery ?? req.store!.delivery) && !(body.takeaway ?? req.store!.takeaway)) throw badRequest('Enable at least delivery or takeaway');
  const store = await prisma.store.update({ where: { id: req.store!.id }, data, include: { module: true, zone: true } });
  res.json(serializeStore(store, { private: true }));
});

router.post('/vendor/store/toggle-open', async (req, res) => {
  const store = await prisma.store.update({ where: { id: req.store!.id }, data: { isOpen: !req.store!.isOpen }, include: { module: true, zone: true } });
  res.json(serializeStore(store, { private: true }));
});

// ----------------------------------------------------------------------------
// Dashboard

router.get('/vendor/dashboard', async (req, res) => {
  const storeId = req.store!.id;
  const days = Math.min(365, Math.max(7, qNum(req.query.days) || 30));
  const since = daysAgo(days - 1);
  const today = startOfDay();
  const [statusCounts, todayOrders, todayEarning, delivered, recent, topItems, store, pendingReviews] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], where: { storeId }, _count: { _all: true } }),
    prisma.order.count({ where: { storeId, createdAt: { gte: today }, status: { not: 'awaiting_payment' } } }),
    prisma.order.aggregate({ where: { storeId, status: 'delivered', deliveredAt: { gte: today } }, _sum: { storeEarning: true } }),
    prisma.order.findMany({ where: { storeId, status: 'delivered', deliveredAt: { gte: since } }, select: { deliveredAt: true, storeEarning: true, total: true } }),
    prisma.order.findMany({ where: { storeId, status: { not: 'awaiting_payment' } }, include: { user: true, items: true }, orderBy: { createdAt: 'desc' }, take: 8 }),
    prisma.item.findMany({ where: { storeId }, orderBy: { orderCount: 'desc' }, take: 6 }),
    prisma.store.findUniqueOrThrow({ where: { id: storeId } }),
    prisma.review.count({ where: { storeId, deliveryManId: null, reply: null } }),
  ]);
  const series: { date: string; orders: number; earning: number; sales: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = daysAgo(i);
    const key = dateKey(d);
    const dayRows = delivered.filter((o) => o.deliveredAt && startOfDay(o.deliveredAt).getTime() === d.getTime());
    series.push({
      date: key,
      orders: dayRows.length,
      earning: round2(dayRows.reduce((s, o) => s + o.storeEarning, 0)),
      sales: round2(dayRows.reduce((s, o) => s + o.total, 0)),
    });
  }
  const count = (s: string) => statusCounts.find((c) => c.status === s)?._count._all || 0;
  res.json({
    counts: {
      pending: count('pending'),
      confirmed: count('confirmed'),
      processing: count('processing'),
      handover: count('handover'),
      picked_up: count('picked_up'),
      delivered: count('delivered'),
      canceled: count('canceled'),
      refunded: count('refunded') + count('refund_requested'),
      total: statusCounts.filter((c) => c.status !== 'awaiting_payment').reduce((s, c) => s + c._count._all, 0),
    },
    today: { orders: todayOrders, earning: round2(todayEarning._sum.storeEarning || 0) },
    wallet: { balance: round2(store.walletBalance), totalEarning: round2(store.totalEarning), cashInHand: round2(store.cashInHand) },
    rating: { value: round2(store.rating), count: store.ratingCount, unanswered: pendingReviews },
    series,
    recentOrders: recent.map((o) => serializeOrder(o, 'store')),
    topItems: topItems.map((i) => serializeItem(i)),
  });
});

// ----------------------------------------------------------------------------
// Orders

const STATUS_GROUPS: Record<string, string[]> = {
  pending: ['pending'],
  confirmed: ['confirmed'],
  processing: ['processing'],
  handover: ['handover'],
  picked_up: ['picked_up'],
  delivered: ['delivered'],
  canceled: ['canceled', 'failed'],
  refund: ['refund_requested', 'refunded'],
  active: ['pending', 'confirmed', 'processing', 'handover', 'picked_up'],
};

router.get('/vendor/orders', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const status = qStr(req.query.status);
  const q = qStr(req.query.q);
  const scheduled = req.query.scheduled === '1';
  const where: Prisma.OrderWhereInput = {
    storeId: req.store!.id,
    status: status && STATUS_GROUPS[status] ? { in: STATUS_GROUPS[status] } : { not: 'awaiting_payment' },
    ...(scheduled ? { scheduledAt: { gt: new Date() } } : {}),
    ...(q ? { OR: [{ code: { contains: q } }, { user: { name: { contains: q } } }, { user: { phone: { contains: q } } }] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    prisma.order.findMany({ where, include: { user: true, items: true, deliveryMan: { include: { user: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ['status'], where: { storeId: req.store!.id }, _count: { _all: true } }),
  ]);
  const tabCounts = Object.fromEntries(
    Object.entries(STATUS_GROUPS).map(([k, list]) => [k, counts.filter((c) => list.includes(c.status)).reduce((s, c) => s + c._count._all, 0)]),
  );
  res.json({ ...paged(rows.map((o) => serializeOrder(o, 'store')), total, page, limit), counts: tabCounts });
});

router.get('/vendor/orders/:id', async (req, res) => {
  const order = await prisma.order.findFirst({ where: { id: idParam(req), storeId: req.store!.id }, include: orderInclude });
  if (!order || order.status === 'awaiting_payment') throw notFound('Order not found');
  res.json(serializeOrder(order, 'store'));
});

router.post('/vendor/orders/:id/status', async (req, res) => {
  const body = validate(
    z.object({
      status: z.enum(['confirmed', 'processing', 'handover', 'delivered', 'canceled']),
      processingTime: z.number().int().min(1).max(240).optional(),
      reason: z.string().trim().max(200).optional(),
      otp: z.string().trim().optional(),
    }),
    req.body,
  );
  await storeUpdateStatus(req.store!.id, idParam(req), body.status, body);
  const order = await prisma.order.findUniqueOrThrow({ where: { id: idParam(req) }, include: orderInclude });
  res.json(serializeOrder(order, 'store'));
});

// ----------------------------------------------------------------------------
// Items

const variationSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(['single', 'multi']).default('single'),
  required: z.boolean().default(false),
  options: z.array(z.object({ label: z.string().trim().min(1).max(40), price: z.coerce.number().min(0) })).min(1),
});

export const itemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  categoryId: z.number().int().optional().nullable(),
  image: z.string().optional().nullable(),
  images: z.array(z.string()).max(8).optional(),
  price: z.coerce.number().min(0),
  discount: z.coerce.number().min(0).default(0),
  discountType: z.enum(['percent', 'amount']).default('percent'),
  unit: z.string().trim().max(30).optional().nullable(),
  stock: z.number().int().min(0).optional().nullable(),
  maxOrderQty: z.number().int().min(1).optional().nullable(),
  veg: z.boolean().optional(),
  brand: z.string().trim().max(60).optional().nullable(),
  requiresPrescription: z.boolean().optional(),
  variations: z.array(variationSchema).optional(),
  addons: z.array(z.object({ name: z.string().trim().min(1).max(60), price: z.coerce.number().min(0) })).optional(),
  availableFrom: z.string().optional().nullable(),
  availableTo: z.string().optional().nullable(),
  status: z.boolean().optional(),
  isRecommended: z.boolean().optional(),
});

export function itemData(body: Partial<z.infer<typeof itemSchema>>) {
  const { variations, addons, images, ...rest } = body;
  if (rest.discountType === 'percent' && (rest.discount ?? 0) > 100) throw badRequest('Discount cannot exceed 100%');
  if (rest.discountType === 'amount' && rest.price !== undefined && (rest.discount ?? 0) > rest.price) throw badRequest('Discount cannot exceed the price');
  return {
    ...rest,
    ...(variations !== undefined ? { variations: JSON.stringify(variations) } : {}),
    ...(addons !== undefined ? { addons: JSON.stringify(addons) } : {}),
    ...(images !== undefined ? { images: JSON.stringify(images) } : {}),
  };
}

router.get('/vendor/items', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const q = qStr(req.query.q);
  const categoryId = qNum(req.query.categoryId);
  const status = qStr(req.query.status);
  const where: Prisma.ItemWhereInput = {
    storeId: req.store!.id,
    ...(q ? { name: { contains: q } } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(status === 'active' ? { status: true } : status === 'inactive' ? { status: false } : {}),
    ...(status === 'low_stock' ? { stock: { lte: 5 } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.item.findMany({ where, include: { category: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.item.count({ where }),
  ]);
  const cmap = await activeCampaignMap(rows.map((r) => r.id));
  res.json(paged(rows.map((i) => serializeItem(i, cmap.get(i.id))), total, page, limit));
});

router.get('/vendor/items/:id', async (req, res) => {
  const item = await prisma.item.findFirst({ where: { id: idParam(req), storeId: req.store!.id }, include: { category: true } });
  if (!item) throw notFound('Item not found');
  res.json(serializeItem(item));
});

router.post('/vendor/items', async (req, res) => {
  const body = validate(itemSchema, req.body);
  if (body.categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: body.categoryId, moduleId: req.store!.moduleId } });
    if (!cat) throw badRequest('Choose a valid category');
  }
  const item = await prisma.item.create({
    data: { ...itemData(body), storeId: req.store!.id, moduleId: req.store!.moduleId } as Prisma.ItemUncheckedCreateInput,
    include: { category: true },
  });
  res.status(201).json(serializeItem(item));
});

router.put('/vendor/items/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.item.findFirst({ where: { id, storeId: req.store!.id } });
  if (!existing) throw notFound('Item not found');
  const body = validate(itemSchema.partial(), req.body);
  const item = await prisma.item.update({ where: { id }, data: itemData({ price: existing.price, ...body }) as Prisma.ItemUncheckedUpdateInput, include: { category: true } });
  res.json(serializeItem(item));
});

router.patch('/vendor/items/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.item.findFirst({ where: { id, storeId: req.store!.id } });
  if (!existing) throw notFound('Item not found');
  const body = validate(z.object({ status: z.boolean().optional(), stock: z.number().int().min(0).nullable().optional(), isRecommended: z.boolean().optional() }), req.body);
  const item = await prisma.item.update({ where: { id }, data: body, include: { category: true } });
  res.json(serializeItem(item));
});

router.delete('/vendor/items/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.item.findFirst({ where: { id, storeId: req.store!.id } });
  if (!existing) throw notFound('Item not found');
  await prisma.item.delete({ where: { id } });
  res.json({ ok: true });
});

router.get('/vendor/categories', async (req, res) => {
  const cats = await prisma.category.findMany({
    where: { moduleId: req.store!.moduleId, status: true },
    orderBy: [{ parentId: 'asc' }, { priority: 'desc' }, { name: 'asc' }],
  });
  const counts = await prisma.item.groupBy({ by: ['categoryId'], where: { storeId: req.store!.id }, _count: { _all: true } });
  res.json(cats.map((c) => ({ ...c, itemCount: counts.find((x) => x.categoryId === c.id)?._count._all || 0 })));
});

// ----------------------------------------------------------------------------
// Coupons (store-funded)

const couponSchema = z.object({
  code: z.string().trim().min(3).max(20).transform((s) => s.toUpperCase()),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().nullable(),
  type: z.enum(['percent', 'amount', 'free_delivery']),
  discount: z.coerce.number().min(0).default(0),
  maxDiscount: z.coerce.number().min(0).optional().nullable(),
  minPurchase: z.coerce.number().min(0).default(0),
  limitPerUser: z.coerce.number().int().min(1).default(1),
  totalLimit: z.coerce.number().int().min(1).optional().nullable(),
  firstOrderOnly: z.boolean().optional(),
  startAt: z.coerce.date(),
  expireAt: z.coerce.date(),
  status: z.boolean().optional(),
});
export { couponSchema };

/** Rules that need the whole coupon (checked again on edits, against the saved values). */
export function checkCoupon(c: { type: string; discount: number; startAt: Date; expireAt: Date }) {
  if (c.type === 'percent' && c.discount > 100) throw badRequest('A percentage discount can be at most 100%');
  if (c.type !== 'free_delivery' && c.discount <= 0) throw badRequest('Enter the discount value');
  if (c.expireAt <= c.startAt) throw badRequest('Expiry must be after the start date');
}

router.get('/vendor/coupons', async (req, res) => {
  res.json(await prisma.coupon.findMany({ where: { storeId: req.store!.id }, orderBy: { createdAt: 'desc' } }));
});

router.post('/vendor/coupons', async (req, res) => {
  const body = validate(couponSchema, req.body);
  checkCoupon(body);
  if (await prisma.coupon.findUnique({ where: { code: body.code } })) throw conflict('This coupon code is already taken');
  const coupon = await prisma.coupon.create({ data: { ...body, storeId: req.store!.id, moduleId: req.store!.moduleId, createdBy: 'vendor' } });
  res.status(201).json(coupon);
});

router.put('/vendor/coupons/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.coupon.findFirst({ where: { id, storeId: req.store!.id } });
  if (!existing) throw notFound('Coupon not found');
  const body = validate(couponSchema.partial(), req.body);
  checkCoupon({ ...existing, ...body });
  if (body.code && body.code !== existing.code && (await prisma.coupon.findUnique({ where: { code: body.code } }))) throw conflict('This coupon code is already taken');
  res.json(await prisma.coupon.update({ where: { id }, data: body }));
});

router.delete('/vendor/coupons/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.coupon.findFirst({ where: { id, storeId: req.store!.id } });
  if (!existing) throw notFound('Coupon not found');
  await prisma.coupon.delete({ where: { id } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Reviews

router.get('/vendor/reviews', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const where: Prisma.ReviewWhereInput = { storeId: req.store!.id, deliveryManId: null };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include: { user: true, item: true, order: { select: { code: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.review.count({ where }),
  ]);
  res.json(
    paged(
      rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        reply: r.reply,
        createdAt: r.createdAt,
        orderCode: r.order.code,
        item: r.item ? { id: r.item.id, name: r.item.name, image: r.item.image } : null,
        user: { name: r.user.name, avatar: r.user.avatar },
      })),
      total,
      page,
      limit,
    ),
  );
});

router.post('/vendor/reviews/:id/reply', async (req, res) => {
  const body = validate(z.object({ reply: z.string().trim().min(1).max(500) }), req.body);
  const review = await prisma.review.findFirst({ where: { id: idParam(req), storeId: req.store!.id } });
  if (!review) throw notFound('Review not found');
  res.json(await prisma.review.update({ where: { id: review.id }, data: { reply: body.reply } }));
});

// ----------------------------------------------------------------------------
// Wallet & withdrawals

router.get('/vendor/wallet', async (req, res) => {
  const storeId = req.store!.id;
  const { page, limit, skip } = pageParams(req, 15);
  const [store, earnings, earningsTotal, withdrawals, pendingAgg] = await Promise.all([
    prisma.store.findUniqueOrThrow({ where: { id: storeId } }),
    prisma.order.findMany({
      where: { storeId, status: { in: ['delivered', 'refunded', 'refund_requested'] } },
      select: { id: true, code: true, total: true, storeEarning: true, adminCommission: true, paymentMethod: true, deliveredAt: true, status: true },
      orderBy: { deliveredAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where: { storeId, status: { in: ['delivered', 'refunded', 'refund_requested'] } } }),
    prisma.withdrawRequest.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.withdrawRequest.aggregate({ where: { storeId, status: 'pending' }, _sum: { amount: true } }),
  ]);
  const pending = round2(pendingAgg._sum.amount || 0);
  res.json({
    balance: round2(store.walletBalance),
    withdrawable: round2(Math.max(0, store.walletBalance - pending)),
    pendingWithdraw: pending,
    totalEarning: round2(store.totalEarning),
    cashInHand: round2(store.cashInHand),
    bankInfo: store.bankInfo ? JSON.parse(store.bankInfo) : null,
    withdrawals: withdrawals.map((w) => ({ ...w, method: JSON.parse(w.method) })),
    earnings: paged(earnings, earningsTotal, page, limit),
  });
});

router.post('/vendor/withdraw', async (req, res) => {
  const body = validate(
    z.object({
      amount: z.coerce.number().positive(),
      method: z.object({ bankName: z.string().trim().min(2), accountName: z.string().trim().min(2), accountNumber: z.string().trim().min(4) }),
    }),
    req.body,
  );
  const store = await prisma.store.findUniqueOrThrow({ where: { id: req.store!.id } });
  const pending = (await prisma.withdrawRequest.aggregate({ where: { storeId: store.id, status: 'pending' }, _sum: { amount: true } }))._sum.amount || 0;
  if (body.amount > store.walletBalance - pending + 1e-9) throw badRequest('Amount exceeds your withdrawable balance');
  const w = await prisma.withdrawRequest.create({
    data: { userId: req.user!.id, type: 'store', storeId: store.id, amount: round2(body.amount), method: JSON.stringify(body.method) },
  });
  await prisma.store.update({ where: { id: store.id }, data: { bankInfo: JSON.stringify(body.method) } });
  await notifyAdmins({ title: 'Withdrawal request', body: `${store.name} requested a withdrawal of ${formatMoney(body.amount, await getSettings())}.`, type: 'system', data: { withdrawId: w.id } });
  res.status(201).json(w);
});

// ----------------------------------------------------------------------------
// Campaigns (join the platform's flash sales)

router.get('/vendor/campaigns', async (req, res) => {
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { moduleId: req.store!.moduleId, status: true, endAt: { gte: now } },
    include: { items: { include: { item: true } } },
    orderBy: { startAt: 'asc' },
  });
  res.json(
    campaigns.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      image: c.image,
      discount: c.discount,
      startAt: c.startAt,
      endAt: c.endAt,
      running: c.startAt <= now,
      joinedItemIds: c.items.filter((ci) => ci.item.storeId === req.store!.id).map((ci) => ci.itemId),
      totalItems: c.items.length,
    })),
  );
});

router.post('/vendor/campaigns/:id/items', async (req, res) => {
  const body = validate(z.object({ itemIds: z.array(z.number().int()) }), req.body);
  const campaign = await prisma.campaign.findFirst({ where: { id: idParam(req), moduleId: req.store!.moduleId } });
  if (!campaign) throw notFound('Campaign not found');
  const own = await prisma.item.findMany({ where: { storeId: req.store!.id }, select: { id: true } });
  const ownIds = own.map((i) => i.id);
  const wanted = body.itemIds.filter((id) => ownIds.includes(id));
  await prisma.$transaction([
    prisma.campaignItem.deleteMany({ where: { campaignId: campaign.id, itemId: { in: ownIds, notIn: wanted } } }),
    ...wanted.map((itemId) =>
      prisma.campaignItem.upsert({
        where: { campaignId_itemId: { campaignId: campaign.id, itemId } },
        create: { campaignId: campaign.id, itemId },
        update: {},
      }),
    ),
  ]);
  res.json({ ok: true, joined: wanted.length });
});

export default router;
