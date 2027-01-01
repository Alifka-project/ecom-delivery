import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { roadKm } from '../../lib/geo.js';
import { notify } from '../../lib/notify.js';
import { adminAssign, adminSetStatus, broadcastOrder, DRIVER_ACTIVE, resolveRefund } from '../../lib/orderFlow.js';
import { DEFAULT_SETTINGS, formatMoney, getSettings, updateSettings, type Settings } from '../../lib/settings.js';
import { orderInclude, serializeDriver, serializeOrder } from '../../lib/serialize.js';
import { endOfDay, idParam, paged, pageParams, parseDay, parseJSON, qNum, qStr, round2, startOfDay, validate } from '../../lib/util.js';

const router = Router();

const GROUPS: Record<string, string[]> = {
  awaiting_payment: ['awaiting_payment'],
  pending: ['pending'],
  confirmed: ['confirmed'],
  processing: ['processing'],
  handover: ['handover'],
  picked_up: ['picked_up'],
  delivered: ['delivered'],
  canceled: ['canceled', 'failed'],
  refund: ['refund_requested', 'refunded'],
  running: ['pending', 'confirmed', 'processing', 'handover', 'picked_up'],
  scheduled: ['pending', 'confirmed', 'processing'],
};

router.get('/admin/orders', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const status = qStr(req.query.status);
  const q = qStr(req.query.q);
  const from = parseDay(req.query.from);
  const to = parseDay(req.query.to);
  const where: Prisma.OrderWhereInput = {
    ...(status && GROUPS[status] ? { status: { in: GROUPS[status] } } : {}),
    ...(status === 'scheduled' ? { scheduledAt: { gt: new Date() } } : {}),
    ...(status === 'unassigned' ? { deliveryManId: null, orderType: { not: 'takeaway' }, status: { in: ['pending', 'confirmed', 'processing', 'handover'] } } : {}),
    ...(qNum(req.query.moduleId) ? { moduleId: qNum(req.query.moduleId) } : {}),
    ...(qNum(req.query.storeId) ? { storeId: qNum(req.query.storeId) } : {}),
    ...(qNum(req.query.zoneId) ? { zoneId: qNum(req.query.zoneId) } : {}),
    ...(qNum(req.query.deliveryManId) ? { deliveryManId: qNum(req.query.deliveryManId) } : {}),
    ...(qStr(req.query.orderType) ? { orderType: qStr(req.query.orderType) } : {}),
    ...(qStr(req.query.paymentMethod) ? { paymentMethod: qStr(req.query.paymentMethod) } : {}),
    ...(from || to
      ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: endOfDay(to) } : {}) } }
      : {}),
    ...(q ? { OR: [{ code: { contains: q } }, { user: { name: { contains: q } } }, { user: { phone: { contains: q } } }, { store: { name: { contains: q } } }] } : {}),
  };
  const [rows, total, counts, unassigned, scheduled] = await Promise.all([
    prisma.order.findMany({
      where,
      include: { user: true, store: true, module: true, deliveryMan: { include: { user: true } }, zone: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.order.count({ where: { deliveryManId: null, orderType: { not: 'takeaway' }, status: { in: ['pending', 'confirmed', 'processing', 'handover'] } } }),
    prisma.order.count({ where: { status: { in: GROUPS.scheduled }, scheduledAt: { gt: new Date() } } }),
  ]);
  const tabCounts: Record<string, number> = Object.fromEntries(
    Object.entries(GROUPS).map(([k, list]) => [k, counts.filter((c) => list.includes(c.status)).reduce((s, c) => s + c._count._all, 0)]),
  );
  tabCounts.all = counts.reduce((s, c) => s + c._count._all, 0);
  tabCounts.unassigned = unassigned;
  tabCounts.scheduled = scheduled;
  res.json({ ...paged(rows.map((o) => serializeOrder(o, 'admin')), total, page, limit), counts: tabCounts });
});

router.get('/admin/orders/:id', async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: idParam(req) }, include: orderInclude });
  if (!order) throw notFound('Order not found');
  const payments = await prisma.payment.findMany({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } });
  let drivers: unknown[] = [];
  if (order.zoneId && order.orderType !== 'takeaway' && !['delivered', 'canceled', 'failed', 'refunded'].includes(order.status)) {
    const rows = await prisma.deliveryMan.findMany({ where: { zoneId: order.zoneId, status: 'approved' }, include: { user: true } });
    const loads = await prisma.order.groupBy({ by: ['deliveryManId'], where: { deliveryManId: { in: rows.map((r) => r.id) }, status: { in: DRIVER_ACTIVE } }, _count: { _all: true } });
    const pickup = order.store ? { lat: order.store.lat, lng: order.store.lng } : parseJSON<{ lat: number; lng: number } | null>(order.senderInfo, null);
    drivers = rows
      .map((d) => ({
        ...serializeDriver(d),
        activeOrders: loads.find((l) => l.deliveryManId === d.id)?._count._all || 0,
        distanceKm: pickup && d.lat !== null && d.lng !== null ? roadKm(d.lat, d.lng, pickup.lat, pickup.lng) : null,
      }))
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }
  res.json({ ...serializeOrder(order, 'admin'), payments, availableDrivers: drivers });
});

