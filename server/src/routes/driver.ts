import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { requireDriver } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { roadKm } from '../lib/geo.js';
import { notifyAdmins } from '../lib/notify.js';
import { DRIVER_ACTIVE, driverAccept, driverDeliver, driverPickup } from '../lib/orderFlow.js';
import { publishDriverLocation } from '../lib/realtime.js';
import { formatMoney, getSettings } from '../lib/settings.js';
import { orderInclude, serializeDriver, serializeOrder } from '../lib/serialize.js';
import { dateKey, daysAgo, idParam, paged, pageParams, parseJSON, round2, startOfDay, validate } from '../lib/util.js';
import { sessionPayload } from './auth.js';

const router = Router();

router.get('/driver/status', requireDriver(true), async (req, res) => {
  res.json(await sessionPayload(req.user!.id));
});

router.use('/driver', requireDriver());

const pointOf = (o: { storeId: number | null; store?: { lat: number; lng: number } | null; senderInfo: string | null }) => {
  if (o.store) return { lat: o.store.lat, lng: o.store.lng };
  const s = parseJSON<{ lat: number; lng: number } | null>(o.senderInfo, null);
  return s;
};

router.get('/driver/me', async (req, res) => {
  const dm = await prisma.deliveryMan.findUniqueOrThrow({ where: { id: req.deliveryMan!.id }, include: { user: true, zone: true } });
  const today = startOfDay();
  const [todayAgg, active, delivered, weekRows, settings] = await Promise.all([
    prisma.order.aggregate({ where: { deliveryManId: dm.id, status: 'delivered', deliveredAt: { gte: today } }, _sum: { driverEarning: true }, _count: { _all: true } }),
    prisma.order.count({ where: { deliveryManId: dm.id, status: { in: DRIVER_ACTIVE } } }),
    prisma.order.count({ where: { deliveryManId: dm.id, status: 'delivered' } }),
    prisma.order.findMany({
      where: { deliveryManId: dm.id, status: 'delivered', deliveredAt: { gte: daysAgo(6) } },
      select: { deliveredAt: true, driverEarning: true },
    }),
    getSettings(),
  ]);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = daysAgo(6 - i);
    const rows = weekRows.filter((r) => r.deliveredAt && startOfDay(r.deliveredAt).getTime() === d.getTime());
    return { date: dateKey(d), earning: round2(rows.reduce((s, r) => s + r.driverEarning, 0)), orders: rows.length };
  });
  res.json({
    profile: serializeDriver(dm, true),
    stats: {
      todayEarning: round2(todayAgg._sum.driverEarning || 0),
      todayOrders: todayAgg._count._all,
      activeOrders: active,
      maxActiveOrders: settings.dmMaxActiveOrders,
      totalDelivered: delivered,
    },
    week,
  });
});

router.post('/driver/online', async (req, res) => {
  const body = validate(z.object({ isOnline: z.boolean(), lat: z.number().optional(), lng: z.number().optional() }), req.body);
  if (!body.isOnline) {
    const active = await prisma.order.count({ where: { deliveryManId: req.deliveryMan!.id, status: 'picked_up' } });
    if (active) throw badRequest('Finish your ongoing deliveries before going offline');
  }
  const dm = await prisma.deliveryMan.update({
    where: { id: req.deliveryMan!.id },
    data: { isOnline: body.isOnline, ...(body.lat !== undefined && body.lng !== undefined ? { lat: body.lat, lng: body.lng, locationUpdatedAt: new Date() } : {}) },
    include: { user: true, zone: true },
  });
  res.json(serializeDriver(dm, true));
});

router.post('/driver/location', async (req, res) => {
  const body = validate(z.object({ lat: z.number(), lng: z.number() }), req.body);
  await publishDriverLocation(req.deliveryMan!.id, body.lat, body.lng);
  res.json({ ok: true });
});

router.get('/driver/orders/available', async (req, res) => {
  const dm = req.deliveryMan!;
  const settings = await getSettings();
  const storeStatuses = settings.orderConfirmationModel === 'deliveryman' ? ['pending', 'confirmed', 'processing', 'handover'] : ['confirmed', 'processing', 'handover'];
  const rows = await prisma.order.findMany({
    where: {
      zoneId: dm.zoneId,
      deliveryManId: null,
      OR: [
        { orderType: 'delivery', status: { in: storeStatuses } },
        { orderType: 'parcel', status: 'pending' },
      ],
    },
    include: { store: { include: { module: true } }, items: true, module: true, parcelCategory: true },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });
  res.json(
    rows.map((o) => {
      const pickup = pointOf(o);
      return {
        ...serializeOrder(o, 'driver'),
        pickupDistanceKm: pickup && dm.lat !== null && dm.lng !== null ? roadKm(dm.lat, dm.lng, pickup.lat, pickup.lng) : null,
      };
    }),
  );
});

router.get('/driver/orders/active', async (req, res) => {
  const rows = await prisma.order.findMany({
    where: { deliveryManId: req.deliveryMan!.id, status: { in: DRIVER_ACTIVE } },
    include: orderInclude,
    orderBy: { dmAcceptedAt: 'asc' },
  });
  res.json(rows.map((o) => serializeOrder(o, 'driver')));
});

router.get('/driver/orders/history', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 15);
  const where: Prisma.OrderWhereInput = { deliveryManId: req.deliveryMan!.id, status: { notIn: DRIVER_ACTIVE } };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, include: { store: true, items: true, module: true, parcelCategory: true }, orderBy: { updatedAt: 'desc' }, skip, take: limit }),
    prisma.order.count({ where }),
  ]);
  res.json(paged(rows.map((o) => serializeOrder(o, 'driver')), total, page, limit));
});

