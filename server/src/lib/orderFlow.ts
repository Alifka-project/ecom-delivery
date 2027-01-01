import type { DeliveryMan, Order, Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { notify, notifyAdmins } from './notify.js';
import { emitTo, rooms } from './realtime.js';
import { formatMoney, getSettings } from './settings.js';
import { creditWallet } from './wallet.js';
import { createLimiter, tooManyRequests } from './rateLimit.js';
import { round2 } from './util.js';

/** Wrong order-code guesses allowed per order before entry is paused (codes are 4 digits). */
const codeGuesses = createLimiter(5, 15 * 60_000);

function checkOrderCode(order: Pick<Order, 'id' | 'otp'>, entered: string | undefined, message: string) {
  const key = `order:${order.id}`;
  const wait = codeGuesses.blockedFor(key);
  if (wait) throw tooManyRequests(wait, 'wrong codes for this order');
  if ((entered || '').trim() === order.otp) return codeGuesses.clear(key);
  codeGuesses.hit(key);
  throw badRequest(message);
}

type Tx = Prisma.TransactionClient;
export type Actor = 'customer' | 'store' | 'driver' | 'admin' | 'system';

export const ACTIVE_STATUSES = ['pending', 'confirmed', 'processing', 'handover', 'picked_up'];
export const RUNNING_STATUSES = ['awaiting_payment', ...ACTIVE_STATUSES];
/** Orders a rider is still working on. A rider can accept a store order before the store confirms it. */
export const DRIVER_ACTIVE = ['pending', 'confirmed', 'processing', 'handover', 'picked_up'];

export const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'awaiting payment',
  pending: 'pending',
  confirmed: 'confirmed',
  processing: 'being prepared',
  handover: 'ready for pickup',
  picked_up: 'on the way',
  delivered: 'delivered',
  canceled: 'canceled',
  failed: 'failed',
  refund_requested: 'refund requested',
  refunded: 'refunded',
};

const TIMESTAMP: Record<string, string> = {
  confirmed: 'confirmedAt',
  processing: 'processingAt',
  handover: 'handoverAt',
  picked_up: 'pickedUpAt',
  delivered: 'deliveredAt',
  canceled: 'canceledAt',
  failed: 'canceledAt',
};

/** Light payload: every party refetches the detail they are allowed to see. */
export async function broadcastOrder(orderId: number, extra: Record<string, unknown> = {}) {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, code: true, status: true, paymentStatus: true, userId: true, storeId: true, deliveryManId: true, zoneId: true, updatedAt: true },
  });
  if (!o) return;
  const targets = [rooms.order(o.id), rooms.user(o.userId), rooms.admin];
  if (o.storeId) targets.push(rooms.store(o.storeId));
  if (o.deliveryManId) targets.push(rooms.driver(o.deliveryManId));
  emitTo(targets, 'order:update', { id: o.id, code: o.code, status: o.status, paymentStatus: o.paymentStatus, deliveryManId: o.deliveryManId, updatedAt: o.updatedAt, ...extra });
}

async function settleDelivered(tx: Tx, order: Order) {
  const settings = await getSettings();
  let paymentStatus = order.paymentStatus;
  if (order.paymentMethod === 'cod' && order.paymentStatus !== 'paid') {
    paymentStatus = 'paid';
    if (order.orderType === 'takeaway' && order.storeId) {
      await tx.store.update({ where: { id: order.storeId }, data: { cashInHand: { increment: order.total } } });
    } else if (order.deliveryManId) {
      await tx.deliveryMan.update({ where: { id: order.deliveryManId }, data: { cashInHand: { increment: order.total } } });
    }
  }
  await tx.order.update({ where: { id: order.id }, data: { paymentStatus } });
  if (order.storeId) {
    await tx.store.update({
      where: { id: order.storeId },
      data: { walletBalance: { increment: order.storeEarning }, totalEarning: { increment: order.storeEarning }, orderCount: { increment: 1 } },
    });
  }
  if (order.deliveryManId) {
    await tx.deliveryMan.update({
      where: { id: order.deliveryManId },
      data: { walletBalance: { increment: order.driverEarning }, totalEarning: { increment: order.driverEarning }, orderCount: { increment: 1 } },
    });
  }
  const orderItems = await tx.orderItem.findMany({ where: { orderId: order.id } });
  for (const oi of orderItems) {
    if (oi.itemId) await tx.item.update({ where: { id: oi.itemId }, data: { orderCount: { increment: oi.quantity } } }).catch(() => undefined);
  }

  let points = 0;
  if (settings.loyaltyEnabled) {
    const spend = order.orderType === 'parcel' ? order.deliveryFee : order.subtotal - order.itemDiscount - order.couponDiscount;
    points = Math.floor(Math.max(0, spend) * settings.loyaltyPointsPerCurrency);
    if (points > 0) {
      await tx.user.update({ where: { id: order.userId }, data: { loyaltyPoints: { increment: points } } });
      await tx.loyaltyTransaction.create({ data: { userId: order.userId, type: 'earned', points, reference: order.code } });
    }
  }

  let referrerId: number | null = null;
  const user = await tx.user.findUniqueOrThrow({ where: { id: order.userId } });
  if (settings.referralEnabled && settings.referralBonus > 0 && user.referredById && !user.referralRewarded) {
    referrerId = user.referredById;
    await creditWallet(tx, referrerId, settings.referralBonus, 'referral_bonus', order.code, `Referral bonus — ${user.name} completed their first order`);
    await tx.user.update({ where: { id: user.id }, data: { referralRewarded: true } });
  }
  return { points, referrerId, referralBonus: settings.referralBonus, refereeName: user.name };
}

