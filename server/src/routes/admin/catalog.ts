import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { polygonCenter, type LatLng } from '../../lib/geo.js';
import { activeCampaignMap } from '../../lib/pricing.js';
import { serializeItem } from '../../lib/serialize.js';
import { idParam, paged, pageParams, parseJSON, qNum, qStr, slugify, validate } from '../../lib/util.js';
import { checkCoupon, couponSchema, itemData, itemSchema } from '../vendor.js';

const router = Router();

// ----------------------------------------------------------------------------
// Modules

router.get('/admin/modules', async (_req, res) => {
  const modules = await prisma.module.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { stores: true, items: true, orders: true } } } });
  res.json(modules.map(({ _count, ...m }) => ({ ...m, counts: _count })));
});

router.put('/admin/modules/:id', async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).max(40).optional(),
      description: z.string().trim().max(300).optional().nullable(),
      icon: z.string().optional().nullable(),
      thumbnail: z.string().optional().nullable(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      status: z.boolean().optional(),
      sortOrder: z.number().int().optional(),
    }),
    req.body,
  );
  res.json(await prisma.module.update({ where: { id: idParam(req) }, data: body }));
});

// ----------------------------------------------------------------------------
// Zones

const zoneSchema = z.object({
  name: z.string().trim().min(2).max(60),
  polygon: z.array(z.tuple([z.number(), z.number()])).min(3, 'Draw at least 3 points'),
  status: z.boolean().optional(),
  minDeliveryCharge: z.coerce.number().min(0),
  perKmCharge: z.coerce.number().min(0),
  maxDeliveryCharge: z.coerce.number().min(0).optional().nullable(),
  surgePercent: z.coerce.number().min(0).max(300).optional(),
  surgeMessage: z.string().trim().max(120).optional().nullable(),
  cod: z.boolean().optional(),
  digitalPayment: z.boolean().optional(),
});

const zoneView = async (z: Awaited<ReturnType<typeof prisma.zone.findFirstOrThrow>>) => {
  const polygon = parseJSON<LatLng[]>(z.polygon, []);
  const [stores, drivers] = await Promise.all([prisma.store.count({ where: { zoneId: z.id } }), prisma.deliveryMan.count({ where: { zoneId: z.id } })]);
  return { ...z, polygon, center: polygonCenter(polygon), counts: { stores, drivers } };
};

router.get('/admin/zones', async (_req, res) => {
  const zones = await prisma.zone.findMany({ orderBy: { id: 'asc' } });
  res.json(await Promise.all(zones.map(zoneView)));
});

router.post('/admin/zones', async (req, res) => {
  const body = validate(zoneSchema, req.body);
  const zone = await prisma.zone.create({ data: { ...body, polygon: JSON.stringify(body.polygon) } });
  res.status(201).json(await zoneView(zone));
});

router.put('/admin/zones/:id', async (req, res) => {
  const { polygon, ...body } = validate(zoneSchema.partial(), req.body);
  const zone = await prisma.zone.update({
    where: { id: idParam(req) },
    data: { ...body, ...(polygon ? { polygon: JSON.stringify(polygon) } : {}) },
  });
  res.json(await zoneView(zone));
});

