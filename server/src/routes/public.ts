import { Router, type Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { notFound } from '../lib/errors.js';
import { detectZone, polygonCenter, type LatLng } from '../lib/geo.js';
import { activeCampaignMap } from '../lib/pricing.js';
import { activeGateway } from '../lib/payments.js';
import { getPublicSettings, getSettings } from '../lib/settings.js';
import { serializeItem, serializeStore } from '../lib/serialize.js';
import { paged, pageParams, parseJSON, qBool, qNum, qStr } from '../lib/util.js';

const router = Router();

const ctxFrom = (req: Request) => ({
  moduleId: qNum(req.query.moduleId),
  zoneId: qNum(req.query.zoneId),
  lat: qNum(req.query.lat),
  lng: qNum(req.query.lng),
});

const storeWhere = (ctx: { moduleId?: number; zoneId?: number }): Prisma.StoreWhereInput => ({
  status: 'approved',
  module: { status: true },
  ...(ctx.moduleId ? { moduleId: ctx.moduleId } : {}),
  ...(ctx.zoneId ? { zoneId: ctx.zoneId } : {}),
});

async function serializeItems(items: Parameters<typeof serializeItem>[0][]) {
  const map = await activeCampaignMap(items.map((i) => i.id));
  return items.map((i) => serializeItem(i, map.get(i.id)));
}

async function categoryIdsWithChildren(categoryId: number) {
  const children = await prisma.category.findMany({ where: { parentId: categoryId }, select: { id: true } });
  return [categoryId, ...children.map((c) => c.id)];
}

// ----------------------------------------------------------------------------

router.get('/config', async (_req, res) => {
  const [settings, modules, parcelCategories, zones] = await Promise.all([
    getPublicSettings(),
    prisma.module.findMany({ where: { status: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.parcelCategory.findMany({ where: { status: true }, orderBy: { id: 'asc' } }),
    prisma.zone.findMany({ where: { status: true } }),
  ]);
  res.json({
    settings,
    gateway: activeGateway(),
    modules,
    parcelCategories,
    zones: zones.map((z) => {
      const polygon = parseJSON<LatLng[]>(z.polygon, []);
      return { id: z.id, name: z.name, polygon, center: polygonCenter(polygon) };
    }),
    serverTime: new Date().toISOString(),
  });
});

router.get('/zones/detect', async (req, res) => {
  const lat = qNum(req.query.lat);
  const lng = qNum(req.query.lng);
  if (lat === undefined || lng === undefined) throw notFound('Location required');
  const zone = await detectZone(lat, lng);
  if (!zone) throw notFound('We are not delivering to this area yet');
  res.json({ zone: { id: zone.id, name: zone.name, cod: zone.cod, digitalPayment: zone.digitalPayment } });
});

router.get('/modules', async (req, res) => {
  const zoneId = qNum(req.query.zoneId);
  const modules = await prisma.module.findMany({ where: { status: true }, orderBy: { sortOrder: 'asc' } });
  const counts = await prisma.store.groupBy({
    by: ['moduleId'],
    where: { status: 'approved', ...(zoneId ? { zoneId } : {}) },
    _count: { _all: true },
  });
  res.json(modules.map((m) => ({ ...m, storeCount: counts.find((c) => c.moduleId === m.id)?._count._all || 0 })));
});

router.get('/banners', async (req, res) => {
  const { moduleId, zoneId } = ctxFrom(req);
  const banners = await prisma.banner.findMany({
    where: {
      status: true,
      ...(qBool(req.query.featured) ? { featured: true } : moduleId ? { moduleId } : {}),
      ...(zoneId ? { OR: [{ zoneId: null }, { zoneId }] } : {}),
    },
    orderBy: { id: 'desc' },
  });
  res.json(banners);
});

router.get('/categories', async (req, res) => {
  const moduleId = qNum(req.query.moduleId);
  const cats = await prisma.category.findMany({
    where: { status: true, parentId: null, ...(moduleId ? { moduleId } : {}) },
    include: { children: { where: { status: true }, orderBy: { priority: 'desc' } }, _count: { select: { items: true } } },
    orderBy: [{ priority: 'desc' }, { id: 'asc' }],
  });
  res.json(cats.map(({ _count, ...c }) => ({ ...c, itemCount: _count.items })));
});

router.get('/categories/:id', async (req, res) => {
  const cat = await prisma.category.findUnique({
    where: { id: Number(req.params.id) },
    include: { children: { where: { status: true } }, parent: true, module: true },
  });
  if (!cat) throw notFound('Category not found');
  res.json(cat);
});

// ----------------------------------------------------------------------------
// Stores

router.get('/stores', async (req, res) => {
  const ctx = ctxFrom(req);
  const { page, limit } = pageParams(req, 24);
  const q = qStr(req.query.q);
  const categoryId = qNum(req.query.categoryId);
  const filters = (qStr(req.query.filter) || '').split(',').filter(Boolean);
  const sort = qStr(req.query.sort) || 'popular';
  const where: Prisma.StoreWhereInput = {
    ...storeWhere(ctx),
    ...(q ? { OR: [{ name: { contains: q } }, { cuisine: { contains: q } }, { tagline: { contains: q } }] } : {}),
    ...(filters.includes('free_delivery') ? { freeDelivery: true } : {}),
    ...(filters.includes('featured') ? { featured: true } : {}),
    ...(filters.includes('veg') ? { veg: true } : {}),
    ...(filters.includes('nonveg') ? { nonVeg: true } : {}),
    ...(filters.includes('top_rated') ? { rating: { gte: 4 } } : {}),
  };
  const itemConds: Prisma.ItemWhereInput[] = [];
  if (categoryId) itemConds.push({ categoryId: { in: await categoryIdsWithChildren(categoryId) }, status: true });
  if (filters.includes('discount')) itemConds.push({ discount: { gt: 0 }, status: true });
  if (itemConds.length) where.AND = itemConds.map((c) => ({ items: { some: c } }));

  const stores = await prisma.store.findMany({ where, include: { module: true } });
  let list = stores.map((s) => serializeStore(s, ctx));
  if (filters.includes('open')) list = list.filter((s) => s.open);
  const sorters: Record<string, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
    popular: (a, b) => Number(b.featured) - Number(a.featured) || b.orderCount - a.orderCount,
    rating: (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
    newest: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
    distance: (a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
    fastest: (a, b) => a.minDeliveryTime - b.minDeliveryTime,
  };
  list.sort((a, b) => Number(b.open) - Number(a.open) || (sorters[sort] || sorters.popular)(a, b));
  const total = list.length;
  res.json(paged(list.slice((page - 1) * limit, page * limit), total, page, limit));
});

router.get('/stores/:slug', async (req, res) => {
  const ctx = ctxFrom(req);
  const key = req.params.slug;
  const store = await prisma.store.findFirst({
    where: { status: 'approved', OR: [{ slug: key }, ...(/^\d+$/.test(key) ? [{ id: Number(key) }] : [])] },
    include: { module: true, zone: true },
  });
  if (!store) throw notFound('Store not found');
  const [categoryRows, coupons] = await Promise.all([
    prisma.item.groupBy({ by: ['categoryId'], where: { storeId: store.id, status: true }, _count: { _all: true } }),
    prisma.coupon.findMany({
      where: { status: true, expireAt: { gte: new Date() }, startAt: { lte: new Date() }, OR: [{ storeId: store.id }, { storeId: null, moduleId: store.moduleId }, { storeId: null, moduleId: null }] },
      orderBy: { discount: 'desc' },
      take: 6,
    }),
  ]);
  const catIds = categoryRows.map((c) => c.categoryId).filter((x): x is number => !!x);
  const categories = await prisma.category.findMany({ where: { id: { in: catIds } }, orderBy: [{ priority: 'desc' }, { id: 'asc' }] });
  res.json({
    ...serializeStore(store, ctx),
    categories: categories.map((c) => ({ id: c.id, name: c.name, image: c.image, itemCount: categoryRows.find((r) => r.categoryId === c.id)?._count._all || 0 })),
    coupons,
  });
});

router.get('/stores/:id/reviews', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 10);
  const storeId = Number(req.params.id);
  const where = { storeId, itemId: null, deliveryManId: null };
  const [rows, total, breakdown] = await Promise.all([
    prisma.review.findMany({ where, include: { user: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.review.count({ where }),
    prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
  ]);
  res.json({
    ...paged(rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, reply: r.reply, createdAt: r.createdAt, user: { name: r.user.name, avatar: r.user.avatar } })), total, page, limit),
    breakdown: [5, 4, 3, 2, 1].map((star) => ({ star, count: breakdown.find((b) => b.rating === star)?._count._all || 0 })),
  });
});

// ----------------------------------------------------------------------------
// Items

export async function queryItems(req: Request, overrides: Partial<Record<string, unknown>> = {}) {
  const ctx = ctxFrom(req);
  const query = { ...req.query, ...overrides } as Record<string, unknown>;
  const { page, limit } = pageParams({ query } as unknown as Request, 24);
  const q = qStr(query.q);
  const storeId = qNum(query.storeId);
  const categoryId = qNum(query.categoryId);
  const sort = qStr(query.sort) || 'popular';
  const minPrice = qNum(query.minPrice);
  const maxPrice = qNum(query.maxPrice);
  const where: Prisma.ItemWhereInput = {
    status: true,
    store: storeWhere(ctx),
    ...(ctx.moduleId ? { moduleId: ctx.moduleId } : {}),
    ...(storeId ? { storeId } : {}),
    ...(categoryId ? { categoryId: { in: await categoryIdsWithChildren(categoryId) } } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { brand: { contains: q } }, { description: { contains: q } }] } : {}),
    ...(qBool(query.discounted) ? { discount: { gt: 0 } } : {}),
    ...(qBool(query.veg) ? { veg: true } : {}),
    ...(qBool(query.nonveg) ? { veg: false } : {}),
    ...(qBool(query.recommended) ? { isRecommended: true } : {}),
    ...(qNum(query.minRating) ? { rating: { gte: qNum(query.minRating) } } : {}),
    ...(minPrice !== undefined || maxPrice !== undefined ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
  };
  const orderBy: Record<string, Prisma.ItemOrderByWithRelationInput[]> = {
    popular: [{ orderCount: 'desc' }, { rating: 'desc' }],
    rating: [{ rating: 'desc' }, { ratingCount: 'desc' }],
    newest: [{ createdAt: 'desc' }],
    price_asc: [{ price: 'asc' }],
    price_desc: [{ price: 'desc' }],
    discount: [{ discount: 'desc' }],
    name: [{ name: 'asc' }],
  };
  const [rows, total] = await Promise.all([
    prisma.item.findMany({
      where,
      include: { store: true, category: true },
      orderBy: orderBy[sort] || orderBy.popular,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.item.count({ where }),
  ]);
  return paged(await serializeItems(rows), total, page, limit);
}

router.get('/items', async (req, res) => {
  res.json(await queryItems(req));
});

router.get('/items/:id', async (req, res) => {
  const item = await prisma.item.findUnique({
    where: { id: Number(req.params.id) },
    include: { store: { include: { module: true } }, category: true },
  });
  if (!item || !item.status || item.store.status !== 'approved') throw notFound('Item not found');
  const related = await prisma.item.findMany({
    where: { status: true, id: { not: item.id }, storeId: item.storeId, ...(item.categoryId ? { categoryId: item.categoryId } : {}) },
    include: { store: true },
    orderBy: { orderCount: 'desc' },
    take: 10,
  });
  const [serialized] = await serializeItems([item]);
  res.json({ ...serialized, related: await serializeItems(related) });
});

router.get('/items/:id/reviews', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 10);
  const where = { itemId: Number(req.params.id) };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include: { user: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.review.count({ where }),
  ]);
  res.json(paged(rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, reply: r.reply, createdAt: r.createdAt, user: { name: r.user.name, avatar: r.user.avatar } })), total, page, limit));
});