/** Sender-paid cash parcels are paid when the rider collects them: record the cash with the rider right away. */
async function settlePickup(tx: Tx, order: Order): Promise<Order> {
  if (order.orderType !== 'parcel' || order.chargePayer !== 'sender' || order.paymentMethod !== 'cod' || order.paymentStatus === 'paid' || !order.deliveryManId) {
    return order;
  }
  await tx.deliveryMan.update({ where: { id: order.deliveryManId }, data: { cashInHand: { increment: order.total } } });
  return tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'paid' } });
}

async function revertOrder(tx: Tx, order: Order) {
  const orderItems = await tx.orderItem.findMany({ where: { orderId: order.id } });
  for (const oi of orderItems) {
    if (!oi.itemId) continue;
    const item = await tx.item.findUnique({ where: { id: oi.itemId } });
    if (item && item.stock !== null) await tx.item.update({ where: { id: item.id }, data: { stock: { increment: oi.quantity } } });
  }
  if (order.couponCode) {
    await tx.coupon.updateMany({ where: { code: order.couponCode, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  }
  if (order.paymentStatus === 'paid') {
    await creditWallet(tx, order.userId, order.total, 'order_refund', order.code, `Refund for canceled order #${order.code}`);
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'refunded' } });
    return true;
  }
  return false;
}

interface TransitionOpts {
  actor: Actor;
  note?: string;
  data?: Prisma.OrderUncheckedUpdateInput;
}

async function transition(orderId: number, from: string[], to: string, opts: TransitionOpts) {
  let settlement: Awaited<ReturnType<typeof settleDelivered>> | null = null;
  let refunded = false;
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw notFound('Order not found');
    if (!from.includes(order.status)) {
      throw badRequest(`This order is ${STATUS_LABEL[order.status] || order.status} and cannot be marked as ${STATUS_LABEL[to] || to}`);
    }
    const ts = TIMESTAMP[to];
    let next = await tx.order.update({
      where: { id: orderId },
      data: { status: to, ...(ts ? { [ts]: new Date() } : {}), ...(opts.data || {}) },
    });
    if (to === 'picked_up') next = await settlePickup(tx, next);
    await tx.orderLog.create({ data: { orderId, status: to, note: opts.note, actor: opts.actor } });
    if (to === 'delivered') settlement = await settleDelivered(tx, next);
    if (to === 'canceled' || to === 'failed') refunded = await revertOrder(tx, next);
    return next;
  });
  await afterTransition(updated, to, { ...opts, refunded, settlement });
  return updated;
}

