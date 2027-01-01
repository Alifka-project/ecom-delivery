import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { detectZone } from '../../lib/geo.js';
import { notify } from '../../lib/notify.js';
import { DRIVER_ACTIVE } from '../../lib/orderFlow.js';
import { publicUser, serializeDriver, serializeOrder, serializeStore } from '../../lib/serialize.js';
import { formatMoney, getSettings } from '../../lib/settings.js';
import { creditWallet, debitWallet } from '../../lib/wallet.js';
import { idParam, paged, pageParams, phoneSchema, qNum, qStr, randomCode, round2, validate } from '../../lib/util.js';
import { checkStoreInput, createStoreForUser, discardNewAccount } from '../auth.js';

const router = Router();

const accountSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema,
  email: z.string().trim().email().optional().or(z.literal('')),
  password: z.string().min(6).max(100),
});

async function createUser(input: z.infer<typeof accountSchema>) {
  const phone = input.phone.replace(/[^\d+]/g, '');
  const email = input.email ? input.email.toLowerCase() : null;
  if (await prisma.user.findUnique({ where: { phone } })) throw conflict('Phone number already registered');
  if (email && (await prisma.user.findUnique({ where: { email } }))) throw conflict('Email already registered');
  let referralCode = randomCode(8);
  while (await prisma.user.findUnique({ where: { referralCode } })) referralCode = randomCode(8);
  return prisma.user.create({ data: { name: input.name, phone, email, password: await bcrypt.hash(input.password, 10), referralCode } });
}

// ----------------------------------------------------------------------------
// Stores

