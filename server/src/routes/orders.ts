import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, HttpError, notFound } from '../lib/errors.js';
import { announceNewOrder, customerCancel, requestRefund, RUNNING_STATUSES } from '../lib/orderFlow.js';
import { createPayment } from '../lib/payments.js';
import { buildQuote, parcelQuote, publicQuote, type QuoteInput } from '../lib/pricing.js';
import { getSettings } from '../lib/settings.js';
import { orderInclude, serializeOrder } from '../lib/serialize.js';
import { debitWallet } from '../lib/wallet.js';
import { idParam, paged, pageParams, phoneSchema, qStr, randomDigits, round2, validate } from '../lib/util.js';

const router = Router();
router.use(['/orders', '/parcel'], requireAuth);

/** New orders are paused while the platform is in maintenance mode (admins can still test). */
async function assertTakingOrders(role: string) {
  if (role === 'admin') return;
  const s = await getSettings();
  if (s.maintenanceMode) throw new HttpError(503, `${s.businessName} is down for maintenance. Please try again a little later.`, 'maintenance');
}

const lineSchema = z.object({
  itemId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(999),
  variation: z.array(z.object({ name: z.string(), option: z.string() })).optional(),
  addons: z.array(z.string()).optional(),
});

const quoteSchema = z.object({
  storeId: z.number().int().positive(),
  items: z.array(lineSchema).min(1),
  orderType: z.enum(['delivery', 'takeaway']).default('delivery'),
  addressId: z.number().int().optional().nullable(),
  couponCode: z.string().trim().optional().nullable(),
  tip: z.number().min(0).max(1000).optional(),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
});

async function quoteFromBody(userId: number, body: z.infer<typeof quoteSchema>) {
  let address = null;
  if (body.orderType === 'delivery' && body.addressId) {
    address = await prisma.address.findFirst({ where: { id: body.addressId, userId } });
    if (!address) throw badRequest('Delivery address not found');
  }
  const input: QuoteInput = {
    userId,
    storeId: body.storeId,
    lines: body.items,
    orderType: body.orderType,
    lat: address?.lat,
    lng: address?.lng,
    couponCode: body.couponCode || undefined,
    tip: body.tip,
    scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
  };
  return { quote: await buildQuote(input), address };
}

router.post('/orders/preview', async (req, res) => {
  const body = validate(quoteSchema, req.body);
  const { quote } = await quoteFromBody(req.user!.id, body);
  res.json(publicQuote(quote));
});

const nextCode = async (id: number) => String(100000 + id);