router.delete('/admin/zones/:id', async (req, res) => {
  const id = idParam(req);
  const [stores, drivers, orders] = await Promise.all([
    prisma.store.count({ where: { zoneId: id } }),
    prisma.deliveryMan.count({ where: { zoneId: id } }),
    prisma.order.count({ where: { zoneId: id } }),
  ]);
  if (stores || drivers || orders) throw badRequest('This zone has stores, riders or orders. Disable it instead of deleting.');
  await prisma.zone.delete({ where: { id } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Categories

const categorySchema = z.object({
  moduleId: z.number().int(),
  parentId: z.number().int().optional().nullable(),
  name: z.string().trim().min(2).max(60),
  image: z.string().optional().nullable(),
  status: z.boolean().optional(),
  priority: z.number().int().optional(),
});

router.get('/admin/categories', async (req, res) => {
  const moduleId = qNum(req.query.moduleId);
  const cats = await prisma.category.findMany({
    where: moduleId ? { moduleId } : {},
    include: { module: { select: { id: true, name: true } }, parent: { select: { id: true, name: true } }, _count: { select: { items: true, children: true } } },
    orderBy: [{ moduleId: 'asc' }, { parentId: 'asc' }, { priority: 'desc' }, { name: 'asc' }],
  });
  res.json(cats.map(({ _count, ...c }) => ({ ...c, itemCount: _count.items, childCount: _count.children })));
});

router.post('/admin/categories', async (req, res) => {
  const body = validate(categorySchema, req.body);
  res.status(201).json(await prisma.category.create({ data: { ...body, slug: slugify(body.name) } }));
});

router.put('/admin/categories/:id', async (req, res) => {
  const body = validate(categorySchema.partial(), req.body);
  if (body.parentId && body.parentId === idParam(req)) throw badRequest('A category cannot be its own parent');
  res.json(await prisma.category.update({ where: { id: idParam(req) }, data: { ...body, ...(body.name ? { slug: slugify(body.name) } : {}) } }));
});

router.delete('/admin/categories/:id', async (req, res) => {
  await prisma.category.delete({ where: { id: idParam(req) } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Items (moderation across all stores)

router.get('/admin/items', async (req, res) => {
  const { page, limit, skip } = pageParams(req, 20);
  const q = qStr(req.query.q);
  const status = qStr(req.query.status);
  const where: Prisma.ItemWhereInput = {
    ...(qNum(req.query.moduleId) ? { moduleId: qNum(req.query.moduleId) } : {}),
    ...(qNum(req.query.storeId) ? { storeId: qNum(req.query.storeId) } : {}),
    ...(qNum(req.query.categoryId) ? { categoryId: qNum(req.query.categoryId) } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { brand: { contains: q } }] } : {}),
    ...(status === 'active' ? { status: true } : status === 'inactive' ? { status: false } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.item.findMany({ where, include: { store: true, category: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.item.count({ where }),
  ]);
  const cmap = await activeCampaignMap(rows.map((r) => r.id));
  res.json(paged(rows.map((i) => serializeItem(i, cmap.get(i.id))), total, page, limit));
});

router.get('/admin/items/:id', async (req, res) => {
  const item = await prisma.item.findUnique({ where: { id: idParam(req) }, include: { store: true, category: true } });
  if (!item) throw notFound('Item not found');
  res.json(serializeItem(item));
});

router.put('/admin/items/:id', async (req, res) => {
  const existing = await prisma.item.findUnique({ where: { id: idParam(req) } });
  if (!existing) throw notFound('Item not found');
  const body = validate(itemSchema.partial(), req.body);
  const item = await prisma.item.update({ where: { id: existing.id }, data: itemData({ price: existing.price, ...body }) as Prisma.ItemUncheckedUpdateInput, include: { store: true, category: true } });
  res.json(serializeItem(item));
});

router.patch('/admin/items/:id', async (req, res) => {
  const body = validate(z.object({ status: z.boolean().optional(), isRecommended: z.boolean().optional() }), req.body);
  const item = await prisma.item.update({ where: { id: idParam(req) }, data: body, include: { store: true, category: true } });
  res.json(serializeItem(item));
});

router.delete('/admin/items/:id', async (req, res) => {
  await prisma.item.delete({ where: { id: idParam(req) } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Banners

const bannerSchema = z.object({
  title: z.string().trim().min(2).max(100),
  image: z.string().min(1),
  moduleId: z.number().int().optional().nullable(),
  zoneId: z.number().int().optional().nullable(),
  type: z.enum(['default', 'store', 'item', 'category', 'url']).default('default'),
  targetId: z.number().int().optional().nullable(),
  url: z.string().trim().max(300).optional().nullable(),
  featured: z.boolean().optional(),
  status: z.boolean().optional(),
});

router.get('/admin/banners', async (req, res) => {
  const moduleId = qNum(req.query.moduleId);
  res.json(
    await prisma.banner.findMany({
      where: moduleId ? { moduleId } : {},
      include: { module: { select: { id: true, name: true } }, zone: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  );
});
router.post('/admin/banners', async (req, res) => {
  res.status(201).json(await prisma.banner.create({ data: validate(bannerSchema, req.body) }));
});
router.put('/admin/banners/:id', async (req, res) => {
  res.json(await prisma.banner.update({ where: { id: idParam(req) }, data: validate(bannerSchema.partial(), req.body) }));
});
router.delete('/admin/banners/:id', async (req, res) => {
  await prisma.banner.delete({ where: { id: idParam(req) } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Coupons (platform-funded, or assigned to a store)

const adminCouponSchema = couponSchema.extend({
  moduleId: z.number().int().optional().nullable(),
  storeId: z.number().int().optional().nullable(),
});

router.get('/admin/coupons', async (_req, res) => {
  res.json(
    await prisma.coupon.findMany({
      include: { module: { select: { id: true, name: true } }, store: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  );
});
router.post('/admin/coupons', async (req, res) => {
  const body = validate(adminCouponSchema, req.body);
  checkCoupon(body);
  if (await prisma.coupon.findUnique({ where: { code: body.code } })) throw conflict('This coupon code is already taken');
  res.status(201).json(await prisma.coupon.create({ data: { ...body, createdBy: 'admin' } }));
});
router.put('/admin/coupons/:id', async (req, res) => {
  const body = validate(adminCouponSchema.partial(), req.body);
  const existing = await prisma.coupon.findUnique({ where: { id: idParam(req) } });
  if (!existing) throw notFound('Coupon not found');
  checkCoupon({ ...existing, ...body });
  if (body.code) {
    const other = await prisma.coupon.findUnique({ where: { code: body.code } });
    if (other && other.id !== existing.id) throw conflict('This coupon code is already taken');
  }
  res.json(await prisma.coupon.update({ where: { id: existing.id }, data: body }));
});
router.delete('/admin/coupons/:id', async (req, res) => {
  await prisma.coupon.delete({ where: { id: idParam(req) } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Campaigns / flash sales

const campaignSchema = z.object({
  moduleId: z.number().int(),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  image: z.string().optional().nullable(),
  discount: z.coerce.number().min(1).max(90),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  status: z.boolean().optional(),
  itemIds: z.array(z.number().int()).optional(),
});

router.get('/admin/campaigns', async (_req, res) => {
  const rows = await prisma.campaign.findMany({
    include: { module: { select: { id: true, name: true } }, items: { include: { item: { include: { store: true } } } } },
    orderBy: { startAt: 'desc' },
  });
  res.json(
    rows.map((c) => ({
      ...c,
      items: c.items.map((ci) => ({ id: ci.item.id, name: ci.item.name, image: ci.item.image, price: ci.item.price, storeName: ci.item.store.name, sold: ci.sold })),
    })),
  );
});

async function syncCampaignItems(campaignId: number, itemIds?: number[]) {
  if (!itemIds) return;
  await prisma.$transaction([
    prisma.campaignItem.deleteMany({ where: { campaignId, itemId: { notIn: itemIds } } }),
    ...itemIds.map((itemId) =>
      prisma.campaignItem.upsert({ where: { campaignId_itemId: { campaignId, itemId } }, create: { campaignId, itemId }, update: {} }),
    ),
  ]);
}

router.post('/admin/campaigns', async (req, res) => {
  const { itemIds, ...body } = validate(campaignSchema, req.body);
  if (body.endAt <= body.startAt) throw badRequest('End time must be after the start time');
  const c = await prisma.campaign.create({ data: body });
  await syncCampaignItems(c.id, itemIds);
  res.status(201).json(c);
});
router.put('/admin/campaigns/:id', async (req, res) => {
  const { itemIds, ...body } = validate(campaignSchema.partial(), req.body);
  const c = await prisma.campaign.update({ where: { id: idParam(req) }, data: body });
  await syncCampaignItems(c.id, itemIds);
  res.json(c);
});
router.delete('/admin/campaigns/:id', async (req, res) => {
  await prisma.campaign.delete({ where: { id: idParam(req) } });
  res.json({ ok: true });
});

// ----------------------------------------------------------------------------
// Parcel categories

const parcelSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional().nullable(),
  image: z.string().optional().nullable(),
  perKmCharge: z.coerce.number().min(0).optional().nullable(),
  minCharge: z.coerce.number().min(0).optional().nullable(),
  status: z.boolean().optional(),
});

router.get('/admin/parcel-categories', async (_req, res) => {
  const rows = await prisma.parcelCategory.findMany({ include: { _count: { select: { orders: true } } }, orderBy: { id: 'asc' } });
  res.json(rows.map(({ _count, ...p }) => ({ ...p, orderCount: _count.orders })));
});
router.post('/admin/parcel-categories', async (req, res) => {
  res.status(201).json(await prisma.parcelCategory.create({ data: validate(parcelSchema, req.body) }));
});
router.put('/admin/parcel-categories/:id', async (req, res) => {
  res.json(await prisma.parcelCategory.update({ where: { id: idParam(req) }, data: validate(parcelSchema.partial(), req.body) }));
});
router.delete('/admin/parcel-categories/:id', async (req, res) => {
  const id = idParam(req);
  if (await prisma.order.count({ where: { parcelCategoryId: id } })) throw badRequest('This category has orders. Disable it instead.');
  await prisma.parcelCategory.delete({ where: { id } });
  res.json({ ok: true });
});

export default router;
