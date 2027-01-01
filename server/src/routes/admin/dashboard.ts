import { Router, type Request } from 'express';
import type { Order, Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { serializeItem, serializeOrder, serializeStore } from '../../lib/serialize.js';
import { addDays, dateKey, daysAgo, endOfDay, parseDay, qNum, qStr, round2, startOfDay } from '../../lib/util.js';

const router = Router();

export const adminEarningOf = (o: Pick<Order, 'adminCommission' | 'adminDeliveryCommission' | 'serviceFee' | 'couponFundedBy' | 'couponDiscount'>) =>
  o.adminCommission + o.adminDeliveryCommission + o.serviceFee - (o.couponFundedBy === 'admin' ? o.couponDiscount : 0);

function dateRange(req: Request) {
  let from = parseDay(req.query.from) ?? daysAgo(29);
  let to = endOfDay(parseDay(req.query.to) ?? new Date());
  if (to < from) to = endOfDay(from);
  // keep reports to at most a year so the daily series stays small
  if (from < daysAgo(365, to)) from = daysAgo(365, to);
  return { from, to };
}

function dailySeries(from: Date, to: Date, rows: Array<Pick<Order, 'deliveredAt' | 'createdAt' | 'total' | 'adminCommission' | 'adminDeliveryCommission' | 'serviceFee' | 'couponFundedBy' | 'couponDiscount' | 'status'>>) {
  const out: { date: string; orders: number; delivered: number; sales: number; earning: number }[] = [];
  for (let day = startOfDay(from); day.getTime() <= to.getTime(); day = addDays(day, 1)) {
    const sameDay = (d?: Date | null) => !!d && startOfDay(d).getTime() === day.getTime();
    const placed = rows.filter((r) => sameDay(r.createdAt));
    const delivered = rows.filter((r) => r.status === 'delivered' && sameDay(r.deliveredAt));
    out.push({
      date: dateKey(day),
      orders: placed.length,
      delivered: delivered.length,
      sales: round2(delivered.reduce((s, r) => s + r.total, 0)),
      earning: round2(delivered.reduce((s, r) => s + adminEarningOf(r), 0)),
    });
  }
  return out;
}

router.get('/admin/dashboard', async (req, res) => {
  const moduleId = qNum(req.query.moduleId);
  const days = Math.min(365, Math.max(7, qNum(req.query.days) || 30));
  const from = daysAgo(days - 1);
  const to = endOfDay();
  const mw: Prisma.OrderWhereInput = moduleId ? { moduleId } : {};
  const [
    statusCounts, rangeOrders, customers, stores, drivers, items, pendingStores, pendingDrivers,
    pendingWithdrawals, pendingRefunds, topStores, topItems, recent, modules, deliveredAll, onlineDrivers,
  ] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], where: mw, _count: { _all: true } }),
    prisma.order.findMany({
      where: { ...mw, OR: [{ createdAt: { gte: from } }, { deliveredAt: { gte: from } }] },
      select: { id: true, moduleId: true, userId: true, deliveredAt: true, createdAt: true, total: true, adminCommission: true, adminDeliveryCommission: true, serviceFee: true, couponFundedBy: true, couponDiscount: true, status: true },
    }),
    prisma.user.count({ where: { role: 'customer' } }),
    prisma.store.count({ where: { status: 'approved', ...(moduleId ? { moduleId } : {}) } }),
    prisma.deliveryMan.count({ where: { status: 'approved' } }),
    prisma.item.count({ where: moduleId ? { moduleId } : {} }),
    prisma.store.count({ where: { status: 'pending' } }),
    prisma.deliveryMan.count({ where: { status: 'pending' } }),
    prisma.withdrawRequest.count({ where: { status: 'pending' } }),
    prisma.refund.count({ where: { status: 'pending' } }),
    prisma.store.findMany({ where: { status: 'approved', ...(moduleId ? { moduleId } : {}) }, include: { module: true }, orderBy: { orderCount: 'desc' }, take: 6 }),
    prisma.item.findMany({ where: moduleId ? { moduleId } : {}, include: { store: true }, orderBy: { orderCount: 'desc' }, take: 6 }),
    prisma.order.findMany({ where: { ...mw, status: { not: 'awaiting_payment' } }, include: { user: true, store: true, module: true }, orderBy: { createdAt: 'desc' }, take: 8 }),
    prisma.module.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.order.aggregate({ where: { ...mw, status: 'delivered' }, _sum: { total: true, adminCommission: true, adminDeliveryCommission: true, serviceFee: true } }),
    prisma.deliveryMan.count({ where: { status: 'approved', isOnline: true } }),
  ]);
  const adminCouponCost = await prisma.order.aggregate({ where: { ...mw, status: 'delivered', couponFundedBy: 'admin' }, _sum: { couponDiscount: true } });
  const count = (s: string) => statusCounts.find((c) => c.status === s)?._count._all || 0;
  const delivered = rangeOrders.filter((o) => o.status === 'delivered' && o.deliveredAt && o.deliveredAt >= from);

  // Top customers in range
  const spend = new Map<number, { orders: number; spent: number }>();
  for (const o of delivered) {
    const cur = spend.get(o.userId) || { orders: 0, spent: 0 };
    cur.orders += 1;
    cur.spent += o.total;
    spend.set(o.userId, cur);
  }
  const topIds = [...spend.entries()].sort((a, b) => b[1].spent - a[1].spent).slice(0, 6);
  const topUsers = await prisma.user.findMany({ where: { id: { in: topIds.map(([id]) => id) } } });

  res.json({
    totals: {
      orders: statusCounts.filter((c) => c.status !== 'awaiting_payment').reduce((s, c) => s + c._count._all, 0),
      revenue: round2(deliveredAll._sum.total || 0),
      adminEarning: round2(
        (deliveredAll._sum.adminCommission || 0) + (deliveredAll._sum.adminDeliveryCommission || 0) + (deliveredAll._sum.serviceFee || 0) - (adminCouponCost._sum.couponDiscount || 0),
      ),
      commission: round2(deliveredAll._sum.adminCommission || 0),
      deliveryCommission: round2(deliveredAll._sum.adminDeliveryCommission || 0),
      customers,
      stores,
      drivers,
      onlineDrivers,
      items,
    },
    pending: { stores: pendingStores, drivers: pendingDrivers, withdrawals: pendingWithdrawals, refunds: pendingRefunds },
    statusCounts: {
      pending: count('pending'),
      confirmed: count('confirmed'),
      processing: count('processing'),
      handover: count('handover'),
      picked_up: count('picked_up'),
      delivered: count('delivered'),
      canceled: count('canceled') + count('failed'),
      refund: count('refund_requested') + count('refunded'),
      unassigned: await prisma.order.count({ where: { ...mw, deliveryManId: null, orderType: { not: 'takeaway' }, status: { in: ['pending', 'confirmed', 'processing', 'handover'] } } }),
    },
    period: {
      orders: rangeOrders.filter((o) => o.createdAt >= from && o.status !== 'awaiting_payment').length,
      sales: round2(delivered.reduce((s, o) => s + o.total, 0)),
      earning: round2(delivered.reduce((s, o) => s + adminEarningOf(o), 0)),
    },
    series: dailySeries(from, to, rangeOrders),
    byModule: modules.map((m) => {
      const rows = delivered.filter((o) => o.moduleId === m.id);
      return { id: m.id, name: m.name, color: m.color, type: m.type, orders: rows.length, sales: round2(rows.reduce((s, o) => s + o.total, 0)) };
    }),
    topStores: topStores.map((s) => serializeStore(s)),
    topItems: topItems.map((i) => serializeItem(i)),
    topCustomers: topIds.map(([id, v]) => {
      const u = topUsers.find((x) => x.id === id);
      return { id, name: u?.name, phone: u?.phone, avatar: u?.avatar, orders: v.orders, spent: round2(v.spent) };
    }),
    recentOrders: recent.map((o) => serializeOrder(o, 'admin')),
  });
});

