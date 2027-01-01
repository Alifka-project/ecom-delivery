import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { detectZone } from '../lib/geo.js';
import { serializeNotification } from '../lib/notify.js';
import { createPayment } from '../lib/payments.js';
import { activeCampaignMap } from '../lib/pricing.js';
import { getSettings } from '../lib/settings.js';
import { serializeItem, serializeStore } from '../lib/serialize.js';
import { creditWallet } from '../lib/wallet.js';
import { idParam, paged, pageParams, phoneSchema, round2, validate } from '../lib/util.js';

const router = Router();
router.use(requireAuth);

// ----------------------------------------------------------------------------
// Addresses

const addressSchema = z.object({
  label: z.string().trim().min(1).max(30).default('Home'),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: phoneSchema,
  address: z.string().trim().min(3).max(300),
  details: z.string().trim().max(200).optional().nullable(),
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  isDefault: z.boolean().optional(),
});

const withZone = async <T extends { zoneId: number | null }>(a: T) => {
  const zone = a.zoneId ? await prisma.zone.findUnique({ where: { id: a.zoneId }, select: { id: true, name: true } }) : null;
  return { ...a, zone };
};

router.get('/addresses', async (req, res) => {
  const list = await prisma.address.findMany({ where: { userId: req.user!.id }, include: { zone: { select: { id: true, name: true } } }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  res.json(list);
});

router.post('/addresses', async (req, res) => {
  const body = validate(addressSchema, req.body);
  const zone = await detectZone(body.lat, body.lng);
  const count = await prisma.address.count({ where: { userId: req.user!.id } });
  const isDefault = body.isDefault || count === 0;
  if (isDefault) await prisma.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
  const address = await prisma.address.create({ data: { ...body, isDefault, userId: req.user!.id, zoneId: zone?.id ?? null } });
  res.status(201).json(await withZone(address));
});

router.put('/addresses/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.address.findFirst({ where: { id, userId: req.user!.id } });
  if (!existing) throw notFound('Address not found');
  const body = validate(addressSchema.partial(), req.body);
  let zoneId = existing.zoneId;
  if (body.lat !== undefined && body.lng !== undefined) zoneId = (await detectZone(body.lat, body.lng))?.id ?? null;
  if (body.isDefault) await prisma.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
  const address = await prisma.address.update({ where: { id }, data: { ...body, zoneId } });
  res.json(await withZone(address));
});

router.delete('/addresses/:id', async (req, res) => {
  const id = idParam(req);
  const existing = await prisma.address.findFirst({ where: { id, userId: req.user!.id } });
  if (!existing) throw notFound('Address not found');
  await prisma.address.delete({ where: { id } });
  if (existing.isDefault) {
    const next = await prisma.address.findFirst({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' } });
    if (next) await prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Wishlist

router.get('/wishlist', async (req, res) => {
  const rows = await prisma.wishlist.findMany({
    where: { userId: req.user!.id },
    include: { item: { include: { store: true } }, store: { include: { module: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const items = rows.filter((r) => r.item && r.item.status).map((r) => r.item!);
  const cmap = await activeCampaignMap(items.map((i) => i.id));
  res.json({
    items: items.map((i) => serializeItem(i, cmap.get(i.id))),
    stores: rows.filter((r) => r.store && r.store.status === 'approved').map((r) => serializeStore(r.store!)),
    itemIds: rows.filter((r) => r.itemId).map((r) => r.itemId),
    storeIds: rows.filter((r) => r.storeId).map((r) => r.storeId),
  });
});

router.post('/wishlist/toggle', async (req, res) => {
  const body = validate(z.object({ itemId: z.number().int().optional(), storeId: z.number().int().optional() }), req.body);
  if (!body.itemId && !body.storeId) throw badRequest('itemId or storeId required');
  const where = body.itemId ? { userId: req.user!.id, itemId: body.itemId } : { userId: req.user!.id, storeId: body.storeId };
  const existing = await prisma.wishlist.findFirst({ where });
  if (existing) {
    await prisma.wishlist.delete({ where: { id: existing.id } });
    return res.json({ saved: false });
  }
  await prisma.wishlist.create({ data: where });
  res.json({ saved: true });
});

// ----------------------------------------------------------------------------
// Wallet, loyalty, referral

router.get('/wallet', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const where = { userId: req.user!.id };
  const [rows, total, user] = await Promise.all([
    prisma.walletTransaction.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.walletTransaction.count({ where }),
    prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } }),
  ]);
  res.json({ balance: round2(user.walletBalance), ...paged(rows, total, page, limit) });
});

router.post('/wallet/topup', async (req, res) => {
  const settings = await getSettings();
  if (!settings.walletTopupEnabled) throw badRequest('Wallet top-up is disabled');
  const body = validate(z.object({ amount: z.coerce.number().positive() }), req.body);
  if (body.amount < settings.minTopup || body.amount > settings.maxTopup) {
    throw badRequest(`Top-up amount must be between ${settings.minTopup} and ${settings.maxTopup}`);
  }
  const payment = await createPayment({ userId: req.user!.id, purpose: 'wallet_topup', amount: body.amount, label: `${settings.businessName} wallet top-up` });
  res.json(payment);
});

router.get('/loyalty', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const where = { userId: req.user!.id };
  const [rows, total, user, settings] = await Promise.all([
    prisma.loyaltyTransaction.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.loyaltyTransaction.count({ where }),
    prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } }),
    getSettings(),
  ]);
  res.json({
    points: user.loyaltyPoints,
    exchangeRate: settings.loyaltyExchangeRate,
    minConvert: settings.loyaltyMinConvert,
    pointsPerCurrency: settings.loyaltyPointsPerCurrency,
    ...paged(rows, total, page, limit),
  });
});

router.post('/loyalty/convert', async (req, res) => {
  const settings = await getSettings();
  if (!settings.loyaltyEnabled) throw badRequest('Loyalty program is disabled');
  const body = validate(z.object({ points: z.coerce.number().int().positive() }), req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (body.points < settings.loyaltyMinConvert) throw badRequest(`You need at least ${settings.loyaltyMinConvert} points to convert`);
  if (body.points > user.loyaltyPoints) throw badRequest('You do not have enough points');
  const amount = round2(body.points / settings.loyaltyExchangeRate);
  const balance = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { loyaltyPoints: { decrement: body.points } } });
    await tx.loyaltyTransaction.create({ data: { userId: user.id, type: 'converted', points: -body.points, reference: `wallet:${amount}` } });
    return creditWallet(tx, user.id, amount, 'loyalty_convert', undefined, `Converted ${body.points} loyalty points`);
  });
  res.json({ ok: true, amount, balance });
});