// ----------------------------------------------------------------------------
// Campaigns / flash sales

async function activeCampaigns(ctx: { moduleId?: number; zoneId?: number }, take = 12) {
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { status: true, endAt: { gte: now }, startAt: { lte: now }, ...(ctx.moduleId ? { moduleId: ctx.moduleId } : {}) },
    include: {
      items: {
        where: { item: { status: true, store: storeWhere(ctx) } },
        include: { item: { include: { store: true } } },
        take,
      },
    },
    orderBy: { endAt: 'asc' },
  });
  return campaigns.map((c) => ({
    id: c.id,
    moduleId: c.moduleId,
    title: c.title,
    description: c.description,
    image: c.image,
    discount: c.discount,
    startAt: c.startAt,
    endAt: c.endAt,
    items: c.items.map((ci) => ({
      ...serializeItem(ci.item, { id: c.id, title: c.title, discount: c.discount, endAt: c.endAt }),
      campaignStock: ci.stock,
      campaignSold: ci.sold,
    })),
  }));
}

router.get('/campaigns', async (req, res) => {
  res.json(await activeCampaigns(ctxFrom(req)));
});

router.get('/campaigns/:id', async (req, res) => {
  const ctx = ctxFrom(req);
  const list = await activeCampaigns(ctx, 200);
  const c = list.find((x) => x.id === Number(req.params.id));
  if (!c) throw notFound('This campaign has ended');
  res.json(c);
});