router.post('/orders', async (req, res) => {
  const body = validate(
    quoteSchema.extend({
      paymentMethod: z.enum(['cod', 'wallet', 'digital']),
      note: z.string().trim().max(500).optional().nullable(),
      prescription: z.string().optional().nullable(),
    }),
    req.body,
  );
  await assertTakingOrders(req.user!.role);
  const userId = req.user!.id;
  const { quote, address } = await quoteFromBody(userId, body);
  if (body.couponCode && quote.couponError) throw badRequest(quote.couponError);
  if (quote.errors.length) throw badRequest(quote.errors[0], { errors: quote.errors });
  if (!quote.paymentMethods[body.paymentMethod]) throw badRequest('This payment method is not available for this order');
  if (quote.requiresPrescription && !body.prescription) throw badRequest('Please upload your prescription to continue');

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        code: `TMP${Date.now()}${randomDigits(4)}`,
        userId,
        storeId: quote.store.id,
        moduleId: quote.store.moduleId,
        zoneId: quote.zoneId,
        orderType: body.orderType,
        status: body.paymentMethod === 'digital' ? 'awaiting_payment' : 'pending',
        paymentMethod: body.paymentMethod,
        paymentStatus: body.paymentMethod === 'wallet' ? 'paid' : 'unpaid',
        subtotal: quote.subtotal,
        itemDiscount: quote.itemDiscount,
        couponCode: quote.couponCode,
        couponDiscount: quote.couponDiscount,
        couponFundedBy: quote.couponFundedBy,
        tax: quote.tax,
        deliveryFee: quote.deliveryFee,
        serviceFee: quote.serviceFee,
        tip: quote.tip,
        total: quote.total,
        distanceKm: quote.distanceKm,
        deliveryAddress: address
          ? JSON.stringify({ label: address.label, contactName: address.contactName, contactPhone: address.contactPhone, address: address.address, details: address.details, lat: address.lat, lng: address.lng })
          : null,
        note: body.note || null,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
        otp: randomDigits(4),
        prescription: body.prescription || null,
        adminCommission: quote.adminCommission,
        adminDeliveryCommission: quote.adminDeliveryCommission,
        storeEarning: quote.storeEarning,
        driverEarning: body.orderType === 'delivery' ? quote.driverEarning : 0,
        items: {
          create: quote.lines.map((l) => ({
            itemId: l.itemId,
            name: l.name,
            image: l.image,
            price: l.unitPrice,
            discount: l.unitDiscount,
            quantity: l.quantity,
            variation: JSON.stringify(l.variation),
            addons: JSON.stringify(l.addons),
            total: l.total,
          })),
        },
        logs: { create: { status: body.paymentMethod === 'digital' ? 'awaiting_payment' : 'pending', note: 'Order placed', actor: 'customer' } },
      },
    });
    const code = await nextCode(created.id);
    const order = await tx.order.update({ where: { id: created.id }, data: { code } });
    for (const l of quote.lines) {
      const item = await tx.item.findUniqueOrThrow({ where: { id: l.itemId } });
      if (item.stock !== null) await tx.item.update({ where: { id: item.id }, data: { stock: { decrement: l.quantity } } });
    }
    if (quote.couponCode) await tx.coupon.update({ where: { code: quote.couponCode }, data: { usedCount: { increment: 1 } } });
    if (body.paymentMethod === 'wallet') await debitWallet(tx, userId, quote.total, 'order_payment', code, `Payment for order #${code}`);
    return order;
  });

  let payment: Awaited<ReturnType<typeof createPayment>> | null = null;
  if (body.paymentMethod === 'digital') {
    const settings = await getSettings();
    payment = await createPayment({ userId, purpose: 'order', amount: order.total, orderId: order.id, label: `${settings.businessName} order #${order.code}` });
  } else {
    await announceNewOrder(order);
  }
  res.status(201).json({ order: { id: order.id, code: order.code, status: order.status, total: round2(order.total) }, payment });
});

router.get('/orders', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 10);
  const scope = qStr(req.query.scope);
  const where = {
    userId: req.user!.id,
    ...(scope === 'running' ? { status: { in: RUNNING_STATUSES } } : scope === 'history' ? { status: { notIn: RUNNING_STATUSES } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: { items: true, store: { include: { module: true } }, module: true, reviews: true, parcelCategory: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);
  res.json(paged(rows.map((o) => serializeOrder(o, 'customer')), total, page, limit));
});

router.get('/orders/:id', async (req, res) => {
  const order = await prisma.order.findFirst({ where: { id: idParam(req), userId: req.user!.id }, include: orderInclude });
  if (!order) throw notFound('Order not found');
  const payment = await prisma.payment.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } });
  res.json({ ...serializeOrder(order, 'customer'), payment: payment ? { ref: payment.ref, status: payment.status, gateway: payment.gateway } : null });
});

router.post('/orders/:id/cancel', async (req, res) => {
  const body = validate(z.object({ reason: z.string().trim().min(2).max(200) }), req.body);
  const order = await prisma.order.findFirst({ where: { id: idParam(req), userId: req.user!.id } });
  if (!order) throw notFound('Order not found');
  await customerCancel(order, body.reason);
  res.json({ ok: true });
});