async function afterTransition(
  order: Order,
  to: string,
  opts: TransitionOpts & { refunded?: boolean; settlement?: Awaited<ReturnType<typeof settleDelivered>> | null },
) {
  const full = await prisma.order.findUnique({
    where: { id: order.id },
    include: { store: true, deliveryMan: { include: { user: true } } },
  });
  if (!full) return;
  const storeName = full.store?.name || 'The store';
  const riderName = full.deliveryMan?.user?.name || 'Your rider';
  const code = full.code;
  const data = { orderId: full.id, code };
  const isParcel = full.orderType === 'parcel';
  const isTakeaway = full.orderType === 'takeaway';

  const customerMsg: Record<string, [string, string] | undefined> = {
    pending: ['Order placed', isParcel ? `Parcel request #${code} placed. We are finding a rider for you.` : `Order #${code} placed. Waiting for ${storeName} to confirm.`],
    confirmed: isParcel ? ['Rider assigned', `${riderName} accepted your parcel #${code} and is heading to the pickup point.`] : ['Order confirmed', `${storeName} confirmed your order #${code}.`],
    processing: ['Preparing your order', `${storeName} is preparing order #${code}${full.processingTime ? ` — ready in about ${full.processingTime} min` : ''}.`],
    handover: isTakeaway ? ['Ready for pickup', `Order #${code} is ready. Show your code ${full.otp} at ${storeName}.`] : ['Order is ready', `Order #${code} is packed and waiting for the rider.`],
    picked_up: ['On the way', isParcel ? `${riderName} picked up parcel #${code}.` : `${riderName} picked up order #${code} and is on the way.`],
    delivered: ['Delivered', `Order #${code} has been delivered. Enjoy! Rate your experience to help others.`],
    canceled: ['Order canceled', `Order #${code} was canceled${full.cancelReason ? `: ${full.cancelReason}` : '.'}${opts.refunded ? ' The amount has been refunded to your wallet.' : ''}`],
    failed: ['Order failed', `Order #${code} could not be completed.${opts.refunded ? ' The amount has been refunded to your wallet.' : ''}`],
  };
  const cm = customerMsg[to];
  if (cm && opts.actor !== 'customer') await notify(full.userId, { title: cm[0], body: cm[1], type: 'order', data });
  if (to === 'pending' && opts.actor === 'customer' && cm) await notify(full.userId, { title: cm[0], body: cm[1], type: 'order', data });

  // Store owner
  if (full.store) {
    const ownerId = full.store.ownerId;
    if (to === 'pending') {
      await notify(ownerId, { title: 'New order received', body: `Order #${code} • ${full.paymentMethod.toUpperCase()} • please confirm it.`, type: 'order', data });
      emitTo(rooms.store(full.store.id), 'order:new', { id: full.id, code, total: full.total });
    }
    if (to === 'canceled' && opts.actor !== 'store') {
      await notify(ownerId, { title: 'Order canceled', body: `Order #${code} was canceled by ${opts.actor}${full.cancelReason ? `: ${full.cancelReason}` : ''}.`, type: 'order', data });
    }
    if (to === 'picked_up') await notify(ownerId, { title: 'Order picked up', body: `${riderName} picked up order #${code}.`, type: 'order', data });
    if (to === 'delivered') await notify(ownerId, { title: 'Order delivered', body: `Order #${code} was delivered. Earnings added to your wallet.`, type: 'order', data });
  }

  // Assigned rider
  if (full.deliveryMan) {
    if (to === 'handover' && !isTakeaway) {
      await notify(full.deliveryMan.userId, { title: 'Order ready for pickup', body: `Order #${code} is ready at ${storeName}.`, type: 'order', data });
    }
    if (to === 'canceled' || to === 'failed') {
      await notify(full.deliveryMan.userId, { title: 'Order canceled', body: `Order #${code} has been canceled. No further action is needed.`, type: 'order', data });
    }
  }

  // Dispatch to riders in the zone
  const settings = await getSettings();
  const needsRider = !full.deliveryManId && !isTakeaway && full.zoneId;
  const dispatchable =
    (isParcel && to === 'pending') ||
    (!isParcel && ['confirmed', 'processing', 'handover'].includes(to)) ||
    (!isParcel && to === 'pending' && settings.orderConfirmationModel === 'deliveryman');
  if (needsRider && dispatchable) {
    emitTo(rooms.zoneDrivers(full.zoneId!), 'order:available', { id: full.id, code, total: full.total, orderType: full.orderType });
  }
  if (['canceled', 'failed', 'delivered'].includes(to) && full.zoneId) {
    emitTo(rooms.zoneDrivers(full.zoneId), 'order:taken', { id: full.id });
  }

  if (to === 'pending') emitTo(rooms.admin, 'order:new', { id: full.id, code, total: full.total });

  if (to === 'delivered' && opts.settlement?.referrerId) {
    await notify(opts.settlement.referrerId, {
      title: 'You earned a referral bonus! 🎉',
      body: `${opts.settlement.refereeName} completed their first order. ${formatMoney(opts.settlement.referralBonus, await getSettings())} has been added to your wallet.`,
      type: 'general',
    });
  }
  await broadcastOrder(full.id);
}