router.get('/admin/reports', async (req, res) => {
  const { from, to } = dateRange(req);
  const moduleId = qNum(req.query.moduleId);
  const where: Prisma.OrderWhereInput = { createdAt: { gte: from, lte: to }, status: { not: 'awaiting_payment' }, ...(moduleId ? { moduleId } : {}) };
  const orders = await prisma.order.findMany({
    where,
    include: { store: { select: { id: true, name: true, logo: true } }, module: { select: { id: true, name: true, color: true } } },
  });
  const delivered = orders.filter((o) => o.status === 'delivered' || o.status === 'refund_requested');
  const sum = (rows: typeof orders, f: (o: (typeof orders)[number]) => number) => round2(rows.reduce((s, o) => s + f(o), 0));
  const storeMap = new Map<number, { id: number; name: string; logo: string | null; orders: number; sales: number; commission: number; storeEarning: number }>();
  for (const o of delivered) {
    if (!o.store) continue;
    const cur = storeMap.get(o.store.id) || { id: o.store.id, name: o.store.name, logo: o.store.logo, orders: 0, sales: 0, commission: 0, storeEarning: 0 };
    cur.orders += 1;
    cur.sales = round2(cur.sales + o.total);
    cur.commission = round2(cur.commission + o.adminCommission);
    cur.storeEarning = round2(cur.storeEarning + o.storeEarning);
    storeMap.set(o.store.id, cur);
  }
  const payment = ['cod', 'wallet', 'digital'].map((m) => {
    const rows = delivered.filter((o) => o.paymentMethod === m);
    return { method: m, orders: rows.length, amount: sum(rows, (o) => o.total) };
  });
  res.json({
    from,
    to,
    summary: {
      orders: orders.length,
      delivered: delivered.length,
      canceled: orders.filter((o) => o.status === 'canceled' || o.status === 'failed').length,
      refunded: orders.filter((o) => o.status === 'refunded').length,
      sales: sum(delivered, (o) => o.total),
      itemSales: sum(delivered, (o) => o.subtotal),
      discounts: sum(delivered, (o) => o.itemDiscount + o.couponDiscount),
      tax: sum(delivered, (o) => o.tax),
      deliveryFees: sum(delivered, (o) => o.deliveryFee),
      serviceFees: sum(delivered, (o) => o.serviceFee),
      tips: sum(delivered, (o) => o.tip),
      commission: sum(delivered, (o) => o.adminCommission),
      deliveryCommission: sum(delivered, (o) => o.adminDeliveryCommission),
      adminEarning: sum(delivered, (o) => adminEarningOf(o)),
      storeEarning: sum(delivered, (o) => o.storeEarning),
      driverEarning: sum(delivered, (o) => o.driverEarning),
      averageOrder: delivered.length ? round2(sum(delivered, (o) => o.total) / delivered.length) : 0,
    },
    series: dailySeries(from, to, orders),
    byStore: [...storeMap.values()].sort((a, b) => b.sales - a.sales),
    byPayment: payment,
    byModule: Object.values(
      delivered.reduce<Record<number, { id: number; name: string; color: string; orders: number; sales: number }>>((acc, o) => {
        const m = o.module;
        acc[m.id] = acc[m.id] || { id: m.id, name: m.name, color: m.color, orders: 0, sales: 0 };
        acc[m.id].orders += 1;
        acc[m.id].sales = round2(acc[m.id].sales + o.total);
        return acc;
      }, {}),
    ),
  });
});

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