/** Retry digital payment, or switch an unpaid order to cash on delivery / wallet. */
router.post('/orders/:id/pay', async (req, res) => {
  const body = validate(z.object({ paymentMethod: z.enum(['cod', 'wallet', 'digital']) }), req.body);
  const order = await prisma.order.findFirst({ where: { id: idParam(req), userId: req.user!.id } });
  if (!order) throw notFound('Order not found');
  if (order.status !== 'awaiting_payment') throw badRequest('This order does not need payment');
  const settings = await getSettings();
  if (body.paymentMethod === 'digital') {
    const payment = await createPayment({ userId: order.userId, purpose: 'order', amount: order.total, orderId: order.id, label: `${settings.businessName} order #${order.code}` });
    return res.json({ payment });
  }
  if (body.paymentMethod === 'cod' && !settings.codEnabled) throw badRequest('Cash on delivery is not available');
  const updated = await prisma.$transaction(async (tx) => {
    if (body.paymentMethod === 'wallet') await debitWallet(tx, order.userId, order.total, 'order_payment', order.code, `Payment for order #${order.code}`);
    const o = await tx.order.update({
      where: { id: order.id },
      data: { status: 'pending', paymentMethod: body.paymentMethod, paymentStatus: body.paymentMethod === 'wallet' ? 'paid' : 'unpaid' },
    });
    await tx.orderLog.create({ data: { orderId: order.id, status: 'pending', note: `Payment method changed to ${body.paymentMethod.toUpperCase()}`, actor: 'customer' } });
    return o;
  });
  await announceNewOrder(updated);
  res.json({ ok: true });
});

router.post('/orders/:id/review', async (req, res) => {
  const body = validate(
    z.object({
      storeRating: z.number().int().min(1).max(5).optional(),
      storeComment: z.string().trim().max(500).optional(),
      driverRating: z.number().int().min(1).max(5).optional(),
      driverComment: z.string().trim().max(500).optional(),
      items: z.array(z.object({ itemId: z.number().int(), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() })).optional(),
    }),
    req.body,
  );
  const order = await prisma.order.findFirst({ where: { id: idParam(req), userId: req.user!.id }, include: { items: true, reviews: true } });
  if (!order) throw notFound('Order not found');
  if (!['delivered', 'refund_requested', 'refunded'].includes(order.status)) throw badRequest('You can review an order after it is delivered');
  if (order.reviews.length) throw badRequest('You have already reviewed this order');
  const userId = req.user!.id;
  await prisma.$transaction(async (tx) => {
    if (body.storeRating && order.storeId) {
      await tx.review.create({ data: { userId, orderId: order.id, storeId: order.storeId, rating: body.storeRating, comment: body.storeComment } });
      const agg = await tx.review.aggregate({ where: { storeId: order.storeId, itemId: null, deliveryManId: null }, _avg: { rating: true }, _count: { _all: true } });
      await tx.store.update({ where: { id: order.storeId }, data: { rating: agg._avg.rating || 0, ratingCount: agg._count._all } });
    }
    if (body.driverRating && order.deliveryManId) {
      await tx.review.create({ data: { userId, orderId: order.id, deliveryManId: order.deliveryManId, rating: body.driverRating, comment: body.driverComment } });
      const agg = await tx.review.aggregate({ where: { deliveryManId: order.deliveryManId }, _avg: { rating: true }, _count: { _all: true } });
      await tx.deliveryMan.update({ where: { id: order.deliveryManId }, data: { rating: agg._avg.rating || 0, ratingCount: agg._count._all } });
    }
    for (const r of body.items || []) {
      if (!order.items.some((i) => i.itemId === r.itemId)) continue;
      await tx.review.create({ data: { userId, orderId: order.id, itemId: r.itemId, storeId: order.storeId, rating: r.rating, comment: r.comment } });
      const agg = await tx.review.aggregate({ where: { itemId: r.itemId }, _avg: { rating: true }, _count: { _all: true } });
      await tx.item.update({ where: { id: r.itemId }, data: { rating: agg._avg.rating || 0, ratingCount: agg._count._all } });
    }
  });
  res.json({ ok: true });
});

router.post('/orders/:id/refund', async (req, res) => {
  const body = validate(z.object({ reason: z.string().trim().min(2).max(200), note: z.string().trim().max(500).optional(), image: z.string().optional() }), req.body);
  const order = await prisma.order.findFirst({ where: { id: idParam(req), userId: req.user!.id } });
  if (!order) throw notFound('Order not found');
  const refund = await requestRefund(order, body);
  res.status(201).json(refund);
});