// ----------------------------------------------------------------------------
// Public operations

export async function announceNewOrder(order: Order) {
  await afterTransition(order, order.status, { actor: 'customer' });
}

export async function confirmOrderPayment(orderId: number) {
  return transition(orderId, ['awaiting_payment'], 'pending', {
    actor: 'system',
    note: 'Payment received',
    data: { paymentStatus: 'paid' },
  });
}

export async function customerCancel(order: Order, reason: string) {
  if (!['awaiting_payment', 'pending'].includes(order.status)) {
    throw badRequest('This order can no longer be canceled. Please contact support.');
  }
  return transition(order.id, ['awaiting_payment', 'pending'], 'canceled', {
    actor: 'customer',
    note: reason,
    data: { cancelReason: reason, canceledBy: 'customer' },
  });
}

export async function storeUpdateStatus(
  storeId: number,
  orderId: number,
  to: string,
  opts: { processingTime?: number; reason?: string; otp?: string },
) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.storeId !== storeId) throw notFound('Order not found');
  switch (to) {
    case 'confirmed':
      return transition(orderId, ['pending'], 'confirmed', { actor: 'store', note: 'Accepted by store' });
    case 'processing':
      return transition(orderId, ['confirmed'], 'processing', {
        actor: 'store',
        note: opts.processingTime ? `Preparing — ready in ${opts.processingTime} min` : 'Preparing',
        data: { processingTime: opts.processingTime ?? null },
      });
    case 'handover':
      return transition(orderId, ['confirmed', 'processing'], 'handover', { actor: 'store', note: 'Ready for pickup' });
    case 'delivered': {
      if (order.orderType !== 'takeaway') throw badRequest('Only takeaway orders can be completed by the store');
      const settings = await getSettings();
      if (settings.deliveryVerification) checkOrderCode(order, opts.otp, 'Incorrect order code. Ask the customer for their 4-digit code.');
      return transition(orderId, ['handover'], 'delivered', { actor: 'store', note: 'Picked up by customer' });
    }
    case 'canceled':
      if (!opts.reason) throw badRequest('Please provide a reason');
      return transition(orderId, ['pending', 'confirmed', 'processing'], 'canceled', {
        actor: 'store',
        note: opts.reason,
        data: { cancelReason: opts.reason, canceledBy: 'store' },
      });
    default:
      throw badRequest('Unsupported status');
  }
}

export async function driverAccept(dm: DeliveryMan, orderId: number) {
  const settings = await getSettings();
  if (!dm.isOnline) throw badRequest('Go online to accept orders');
  const active = await prisma.order.count({ where: { deliveryManId: dm.id, status: { in: DRIVER_ACTIVE } } });
  if (active >= settings.dmMaxActiveOrders) throw badRequest(`You can carry up to ${settings.dmMaxActiveOrders} orders at a time`);
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw notFound('Order not found');
  if (order.zoneId !== dm.zoneId) throw forbidden('This order is outside your zone');
  if (order.orderType === 'takeaway') throw badRequest('Takeaway orders do not need a rider');
  const allowed =
    order.orderType === 'parcel'
      ? ['pending']
      : settings.orderConfirmationModel === 'deliveryman'
        ? ['pending', 'confirmed', 'processing', 'handover']
        : ['confirmed', 'processing', 'handover'];
  if (!allowed.includes(order.status)) throw badRequest('This order is no longer available');
  const res = await prisma.order.updateMany({
    where: { id: orderId, deliveryManId: null },
    data: { deliveryManId: dm.id, dmAcceptedAt: new Date() },
  });
  if (res.count === 0) throw conflict('Another rider already accepted this order');
  const user = await prisma.user.findUniqueOrThrow({ where: { id: dm.userId } });
  await prisma.orderLog.create({ data: { orderId, status: 'rider_assigned', note: `${user.name} accepted the delivery`, actor: 'driver' } });
  if (order.orderType === 'parcel') {
    await transition(orderId, ['pending'], 'confirmed', { actor: 'driver', note: 'Rider is heading to pickup' });
  } else {
    await notify(order.userId, { title: 'Rider assigned', body: `${user.name} will deliver your order #${order.code}.`, type: 'order', data: { orderId, code: order.code } });
    const store = order.storeId ? await prisma.store.findUnique({ where: { id: order.storeId } }) : null;
    if (store) await notify(store.ownerId, { title: 'Rider assigned', body: `${user.name} is assigned to order #${order.code}.`, type: 'order', data: { orderId, code: order.code } });
    await broadcastOrder(orderId);
  }
  if (order.zoneId) emitTo(rooms.zoneDrivers(order.zoneId), 'order:taken', { id: orderId });
  return prisma.order.findUniqueOrThrow({ where: { id: orderId } });
}