router.get('/admin/stores', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const q = qStr(req.query.q);
  const status = qStr(req.query.status);
  const where: Prisma.StoreWhereInput = {
    ...(status ? { status } : {}),
    ...(qNum(req.query.moduleId) ? { moduleId: qNum(req.query.moduleId) } : {}),
    ...(qNum(req.query.zoneId) ? { zoneId: qNum(req.query.zoneId) } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { phone: { contains: q } }, { owner: { name: { contains: q } } }] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    prisma.store.findMany({ where, include: { module: true, zone: true, owner: true, _count: { select: { items: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.store.count({ where }),
    prisma.store.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  res.json({
    ...paged(
      rows.map((s) => ({ ...serializeStore(s, { private: true }), itemCount: s._count.items, owner: { id: s.owner.id, name: s.owner.name, phone: s.owner.phone, email: s.owner.email } })),
      total,
      page,
      limit,
    ),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  });
});

router.get('/admin/stores/:id', async (req, res) => {
  const store = await prisma.store.findUnique({ where: { id: idParam(req) }, include: { module: true, zone: true, owner: true } });
  if (!store) throw notFound('Store not found');
  const [items, orders, agg, recent, withdrawals, reviews] = await Promise.all([
    prisma.item.count({ where: { storeId: store.id } }),
    prisma.order.groupBy({ by: ['status'], where: { storeId: store.id }, _count: { _all: true } }),
    prisma.order.aggregate({ where: { storeId: store.id, status: 'delivered' }, _sum: { total: true, adminCommission: true, storeEarning: true } }),
    prisma.order.findMany({ where: { storeId: store.id, status: { not: 'awaiting_payment' } }, include: { user: true }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.withdrawRequest.findMany({ where: { storeId: store.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.review.findMany({ where: { storeId: store.id, itemId: null }, include: { user: true }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);
  res.json({
    ...serializeStore(store, { private: true }),
    owner: publicUser(store.owner),
    stats: {
      items,
      orders: Object.fromEntries(orders.map((o) => [o.status, o._count._all])),
      sales: round2(agg._sum.total || 0),
      commission: round2(agg._sum.adminCommission || 0),
      storeEarning: round2(agg._sum.storeEarning || 0),
    },
    recentOrders: recent.map((o) => serializeOrder(o, 'admin')),
    withdrawals: withdrawals.map((w) => ({ ...w, method: JSON.parse(w.method) })),
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, user: { name: r.user.name } })),
  });
});

router.post('/admin/stores', async (req, res) => {
  const body = validate(
    z.object({
      owner: accountSchema,
      store: z.object({
        name: z.string().trim().min(2),
        moduleId: z.number().int(),
        address: z.string().trim().min(3),
        lat: z.number(),
        lng: z.number(),
        phone: phoneSchema,
        email: z.string().trim().email().optional().or(z.literal('')),
        logo: z.string().optional().nullable(),
        cover: z.string().optional().nullable(),
        description: z.string().optional().nullable(),
        cuisine: z.string().optional().nullable(),
        minDeliveryTime: z.number().int().default(20),
        maxDeliveryTime: z.number().int().default(40),
      }),
    }),
    req.body,
  );
  await checkStoreInput(body.store);
  const user = await createUser(body.owner);
  let store;
  try {
    store = await createStoreForUser(user.id, body.store, 'approved');
  } catch (e) {
    await discardNewAccount(user.id);
    throw e;
  }
  res.status(201).json(serializeStore(store, { private: true }));
});

router.put('/admin/stores/:id', async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).optional(),
      tagline: z.string().trim().max(120).optional().nullable(),
      description: z.string().trim().optional().nullable(),
      logo: z.string().optional().nullable(),
      cover: z.string().optional().nullable(),
      phone: z.string().trim().optional().nullable(),
      email: z.string().trim().optional().nullable(),
      address: z.string().trim().optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
      minDeliveryTime: z.number().int().optional(),
      maxDeliveryTime: z.number().int().optional(),
      minimumOrder: z.number().min(0).optional(),
      commissionRate: z.number().min(0).max(100).optional().nullable(),
      featured: z.boolean().optional(),
      freeDelivery: z.boolean().optional(),
      delivery: z.boolean().optional(),
      takeaway: z.boolean().optional(),
      isOpen: z.boolean().optional(),
      scheduleOrder: z.boolean().optional(),
      veg: z.boolean().optional(),
      nonVeg: z.boolean().optional(),
      opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM').optional(),
      closesAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM').optional(),
      cuisine: z.string().optional().nullable(),
    }),
    req.body,
  );
  const current = await prisma.store.findUnique({ where: { id: idParam(req) } });
  if (!current) throw notFound('Store not found');
  if (!(body.delivery ?? current.delivery) && !(body.takeaway ?? current.takeaway)) throw badRequest('Enable at least delivery or takeaway');
  if ((body.maxDeliveryTime ?? current.maxDeliveryTime) < (body.minDeliveryTime ?? current.minDeliveryTime)) {
    throw badRequest('The maximum delivery time must be at least the minimum');
  }
  const data: Prisma.StoreUncheckedUpdateInput = { ...body };
  if (body.lat !== undefined && body.lng !== undefined) {
    const zone = await detectZone(body.lat, body.lng);
    if (!zone) throw badRequest('Location is outside every zone');
    data.zoneId = zone.id;
  }
  const store = await prisma.store.update({ where: { id: idParam(req) }, data, include: { module: true, zone: true } });
  res.json(serializeStore(store, { private: true }));
});

router.post('/admin/stores/:id/status', async (req, res) => {
  const body = validate(z.object({ status: z.enum(['approved', 'rejected', 'suspended', 'pending']), reason: z.string().trim().max(300).optional() }), req.body);
  const store = await prisma.store.update({
    where: { id: idParam(req) },
    data: { status: body.status, rejectReason: body.status === 'rejected' || body.status === 'suspended' ? body.reason || null : null },
  });
  const messages: Record<string, [string, string]> = {
    approved: ['Your store is approved 🎉', `${store.name} is now live. Open the seller center to add products and start selling.`],
    rejected: ['Store application declined', `${store.name} was not approved.${body.reason ? ` Reason: ${body.reason}` : ''}`],
    suspended: ['Store suspended', `${store.name} has been suspended.${body.reason ? ` Reason: ${body.reason}` : ''}`],
  };
  const m = messages[body.status];
  if (m) await notify(store.ownerId, { title: m[0], body: m[1], type: 'system' });
  res.json(store);
});

router.post('/admin/stores/:id/collect-cash', async (req, res) => {
  const body = validate(z.object({ amount: z.coerce.number().positive() }), req.body);
  const store = await prisma.store.findUnique({ where: { id: idParam(req) } });
  if (!store) throw notFound('Store not found');
  if (body.amount > store.cashInHand + 1e-9) throw badRequest('Amount exceeds the cash in hand');
  const updated = await prisma.store.update({ where: { id: store.id }, data: { cashInHand: round2(store.cashInHand - body.amount) } });
  await notify(store.ownerId, { title: 'Cash collected', body: `${formatMoney(body.amount, await getSettings())} cash was collected by the admin.`, type: 'system' });
  res.json(updated);
});

// ----------------------------------------------------------------------------
// Delivery men

router.get('/admin/drivers', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const q = qStr(req.query.q);
  const status = qStr(req.query.status);
  const where: Prisma.DeliveryManWhereInput = {
    ...(status ? { status } : {}),
    ...(qNum(req.query.zoneId) ? { zoneId: qNum(req.query.zoneId) } : {}),
    ...(req.query.online === '1' ? { isOnline: true } : {}),
    ...(q ? { user: { OR: [{ name: { contains: q } }, { phone: { contains: q } }] } } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    prisma.deliveryMan.findMany({ where, include: { user: true, zone: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.deliveryMan.count({ where }),
    prisma.deliveryMan.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const active = await prisma.order.groupBy({ by: ['deliveryManId'], where: { deliveryManId: { in: rows.map((r) => r.id) }, status: { in: DRIVER_ACTIVE } }, _count: { _all: true } });
  res.json({
    ...paged(rows.map((d) => ({ ...serializeDriver(d, true), activeOrders: active.find((a) => a.deliveryManId === d.id)?._count._all || 0 })), total, page, limit),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  });
});

router.get('/admin/drivers/live', async (_req, res) => {
  const rows = await prisma.deliveryMan.findMany({ where: { status: 'approved', isOnline: true }, include: { user: true, zone: true } });
  const active = await prisma.order.findMany({
    where: { deliveryManId: { in: rows.map((r) => r.id) }, status: { in: DRIVER_ACTIVE } },
    select: { id: true, code: true, status: true, deliveryManId: true },
  });
  res.json(rows.map((d) => ({ ...serializeDriver(d), activeOrders: active.filter((a) => a.deliveryManId === d.id) })));
});

router.get('/admin/drivers/:id', async (req, res) => {
  const dm = await prisma.deliveryMan.findUnique({ where: { id: idParam(req) }, include: { user: true, zone: true } });
  if (!dm) throw notFound('Rider not found');
  const [orders, recent, reviews, withdrawals, collections] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], where: { deliveryManId: dm.id }, _count: { _all: true } }),
    prisma.order.findMany({ where: { deliveryManId: dm.id }, include: { store: true, user: true }, orderBy: { updatedAt: 'desc' }, take: 10 }),
    prisma.review.findMany({ where: { deliveryManId: dm.id }, include: { user: true }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.withdrawRequest.findMany({ where: { deliveryManId: dm.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.cashCollection.findMany({ where: { deliveryManId: dm.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);
  res.json({
    ...serializeDriver(dm, true),
    stats: Object.fromEntries(orders.map((o) => [o.status, o._count._all])),
    recentOrders: recent.map((o) => serializeOrder(o, 'admin')),
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, user: { name: r.user.name } })),
    withdrawals: withdrawals.map((w) => ({ ...w, method: JSON.parse(w.method) })),
    cashCollections: collections,
  });
});

router.post('/admin/drivers', async (req, res) => {
  const body = validate(
    z.object({
      account: accountSchema,
      zoneId: z.number().int(),
      vehicleType: z.enum(['bicycle', 'bike', 'scooter', 'car']),
      vehicleNumber: z.string().optional().nullable(),
      identityType: z.enum(['passport', 'driving_license', 'national_id']).default('national_id'),
      identityNumber: z.string().trim().min(3),
      identityImage: z.string().optional().nullable(),
    }),
    req.body,
  );
  const { account, ...rest } = body;
  if (!(await prisma.zone.findUnique({ where: { id: rest.zoneId } }))) throw badRequest('Choose a valid zone');
  const user = await createUser(account);
  let dm;
  try {
    dm = await prisma.deliveryMan.create({ data: { ...rest, userId: user.id, status: 'approved' }, include: { user: true, zone: true } });
  } catch (e) {
    await discardNewAccount(user.id);
    throw e;
  }
  res.status(201).json(serializeDriver(dm, true));
});

router.put('/admin/drivers/:id', async (req, res) => {
  const body = validate(
    z.object({
      zoneId: z.number().int().optional(),
      vehicleType: z.enum(['bicycle', 'bike', 'scooter', 'car']).optional(),
      vehicleNumber: z.string().optional().nullable(),
      identityType: z.enum(['passport', 'driving_license', 'national_id']).optional(),
      identityNumber: z.string().optional(),
      identityImage: z.string().optional().nullable(),
    }),
    req.body,
  );
  const dm = await prisma.deliveryMan.update({ where: { id: idParam(req) }, data: body, include: { user: true, zone: true } });
  res.json(serializeDriver(dm, true));
});

router.post('/admin/drivers/:id/status', async (req, res) => {
  const body = validate(z.object({ status: z.enum(['approved', 'rejected', 'suspended', 'pending']), reason: z.string().trim().max(300).optional() }), req.body);
  const dm = await prisma.deliveryMan.update({
    where: { id: idParam(req) },
    data: { status: body.status, isOnline: body.status === 'approved' ? undefined : false, rejectReason: body.reason || null },
  });
  const messages: Record<string, [string, string]> = {
    approved: ['You are approved to deliver 🎉', 'Open the rider app, go online and start accepting deliveries.'],
    rejected: ['Rider application declined', body.reason ? `Reason: ${body.reason}` : 'Your application was not approved.'],
    suspended: ['Rider account suspended', body.reason ? `Reason: ${body.reason}` : 'Please contact support.'],
  };
  const m = messages[body.status];
  if (m) await notify(dm.userId, { title: m[0], body: m[1], type: 'system' });
  res.json(dm);
});

router.post('/admin/drivers/:id/collect-cash', async (req, res) => {
  const body = validate(z.object({ amount: z.coerce.number().positive(), reference: z.string().trim().max(100).optional() }), req.body);
  const dm = await prisma.deliveryMan.findUnique({ where: { id: idParam(req) } });
  if (!dm) throw notFound('Rider not found');
  if (body.amount > dm.cashInHand + 1e-9) throw badRequest('Amount exceeds the cash in hand');
  await prisma.$transaction([
    prisma.deliveryMan.update({ where: { id: dm.id }, data: { cashInHand: round2(dm.cashInHand - body.amount) } }),
    prisma.cashCollection.create({ data: { deliveryManId: dm.id, amount: round2(body.amount), reference: body.reference } }),
  ]);
  await notify(dm.userId, { title: 'Cash collected', body: `${formatMoney(body.amount, await getSettings())} cash was collected from you.`, type: 'system' });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Customers

router.get('/admin/customers', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const q = qStr(req.query.q);
  const status = qStr(req.query.status);
  const where: Prisma.UserWhereInput = {
    role: 'customer',
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { phone: { contains: q } }, { email: { contains: q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, include: { store: { select: { id: true, name: true } }, deliveryMan: { select: { id: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.user.count({ where }),
  ]);
  const stats = await prisma.order.groupBy({ by: ['userId'], where: { userId: { in: rows.map((r) => r.id) }, status: 'delivered' }, _count: { _all: true }, _sum: { total: true } });
  res.json(
    paged(
      rows.map((u) => {
        const s = stats.find((x) => x.userId === u.id);
        return { ...publicUser(u), orders: s?._count._all || 0, spent: round2(s?._sum.total || 0), isVendor: !!u.store, isDriver: !!u.deliveryMan };
      }),
      total,
      page,
      limit,
    ),
  );
});

router.get('/admin/customers/:id', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: idParam(req) }, include: { addresses: true } });
  if (!user) throw notFound('Customer not found');
  const [orders, wallet, agg] = await Promise.all([
    prisma.order.findMany({ where: { userId: user.id }, include: { store: true, module: true }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.walletTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.order.aggregate({ where: { userId: user.id, status: 'delivered' }, _sum: { total: true }, _count: { _all: true } }),
  ]);
  res.json({
    ...publicUser(user),
    addresses: user.addresses,
    stats: { delivered: agg._count._all, spent: round2(agg._sum.total || 0), totalOrders: await prisma.order.count({ where: { userId: user.id } }) },
    orders: orders.map((o) => serializeOrder(o, 'admin')),
    walletTransactions: wallet,
  });
});

router.post('/admin/customers/:id/status', async (req, res) => {
  const body = validate(z.object({ status: z.enum(['active', 'blocked']) }), req.body);
  const user = await prisma.user.findUnique({ where: { id: idParam(req) } });
  if (!user) throw notFound('Customer not found');
  if (user.role === 'admin') throw badRequest('Admins cannot be blocked');
  res.json(publicUser(await prisma.user.update({ where: { id: user.id }, data: { status: body.status } })));
});

router.post('/admin/customers/:id/wallet', async (req, res) => {
  const body = validate(z.object({ amount: z.coerce.number().refine((n) => n !== 0, 'Amount cannot be zero'), note: z.string().trim().max(200).optional() }), req.body);
  const userId = idParam(req);
  const balance = await prisma.$transaction((tx) =>
    body.amount > 0
      ? creditWallet(tx, userId, body.amount, 'admin_credit', undefined, body.note || 'Added by admin')
      : debitWallet(tx, userId, Math.abs(body.amount), 'admin_debit', undefined, body.note || 'Deducted by admin'),
  );
  await notify(userId, {
    title: body.amount > 0 ? 'Wallet credited' : 'Wallet debited',
    body: `${formatMoney(Math.abs(body.amount), await getSettings())} was ${body.amount > 0 ? 'added to' : 'deducted from'} your wallet.${body.note ? ` ${body.note}` : ''}`,
    type: 'general',
  });
  res.json({ balance });
});

// ----------------------------------------------------------------------------
// Broadcast notifications

router.get('/admin/broadcasts', async (_req, res) => {
  res.json(await prisma.broadcast.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }));
});

router.post('/admin/broadcasts', async (req, res) => {
  const body = validate(
    z.object({
      title: z.string().trim().min(2).max(100),
      body: z.string().trim().min(2).max(500),
      target: z.enum(['customers', 'vendors', 'drivers', 'all']),
      zoneId: z.number().int().optional().nullable(),
    }),
    req.body,
  );
  let userIds: number[] = [];
  if (body.target === 'vendors' || body.target === 'all') {
    const rows = await prisma.store.findMany({ where: { status: 'approved', ...(body.zoneId ? { zoneId: body.zoneId } : {}) }, select: { ownerId: true } });
    userIds.push(...rows.map((r) => r.ownerId));
  }
  if (body.target === 'drivers' || body.target === 'all') {
    const rows = await prisma.deliveryMan.findMany({ where: { status: 'approved', ...(body.zoneId ? { zoneId: body.zoneId } : {}) }, select: { userId: true } });
    userIds.push(...rows.map((r) => r.userId));
  }
  if (body.target === 'customers' || body.target === 'all') {
    const rows = await prisma.user.findMany({
      where: { role: 'customer', status: 'active', ...(body.zoneId ? { addresses: { some: { zoneId: body.zoneId } } } : {}) },
      select: { id: true },
    });
    userIds.push(...rows.map((r) => r.id));
  }
  userIds = [...new Set(userIds)];
  for (const id of userIds) await notify(id, { title: body.title, body: body.body, type: 'promo' });
  const b = await prisma.broadcast.create({ data: { ...body, recipients: userIds.length } });
  res.status(201).json(b);
});

export default router;