router.get('/driver/orders/:id', async (req, res) => {
  const dm = req.deliveryMan!;
  const order = await prisma.order.findUnique({ where: { id: idParam(req) }, include: orderInclude });
  if (!order) throw notFound('Order not found');
  const isMine = order.deliveryManId === dm.id;
  const isAvailable = !order.deliveryManId && order.zoneId === dm.zoneId && order.orderType !== 'takeaway';
  if (!isMine && !isAvailable) throw notFound('Order not found');
  res.json({ ...serializeOrder(order, 'driver'), assignedToMe: isMine });
});

router.post('/driver/orders/:id/accept', async (req, res) => {
  await driverAccept(req.deliveryMan!, idParam(req));
  res.json({ ok: true });
});

router.post('/driver/orders/:id/pickup', async (req, res) => {
  await driverPickup(req.deliveryMan!, idParam(req));
  res.json({ ok: true });
});

router.post('/driver/orders/:id/deliver', async (req, res) => {
  const body = validate(z.object({ otp: z.string().trim().optional() }), req.body);
  await driverDeliver(req.deliveryMan!, idParam(req), body.otp);
  res.json({ ok: true });
});

router.get('/driver/wallet', async (req, res) => {
  const dmId = req.deliveryMan!.id;
  const { page, limit, skip } = pageParams(req, 15);
  const [dm, earnings, total, withdrawals, collections, pendingAgg] = await Promise.all([
    prisma.deliveryMan.findUniqueOrThrow({ where: { id: dmId } }),
    prisma.order.findMany({
      where: { deliveryManId: dmId, status: { in: ['delivered', 'refunded', 'refund_requested'] } },
      select: { id: true, code: true, total: true, driverEarning: true, tip: true, deliveryFee: true, paymentMethod: true, deliveredAt: true, orderType: true },
      orderBy: { deliveredAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where: { deliveryManId: dmId, status: { in: ['delivered', 'refunded', 'refund_requested'] } } }),
    prisma.withdrawRequest.findMany({ where: { deliveryManId: dmId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.cashCollection.findMany({ where: { deliveryManId: dmId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.withdrawRequest.aggregate({ where: { deliveryManId: dmId, status: 'pending' }, _sum: { amount: true } }),
  ]);
  const pending = round2(pendingAgg._sum.amount || 0);
  res.json({
    balance: round2(dm.walletBalance),
    withdrawable: round2(Math.max(0, dm.walletBalance - pending)),
    pendingWithdraw: pending,
    cashInHand: round2(dm.cashInHand),
    totalEarning: round2(dm.totalEarning),
    bankInfo: parseJSON(dm.bankInfo, null),
    withdrawals: withdrawals.map((w) => ({ ...w, method: parseJSON(w.method, {}) })),
    cashCollections: collections,
    earnings: paged(earnings, total, page, limit),
  });
});

router.post('/driver/withdraw', async (req, res) => {
  const body = validate(
    z.object({
      amount: z.coerce.number().positive(),
      method: z.object({ bankName: z.string().trim().min(2), accountName: z.string().trim().min(2), accountNumber: z.string().trim().min(4) }),
    }),
    req.body,
  );
  const dm = await prisma.deliveryMan.findUniqueOrThrow({ where: { id: req.deliveryMan!.id }, include: { user: true } });
  const pending = (await prisma.withdrawRequest.aggregate({ where: { deliveryManId: dm.id, status: 'pending' }, _sum: { amount: true } }))._sum.amount || 0;
  if (body.amount > dm.walletBalance - pending + 1e-9) throw badRequest('Amount exceeds your withdrawable balance');
  const w = await prisma.withdrawRequest.create({
    data: { userId: dm.userId, type: 'driver', deliveryManId: dm.id, amount: round2(body.amount), method: JSON.stringify(body.method) },
  });
  await prisma.deliveryMan.update({ where: { id: dm.id }, data: { bankInfo: JSON.stringify(body.method) } });
  await notifyAdmins({ title: 'Rider withdrawal request', body: `${dm.user.name} requested ${formatMoney(body.amount, await getSettings())}.`, type: 'system', data: { withdrawId: w.id } });
  res.status(201).json(w);
});

router.put('/driver/profile', async (req, res) => {
  const body = validate(
    z.object({
      vehicleType: z.enum(['bicycle', 'bike', 'scooter', 'car']).optional(),
      vehicleNumber: z.string().trim().max(30).optional().nullable(),
      bankInfo: z
        .object({ bankName: z.string().trim().min(2).max(80), accountName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().min(4).max(40) })
        .nullable()
        .optional(),
    }),
    req.body,
  );
  const { bankInfo, ...rest } = body;
  const data: Prisma.DeliveryManUpdateInput = { ...rest, ...(bankInfo !== undefined ? { bankInfo: bankInfo ? JSON.stringify(bankInfo) : null } : {}) };
  const dm = await prisma.deliveryMan.update({ where: { id: req.deliveryMan!.id }, data, include: { user: true, zone: true } });
  res.json(serializeDriver(dm, true));
});

router.get('/driver/reviews', async (req, res) => {
  const rows = await prisma.review.findMany({
    where: { deliveryManId: req.deliveryMan!.id },
    include: { user: true, order: { select: { code: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, orderCode: r.order.code, user: { name: r.user.name } })));
});

export default router;