export async function driverPickup(dm: DeliveryMan, orderId: number) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.deliveryManId !== dm.id) throw notFound('Order not found');
  const from = order.orderType === 'parcel' ? ['confirmed'] : ['handover'];
  if (!from.includes(order.status)) {
    throw badRequest(order.orderType === 'parcel' ? 'This parcel cannot be picked up now' : 'Wait until the store marks the order as ready');
  }
  return transition(orderId, from, 'picked_up', { actor: 'driver', note: 'Picked up by rider' });
}

export async function driverDeliver(dm: DeliveryMan, orderId: number, otp?: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.deliveryManId !== dm.id) throw notFound('Order not found');
  const settings = await getSettings();
  if (settings.deliveryVerification) checkOrderCode(order, otp, 'Incorrect delivery code. Ask the customer for the 4-digit code shown in their app.');
  return transition(orderId, ['picked_up'], 'delivered', { actor: 'driver', note: 'Delivered to customer' });
}

export async function adminAssign(orderId: number, deliveryManId: number) {
  const [order, dm] = await Promise.all([
    prisma.order.findUnique({ where: { id: orderId } }),
    prisma.deliveryMan.findUnique({ where: { id: deliveryManId }, include: { user: true } }),
  ]);
  if (!order) throw notFound('Order not found');
  if (!dm || dm.status !== 'approved') throw badRequest('Rider not available');
  if (['delivered', 'canceled', 'failed', 'refunded', 'refund_requested'].includes(order.status)) throw badRequest('This order is already closed');
  if (order.orderType === 'takeaway') throw badRequest('Takeaway orders do not need a rider');
  const previous = order.deliveryManId;
  await prisma.order.update({ where: { id: orderId }, data: { deliveryManId: dm.id, dmAcceptedAt: new Date() } });
  await prisma.orderLog.create({ data: { orderId, status: 'rider_assigned', note: `Assigned to ${dm.user.name} by admin`, actor: 'admin' } });
  await notify(dm.userId, { title: 'New delivery assigned', body: `Order #${order.code} has been assigned to you.`, type: 'order', data: { orderId, code: order.code } });
  await notify(order.userId, { title: 'Rider assigned', body: `${dm.user.name} will deliver your order #${order.code}.`, type: 'order', data: { orderId, code: order.code } });
  if (previous && previous !== dm.id) {
    const prev = await prisma.deliveryMan.findUnique({ where: { id: previous } });
    if (prev) await notify(prev.userId, { title: 'Order reassigned', body: `Order #${order.code} was reassigned to another rider.`, type: 'order', data: { orderId } });
  }
  if (order.orderType === 'parcel' && order.status === 'pending') {
    await transition(orderId, ['pending'], 'confirmed', { actor: 'admin', note: 'Rider assigned by admin' });
  } else {
    await broadcastOrder(orderId);
  }
  if (order.zoneId) emitTo(rooms.zoneDrivers(order.zoneId), 'order:taken', { id: orderId });
}

const ADMIN_FLOW: Record<string, string[]> = {
  pending: ['awaiting_payment'],
  confirmed: ['pending'],
  processing: ['pending', 'confirmed'],
  handover: ['pending', 'confirmed', 'processing'],
  picked_up: ['confirmed', 'processing', 'handover'],
  delivered: ['confirmed', 'processing', 'handover', 'picked_up'],
  canceled: ['awaiting_payment', 'pending', 'confirmed', 'processing', 'handover', 'picked_up'],
  failed: ['picked_up', 'handover'],
};