// ----------------------------------------------------------------------------
// Home feeds

router.get('/home', async (req, res) => {
  const ctx = ctxFrom(req);
  if (!ctx.moduleId) throw notFound('Module required');
  const module = await prisma.module.findUnique({ where: { id: ctx.moduleId } });
  if (!module) throw notFound('Module not found');
  const sw = storeWhere(ctx);
  const itemBase: Prisma.ItemWhereInput = { status: true, moduleId: ctx.moduleId, store: sw };
  const take = 12;
  const [banners, categories, campaigns, stores, popularItems, discountedItems, recommendedItems, newItems, topRatedItems, coupons] = await Promise.all([
    prisma.banner.findMany({ where: { status: true, moduleId: ctx.moduleId, ...(ctx.zoneId ? { OR: [{ zoneId: null }, { zoneId: ctx.zoneId }] } : {}) }, orderBy: { id: 'desc' } }),
    prisma.category.findMany({ where: { status: true, parentId: null, moduleId: ctx.moduleId }, orderBy: [{ priority: 'desc' }, { id: 'asc' }] }),
    activeCampaigns(ctx),
    prisma.store.findMany({ where: sw, include: { module: true } }),
    prisma.item.findMany({ where: itemBase, include: { store: true }, orderBy: [{ orderCount: 'desc' }], take }),
    prisma.item.findMany({ where: { ...itemBase, discount: { gt: 0 } }, include: { store: true }, orderBy: [{ discount: 'desc' }], take }),
    prisma.item.findMany({ where: { ...itemBase, isRecommended: true }, include: { store: true }, orderBy: [{ rating: 'desc' }], take }),
    prisma.item.findMany({ where: itemBase, include: { store: true }, orderBy: [{ createdAt: 'desc' }], take }),
    prisma.item.findMany({ where: { ...itemBase, ratingCount: { gt: 0 } }, include: { store: true }, orderBy: [{ rating: 'desc' }, { ratingCount: 'desc' }], take }),
    prisma.coupon.findMany({ where: { status: true, storeId: null, expireAt: { gte: new Date() }, startAt: { lte: new Date() }, OR: [{ moduleId: null }, { moduleId: ctx.moduleId }] }, take: 6 }),
  ]);
  const s = stores.map((x) => serializeStore(x, ctx));
  const openFirst = (a: (typeof s)[number], b: (typeof s)[number]) => Number(b.open) - Number(a.open);
  const allItems = [...popularItems, ...discountedItems, ...recommendedItems, ...newItems, ...topRatedItems];
  const cmap = await activeCampaignMap(allItems.map((i) => i.id));
  const ser = (rows: typeof popularItems) => rows.map((i) => serializeItem(i, cmap.get(i.id)));
  res.json({
    module,
    banners,
    categories,
    campaigns,
    coupons,
    featuredStores: s.filter((x) => x.featured).sort(openFirst),
    popularStores: [...s].sort((a, b) => openFirst(a, b) || b.orderCount - a.orderCount).slice(0, 12),
    topRatedStores: [...s].sort((a, b) => b.rating - a.rating).slice(0, 12),
    newStores: [...s].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 12),
    nearbyStores: ctx.lat !== undefined ? [...s].sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0)).slice(0, 12) : [],
    storeCount: s.length,
    popularItems: ser(popularItems),
    discountedItems: ser(discountedItems),
    recommendedItems: ser(recommendedItems),
    newItems: ser(newItems),
    topRatedItems: ser(topRatedItems),
  });
});