router.post('/admin/orders/:id/assign', async (req, res) => {
  const body = validate(z.object({ deliveryManId: z.number().int() }), req.body);
  await adminAssign(idParam(req), body.deliveryManId);
  res.json({ ok: true });
});

router.post('/admin/orders/:id/status', async (req, res) => {
  const body = validate(
    z.object({ status: z.enum(['pending', 'confirmed', 'processing', 'handover', 'picked_up', 'delivered', 'canceled', 'failed']), reason: z.string().trim().max(300).optional() }),
    req.body,
  );
  await adminSetStatus(idParam(req), body.status, body.reason);
  res.json({ ok: true });
});

router.post('/admin/orders/:id/payment-status', async (req, res) => {
  const body = validate(z.object({ paymentStatus: z.enum(['paid', 'unpaid']) }), req.body);
  const existing = await prisma.order.findUnique({ where: { id: idParam(req) } });
  if (!existing) throw notFound('Order not found');
  if (existing.status === 'awaiting_payment') throw badRequest('This order is still waiting for the customer to pay online');
  if (['canceled', 'failed', 'refund_requested', 'refunded'].includes(existing.status) || existing.paymentStatus === 'refunded') {
    throw badRequest('The payment status of a closed or refunded order cannot be changed');
  }
  if (existing.paymentStatus === body.paymentStatus) {
    res.json({ ok: true, paymentStatus: existing.paymentStatus });
    return;
  }
  const order = await prisma.$transaction(async (tx) => {
    const o = await tx.order.update({ where: { id: existing.id }, data: { paymentStatus: body.paymentStatus } });
    await tx.orderLog.create({
      data: { orderId: o.id, status: `payment_${body.paymentStatus}`, note: `Payment marked as ${body.paymentStatus} by the admin`, actor: 'admin' },
    });
    return o;
  });
  await broadcastOrder(order.id);
  res.json({ ok: true, paymentStatus: order.paymentStatus });
});

// ----------------------------------------------------------------------------
// Refunds