// ----------------------------------------------------------------------------
// Parcel delivery

const pointSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema,
  address: z.string().trim().min(3).max(300),
  details: z.string().trim().max(200).optional().nullable(),
  lat: z.number(),
  lng: z.number(),
});

router.post('/parcel/preview', async (req, res) => {
  const body = validate(
    z.object({
      parcelCategoryId: z.number().int(),
      sender: z.object({ lat: z.number(), lng: z.number() }),
      receiver: z.object({ lat: z.number(), lng: z.number() }),
      tip: z.number().min(0).optional(),
    }),
    req.body,
  );
  const q = await parcelQuote(body);
  res.json({
    distanceKm: q.distanceKm,
    deliveryFee: q.deliveryFee,
    tip: q.tip,
    total: q.total,
    paymentMethods: q.paymentMethods,
    zone: q.zone ? { id: q.zone.id, name: q.zone.name } : null,
    errors: q.errors,
  });
});

router.post('/parcel', async (req, res) => {
  const body = validate(
    z.object({
      parcelCategoryId: z.number().int(),
      sender: pointSchema,
      receiver: pointSchema,
      chargePayer: z.enum(['sender', 'receiver']).default('sender'),
      paymentMethod: z.enum(['cod', 'wallet', 'digital']),
      note: z.string().trim().max(500).optional().nullable(),
      tip: z.number().min(0).max(1000).optional(),
    }),
    req.body,
  );
  await assertTakingOrders(req.user!.role);
  const q = await parcelQuote(body);
  if (q.errors.length) throw badRequest(q.errors[0]);
  if (body.chargePayer === 'receiver' && body.paymentMethod !== 'cod') throw badRequest('When the receiver pays, only cash on delivery is available');
  if (!q.paymentMethods[body.paymentMethod]) throw badRequest('This payment method is not available');
  const parcelModule = await prisma.module.findFirst({ where: { type: 'parcel', status: true } });
  if (!parcelModule) throw badRequest('Parcel delivery is not available right now');
  const userId = req.user!.id;
  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        code: `TMP${Date.now()}${randomDigits(4)}`,
        userId,
        moduleId: parcelModule.id,
        zoneId: q.zone!.id,
        orderType: 'parcel',
        status: body.paymentMethod === 'digital' ? 'awaiting_payment' : 'pending',
        paymentMethod: body.paymentMethod,
        paymentStatus: body.paymentMethod === 'wallet' ? 'paid' : 'unpaid',
        deliveryFee: q.deliveryFee,
        tip: q.tip,
        total: q.total,
        distanceKm: q.distanceKm,
        parcelCategoryId: q.category.id,
        senderInfo: JSON.stringify(body.sender),
        receiverInfo: JSON.stringify(body.receiver),
        deliveryAddress: JSON.stringify({ contactName: body.receiver.name, contactPhone: body.receiver.phone, address: body.receiver.address, details: body.receiver.details, lat: body.receiver.lat, lng: body.receiver.lng }),
        chargePayer: body.chargePayer,
        note: body.note || null,
        otp: randomDigits(4),
        driverEarning: q.driverEarning,
        adminDeliveryCommission: q.adminDeliveryCommission,
        logs: { create: { status: body.paymentMethod === 'digital' ? 'awaiting_payment' : 'pending', note: 'Parcel request placed', actor: 'customer' } },
      },
    });
    const code = await nextCode(created.id);
    const order = await tx.order.update({ where: { id: created.id }, data: { code } });
    if (body.paymentMethod === 'wallet') await debitWallet(tx, userId, q.total, 'order_payment', code, `Payment for parcel #${code}`);
    return order;
  });
  let payment: Awaited<ReturnType<typeof createPayment>> | null = null;
  if (body.paymentMethod === 'digital') {
    payment = await createPayment({ userId, purpose: 'order', amount: order.total, orderId: order.id, label: `Parcel delivery #${order.code}` });
  } else {
    await announceNewOrder(order);
  }
  res.status(201).json({ order: { id: order.id, code: order.code, status: order.status, total: round2(order.total) }, payment });
});

export default router;