router.get('/admin/reports/orders.csv', async (req, res) => {
  const { from, to } = dateRange(req);
  const moduleId = qNum(req.query.moduleId);
  const status = qStr(req.query.status);
  const orders = await prisma.order.findMany({
    where: { createdAt: { gte: from, lte: to }, status: status ? status : { not: 'awaiting_payment' }, ...(moduleId ? { moduleId } : {}) },
    include: { user: true, store: true, module: true, deliveryMan: { include: { user: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const header = ['Order', 'Date', 'Module', 'Store', 'Customer', 'Phone', 'Rider', 'Type', 'Status', 'Payment', 'Payment status', 'Subtotal', 'Discount', 'Coupon', 'Tax', 'Delivery fee', 'Tip', 'Total', 'Admin commission', 'Store earning', 'Rider earning'];
  const lines = orders.map((o) =>
    [
      o.code, o.createdAt.toISOString(), o.module.name, o.store?.name || 'Parcel', o.user.name, o.user.phone, o.deliveryMan?.user.name || '',
      o.orderType, o.status, o.paymentMethod, o.paymentStatus, o.subtotal, o.itemDiscount, o.couponDiscount, o.tax, o.deliveryFee, o.tip, o.total,
      o.adminCommission, o.storeEarning, o.driverEarning,
    ].map(csvCell).join(','),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="orders-${dateKey(from)}-to-${dateKey(to)}.csv"`);
  res.send([header.join(','), ...lines].join('\n'));
});

export default router;