export async function adminSetStatus(orderId: number, to: string, reason?: string) {
  const from = ADMIN_FLOW[to];
  if (!from) throw badRequest('Unsupported status');
  return transition(orderId, from, to, {
    actor: 'admin',
    note: reason || `Marked ${STATUS_LABEL[to] || to} by admin`,
    data: to === 'canceled' || to === 'failed' ? { cancelReason: reason || 'Canceled by admin', canceledBy: 'admin' } : to === 'pending' ? { paymentStatus: 'paid' } : undefined,
  });
}

// ----------------------------------------------------------------------------
// Refunds

export async function requestRefund(order: Order, input: { reason: string; note?: string; image?: string }) {
  const settings = await getSettings();
  if (!settings.refundEnabled) throw badRequest('Refunds are not available right now');
  if (order.status !== 'delivered') throw badRequest('Only delivered orders can be refunded');
  const days = (Date.now() - (order.deliveredAt?.getTime() || 0)) / 86400000;
  if (days > settings.refundDays) throw badRequest(`Refunds must be requested within ${settings.refundDays} days of delivery`);
  const existing = await prisma.refund.findUnique({ where: { orderId: order.id } });
  if (existing) throw conflict('A refund request already exists for this order');
  const refund = await prisma.$transaction(async (tx) => {
    const r = await tx.refund.create({
      data: { orderId: order.id, userId: order.userId, reason: input.reason, note: input.note, image: input.image, amount: order.total },
    });
    await tx.order.update({ where: { id: order.id }, data: { status: 'refund_requested' } });
    await tx.orderLog.create({ data: { orderId: order.id, status: 'refund_requested', note: input.reason, actor: 'customer' } });
    return r;
  });
  await notifyAdmins({ title: 'New refund request', body: `Order #${order.code}: ${input.reason}`, type: 'order', data: { orderId: order.id, refundId: refund.id } });
  await broadcastOrder(order.id);
  return refund;
}

export async function resolveRefund(refundId: number, approve: boolean, input: { adminNote?: string; amount?: number }) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, include: { order: true } });
  if (!refund) throw notFound('Refund not found');
  if (refund.status !== 'pending') throw badRequest('This refund has already been processed');
  const order = refund.order;
  const amount = round2(Math.min(input.amount ?? refund.amount, order.total));
  const amountText = formatMoney(amount, await getSettings());
  await prisma.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: refundId }, data: { status: approve ? 'approved' : 'rejected', adminNote: input.adminNote, amount: approve ? amount : refund.amount } });
    if (approve) {
      await creditWallet(tx, order.userId, amount, 'order_refund', order.code, `Refund for order #${order.code}`);
      await tx.order.update({ where: { id: order.id }, data: { status: 'refunded', paymentStatus: 'refunded' } });
      if (order.storeId && order.storeEarning > 0) {
        await tx.store.update({ where: { id: order.storeId }, data: { walletBalance: { decrement: Math.min(order.storeEarning, amount) } } });
      }
      await tx.orderLog.create({ data: { orderId: order.id, status: 'refunded', note: input.adminNote || `Refunded ${amountText} to wallet`, actor: 'admin' } });
    } else {
      await tx.order.update({ where: { id: order.id }, data: { status: 'delivered' } });
      await tx.orderLog.create({ data: { orderId: order.id, status: 'refund_rejected', note: input.adminNote || 'Refund request rejected', actor: 'admin' } });
    }
  });
  await notify(order.userId, {
    title: approve ? 'Refund approved' : 'Refund request declined',
    body: approve ? `${amountText} has been refunded to your wallet for order #${order.code}.` : `Your refund request for order #${order.code} was declined. ${input.adminNote || ''}`.trim(),
    type: 'order',
    data: { orderId: order.id, code: order.code },
  });
  await broadcastOrder(order.id);
}

// ----------------------------------------------------------------------------
// Background jobs

export async function cancelStaleUnpaidOrders() {
  const settings = await getSettings();
  const cutoff = new Date(Date.now() - settings.autoCancelUnpaidMinutes * 60000);
  const stale = await prisma.order.findMany({ where: { status: 'awaiting_payment', createdAt: { lt: cutoff } }, select: { id: true } });
  for (const o of stale) {
    await transition(o.id, ['awaiting_payment'], 'canceled', {
      actor: 'system',
      note: 'Payment not completed in time',
      data: { cancelReason: 'Payment not completed', canceledBy: 'system' },
    }).catch((e) => console.error('auto-cancel failed', o.id, e));
  }
}