router.get('/admin/refunds', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const status = qStr(req.query.status);
  const where = status ? { status } : {};
  const [rows, total] = await Promise.all([
    prisma.refund.findMany({ where, include: { user: true, order: { include: { store: true } } }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.refund.count({ where }),
  ]);
  res.json(
    paged(
      rows.map((r) => ({
        id: r.id,
        reason: r.reason,
        note: r.note,
        image: r.image,
        amount: round2(r.amount),
        status: r.status,
        adminNote: r.adminNote,
        createdAt: r.createdAt,
        customer: { id: r.user.id, name: r.user.name, phone: r.user.phone },
        order: { id: r.order.id, code: r.order.code, total: round2(r.order.total), paymentMethod: r.order.paymentMethod, storeName: r.order.store?.name, deliveredAt: r.order.deliveredAt },
      })),
      total,
      page,
      limit,
    ),
  );
});

router.post('/admin/refunds/:id/approve', async (req, res) => {
  const body = validate(z.object({ amount: z.coerce.number().positive().optional(), adminNote: z.string().trim().max(300).optional() }), req.body);
  await resolveRefund(idParam(req), true, body);
  res.json({ ok: true });
});

router.post('/admin/refunds/:id/reject', async (req, res) => {
  const body = validate(z.object({ adminNote: z.string().trim().max(300).optional() }), req.body);
  await resolveRefund(idParam(req), false, body);
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Withdrawals

router.get('/admin/withdrawals', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const where: Prisma.WithdrawRequestWhereInput = {
    ...(qStr(req.query.status) ? { status: qStr(req.query.status) } : {}),
    ...(qStr(req.query.type) ? { type: qStr(req.query.type) } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.withdrawRequest.findMany({ where, include: { user: true, store: true, deliveryMan: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.withdrawRequest.count({ where }),
  ]);
  res.json(
    paged(
      rows.map((w) => ({
        id: w.id,
        type: w.type,
        amount: round2(w.amount),
        status: w.status,
        adminNote: w.adminNote,
        method: parseJSON(w.method, {}),
        createdAt: w.createdAt,
        processedAt: w.processedAt,
        requester: { id: w.user.id, name: w.user.name, phone: w.user.phone },
        store: w.store ? { id: w.store.id, name: w.store.name, logo: w.store.logo, balance: round2(w.store.walletBalance) } : null,
        deliveryMan: w.deliveryMan ? { id: w.deliveryMan.id, balance: round2(w.deliveryMan.walletBalance) } : null,
      })),
      total,
      page,
      limit,
    ),
  );
});

router.post('/admin/withdrawals/:id/:action', async (req, res) => {
  const action = req.params.action;
  if (action !== 'approve' && action !== 'reject') throw notFound();
  const body = validate(z.object({ adminNote: z.string().trim().max(300).optional() }), req.body);
  const w = await prisma.withdrawRequest.findUnique({ where: { id: idParam(req) } });
  if (!w) throw notFound('Request not found');
  if (w.status !== 'pending') throw badRequest('This request has already been processed');
  if (action === 'approve') {
    await prisma.$transaction(async (tx) => {
      if (w.storeId) {
        const s = await tx.store.findUniqueOrThrow({ where: { id: w.storeId } });
        if (s.walletBalance + 1e-9 < w.amount) throw badRequest('Store balance is lower than the requested amount');
        await tx.store.update({ where: { id: s.id }, data: { walletBalance: round2(s.walletBalance - w.amount) } });
      }
      if (w.deliveryManId) {
        const d = await tx.deliveryMan.findUniqueOrThrow({ where: { id: w.deliveryManId } });
        if (d.walletBalance + 1e-9 < w.amount) throw badRequest('Rider balance is lower than the requested amount');
        await tx.deliveryMan.update({ where: { id: d.id }, data: { walletBalance: round2(d.walletBalance - w.amount) } });
      }
      await tx.withdrawRequest.update({ where: { id: w.id }, data: { status: 'approved', adminNote: body.adminNote, processedAt: new Date() } });
    });
  } else {
    await prisma.withdrawRequest.update({ where: { id: w.id }, data: { status: 'rejected', adminNote: body.adminNote, processedAt: new Date() } });
  }
  const amountText = formatMoney(w.amount, await getSettings());
  await notify(w.userId, {
    title: action === 'approve' ? 'Withdrawal approved' : 'Withdrawal declined',
    body: action === 'approve' ? `${amountText} has been transferred to your account.` : `Your withdrawal of ${amountText} was declined. ${body.adminNote || ''}`.trim(),
    type: 'system',
  });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Business settings

router.get('/admin/settings', async (_req, res) => {
  res.json(await getSettings());
});

/** Limits for numeric settings. Numbers not listed here only need to be zero or more. */
const NUMBER_RULES: Partial<Record<keyof Settings, { label: string; min?: number; max?: number; integer?: boolean }>> = {
  currencyDecimals: { label: 'Currency decimals', max: 3, integer: true },
  defaultCommission: { label: 'Store commission', max: 100 },
  deliveryCommission: { label: 'Delivery fee commission', max: 100 },
  taxRate: { label: 'Tax rate', max: 100 },
  dmMaxActiveOrders: { label: 'Max active orders per rider', min: 1, max: 20, integer: true },
  autoCancelUnpaidMinutes: { label: 'Unpaid order timeout', min: 5, max: 1440, integer: true },
  loyaltyExchangeRate: { label: 'Points needed for 1 currency unit', min: 0.01 },
  loyaltyMinConvert: { label: 'Minimum points to convert', min: 1, integer: true },
  refundDays: { label: 'Refund window', min: 1, max: 365, integer: true },
  maxTopup: { label: 'Maximum top-up', min: 0.01 },
};
const ENUM_RULES: Partial<Record<keyof Settings, string[]>> = {
  currencyPosition: ['left', 'right'],
  orderConfirmationModel: ['store', 'deliveryman'],
};

router.put('/admin/settings', async (req, res) => {
  const patch = req.body as Record<string, unknown>;
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw badRequest('Invalid settings');
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    const key = k as keyof Settings;
    const def = DEFAULT_SETTINGS[key];
    if (typeof def === 'number') {
      const rule = NUMBER_RULES[key];
      const label = rule?.label ?? k;
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
      if (!Number.isFinite(n)) throw badRequest(`${label} must be a number`);
      if (n < (rule?.min ?? 0)) throw badRequest(`${label} must be at least ${rule?.min ?? 0}`);
      if (rule?.max !== undefined && n > rule.max) throw badRequest(`${label} can be at most ${rule.max}`);
      if (rule?.integer && !Number.isInteger(n)) throw badRequest(`${label} must be a whole number`);
      clean[k] = n;
    } else if (typeof def === 'boolean') {
      clean[k] = v === true || v === 'true' || v === 1 || v === '1';
    } else if (Array.isArray(def)) {
      if (!Array.isArray(v)) throw badRequest(`${k} must be a list`);
      if (key === 'faqs') {
        clean[k] = v
          .map((f) => ({ q: String((f as { q?: unknown })?.q ?? '').trim().slice(0, 300), a: String((f as { a?: unknown })?.a ?? '').trim().slice(0, 4000) }))
          .filter((f) => f.q && f.a)
          .slice(0, 50);
      } else {
        clean[k] = [...new Set(v.map((x) => String(x ?? '').trim().slice(0, 120)).filter(Boolean))].slice(0, 30);
      }
    } else {
      const s = v === null || v === undefined ? '' : String(v).trim();
      const allowed = ENUM_RULES[key];
      if (allowed && !allowed.includes(s)) throw badRequest(`${k} must be one of: ${allowed.join(', ')}`);
      clean[k] = key === 'currencyCode' ? s.toUpperCase() : s.slice(0, 20000);
    }
  }
  // Checks that depend on more than one setting run against the merged result.
  const merged = { ...(await getSettings()), ...clean } as Settings;
  if (!merged.businessName.trim()) throw badRequest('Business name is required');
  if (!merged.currencySymbol.trim()) throw badRequest('Currency symbol is required');
  if (!/^[A-Z]{3}$/.test(merged.currencyCode)) throw badRequest('Currency code must be 3 letters, e.g. USD');
  if (merged.minTopup > merged.maxTopup) throw badRequest('The minimum top-up cannot be more than the maximum');
  if (!merged.codEnabled && !merged.walletEnabled && !merged.digitalPaymentEnabled) throw badRequest('Keep at least one payment method on, or customers cannot check out');
  if (!merged.cancellationReasons.length || !merged.storeCancellationReasons.length) throw badRequest('Add at least one cancellation reason');
  if (merged.refundEnabled && !merged.refundReasons.length) throw badRequest('Add at least one refund reason');
  res.json(await updateSettings(clean as Partial<Settings>));
});

export default router;