router.get('/referral', async (req, res) => {
  const [settings, referrals, earned] = await Promise.all([
    getSettings(),
    prisma.user.findMany({ where: { referredById: req.user!.id }, select: { id: true, name: true, createdAt: true, referralRewarded: true }, orderBy: { createdAt: 'desc' } }),
    prisma.walletTransaction.aggregate({ where: { userId: req.user!.id, type: 'referral_bonus' }, _sum: { amount: true } }),
  ]);
  res.json({
    code: req.user!.referralCode,
    bonus: settings.referralBonus,
    enabled: settings.referralEnabled,
    referrals,
    totalEarned: round2(earned._sum.amount || 0),
  });
});

// ----------------------------------------------------------------------------
// Notifications

router.get('/notifications', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 30);
  const where = { userId: req.user!.id };
  const [rows, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...where, isRead: false } }),
  ]);
  res.json({ unread, ...paged(rows.map(serializeNotification), total, page, limit) });
});

router.post('/notifications/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.id, isRead: false }, data: { isRead: true } });
  res.json({ ok: true });
});

router.post('/notifications/:id/read', async (req, res) => {
  await prisma.notification.updateMany({ where: { id: idParam(req), userId: req.user!.id }, data: { isRead: true } });
  res.json({ ok: true });
});

router.delete('/notifications', async (req, res) => {
  await prisma.notification.deleteMany({ where: { userId: req.user!.id } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Summary used by the account page

router.get('/summary', async (req, res) => {
  const userId = req.user!.id;
  const [orders, running, wishlist, addresses, user] = await Promise.all([
    prisma.order.count({ where: { userId } }),
    prisma.order.count({ where: { userId, status: { in: ['awaiting_payment', 'pending', 'confirmed', 'processing', 'handover', 'picked_up'] } } }),
    prisma.wishlist.count({ where: { userId } }),
    prisma.address.count({ where: { userId } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
  ]);
  res.json({ orders, running, wishlist, addresses, walletBalance: round2(user.walletBalance), loyaltyPoints: user.loyaltyPoints });
});

export default router;