router.get('/landing', async (req, res) => {
  const ctx = ctxFrom(req);
  const [modules, banners, stores, counts, settings] = await Promise.all([
    prisma.module.findMany({ where: { status: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.banner.findMany({ where: { status: true, featured: true }, orderBy: { id: 'desc' } }),
    prisma.store.findMany({ where: { ...storeWhere({ zoneId: ctx.zoneId }), featured: true }, include: { module: true }, take: 12 }),
    prisma.store.groupBy({ by: ['moduleId'], where: storeWhere({ zoneId: ctx.zoneId }), _count: { _all: true } }),
    getSettings(),
  ]);
  const [customers, storesTotal, ordersDone] = await Promise.all([
    prisma.user.count({ where: { role: 'customer' } }),
    prisma.store.count({ where: { status: 'approved' } }),
    prisma.order.count({ where: { status: 'delivered' } }),
  ]);
  res.json({
    modules: modules.map((m) => ({ ...m, storeCount: counts.find((c) => c.moduleId === m.id)?._count._all || 0 })),
    banners,
    featuredStores: stores.map((s) => serializeStore(s, ctx)),
    stats: { customers, stores: storesTotal, orders: ordersDone },
    businessName: settings.businessName,
  });
});

router.get('/search', async (req, res) => {
  const ctx = ctxFrom(req);
  const q = qStr(req.query.q);
  if (!q) return res.json({ items: [], stores: [] });
  const [items, stores] = await Promise.all([
    queryItems(req, { q, limit: req.query.limit || 20 }),
    prisma.store.findMany({
      where: { ...storeWhere(ctx), OR: [{ name: { contains: q } }, { cuisine: { contains: q } }, { tagline: { contains: q } }] },
      include: { module: true },
      take: 12,
    }),
  ]);
  res.json({ items: items.data, itemTotal: items.total, stores: stores.map((s) => serializeStore(s, ctx)) });
});

router.get('/coupons', async (req, res) => {
  const moduleId = qNum(req.query.moduleId);
  const storeId = qNum(req.query.storeId);
  const now = new Date();
  const coupons = await prisma.coupon.findMany({
    where: {
      status: true,
      startAt: { lte: now },
      expireAt: { gte: now },
      ...(storeId ? { OR: [{ storeId }, { storeId: null }] } : { storeId: null }),
      ...(moduleId ? { AND: [{ OR: [{ moduleId: null }, { moduleId }] }] } : {}),
    },
    include: { store: { select: { id: true, name: true, slug: true, logo: true } }, module: { select: { id: true, name: true } } },
    orderBy: { expireAt: 'asc' },
  });
  res.json(coupons);
});

router.get('/pages/:slug', async (req, res) => {
  const s = await getSettings();
  const map: Record<string, [string, string]> = {
    about: ['About us', s.pageAbout],
    terms: ['Terms & conditions', s.pageTerms],
    privacy: ['Privacy policy', s.pagePrivacy],
    refund: ['Refund policy', s.pageRefund],
  };
  const page = map[req.params.slug];
  if (!page) throw notFound('Page not found');
  res.json({ slug: req.params.slug, title: page[0], content: page[1] });
});

router.get('/parcel-categories', async (_req, res) => {
  res.json(await prisma.parcelCategory.findMany({ where: { status: true }, orderBy: { id: 'asc' } }));
});

export default router;
