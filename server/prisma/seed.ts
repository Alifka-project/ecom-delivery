/* eslint-disable no-console */
// Seeds a complete demo marketplace into an empty database: `npm run db:setup` the first time,
// `npm run db:reset` to wipe everything and start over. Never adds to a database that already has data.
import 'dotenv/config';
import { PrismaClient, type Item, type Store } from '@prisma/client';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, MODULES, PARCEL_CATEGORIES, STORES, ZONES, type SeedItem, type ZoneKey } from './seed/catalog.js';
import { bannerSvg, coverSvg, iconTileSvg, logoSvg, moduleSvg, pharmaSvg } from './seed/svg.js';

const prisma = new PrismaClient();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(HERE, 'seed-assets');
const SEED_DIR = path.resolve(HERE, '..', process.env.UPLOAD_DIR || 'uploads', 'seed'); // same folder the server serves
const products: Record<string, { title: string; price: number; brand?: string; description: string; stock: number }> = JSON.parse(
  fs.readFileSync(path.join(ASSETS, 'products.json'), 'utf8'),
);

// ---------------------------------------------------------------------------- helpers
let seed = 20261107;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
const int = (a: number, b: number) => Math.floor(a + rand() * (b - a + 1));
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const minutes = (n: number) => n * 60000;
const now = Date.now();

function write(rel: string, content: string) {
  const file = path.join(SEED_DIR, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return `/uploads/seed/${rel}`;
}
const productImg = (slug: string) => `/uploads/seed/products/${slug}.webp`;
const recipeImg = (id: number) => `/uploads/seed/recipes/${id}.webp`;

function pointInPolygon(lat: number, lng: number, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}
function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const roadKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => r2(haversine(a.lat, a.lng, b.lat, b.lng) * 1.3);

const FIRST = ['Liam', 'Olivia', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'Lucas', 'Mia', 'Logan', 'Amelia', 'James', 'Harper', 'Elijah', 'Evelyn', 'Benjamin', 'Abigail', 'Henry', 'Ella', 'Jack', 'Grace', 'Leo', 'Chloe', 'Ryan', 'Zoe', 'Nathan', 'Lily'];
const LAST = ['Smith', 'Garcia', 'Brown', 'Davis', 'Martinez', 'Lopez', 'Wilson', 'Anderson', 'Taylor', 'Moore', 'Jackson', 'Lee', 'Harris', 'Clark', 'Lewis', 'Walker', 'Young', 'King', 'Wright', 'Scott', 'Nguyen', 'Patel', 'Kim', 'Cohen'];
const STREETS = ['Broadway', 'Park Ave', 'Lexington Ave', 'Amsterdam Ave', 'Columbus Ave', '3rd Ave', 'W 57th St', 'E 34th St', 'Bleecker St', 'Houston St', 'Canal St', '2nd Ave'];
const BK_STREETS = ['Atlantic Ave', 'Flatbush Ave', 'Court St', 'Smith St', 'Bedford Ave', 'Fulton St', '5th Ave', 'Myrtle Ave'];
const REVIEW_GOOD = ['Absolutely delicious, arrived hot!', 'Fresh and well packed. Will order again.', 'Great quality and super fast delivery.', 'Exactly as described, thank you!', 'My go-to store now 👌', 'Rider was very polite. Five stars.', 'Portions were generous and tasty.', 'Fast, friendly and everything was perfect.', 'Best in the neighbourhood.'];
const REVIEW_OK = ['Good, but delivery took a little longer than expected.', 'Nice overall. Packaging could be better.', 'Decent quality for the price.'];
const REVIEW_BAD = ['One item was missing.', 'Arrived a bit cold this time.'];

async function main() {
  if (await prisma.user.count()) {
    console.log('ℹ️  The database already has data, so nothing was seeded.');
    console.log('   To wipe it and start over with fresh demo data, run: npm run db:reset');
    return;
  }
  console.log('🌱 Seeding demo marketplace…');
  fs.rmSync(SEED_DIR, { recursive: true, force: true });
  fs.mkdirSync(SEED_DIR, { recursive: true });
  fs.cpSync(path.join(ASSETS, 'products'), path.join(SEED_DIR, 'products'), { recursive: true });
  fs.cpSync(path.join(ASSETS, 'recipes'), path.join(SEED_DIR, 'recipes'), { recursive: true });

  const password = await bcrypt.hash('password123', 10);
  const adminPassword = await bcrypt.hash('admin123', 10);
  let refCounter = 1000;
  const refCode = (name: string) => `${slugify(name).replace(/-/g, '').slice(0, 5).toUpperCase()}${refCounter++}`;

  // ---------------------------------------------------------------- zones
  const zones: Record<ZoneKey, { id: number; polygon: [number, number][] }> = {} as never;
  for (const [key, z] of Object.entries(ZONES) as [ZoneKey, (typeof ZONES)[ZoneKey]][]) {
    const row = await prisma.zone.create({
      data: { name: z.name, polygon: JSON.stringify(z.polygon), minDeliveryCharge: z.minDeliveryCharge, perKmCharge: z.perKmCharge, maxDeliveryCharge: z.maxDeliveryCharge ?? null },
    });
    zones[key] = { id: row.id, polygon: z.polygon };
  }
  const zoneRows = await prisma.zone.findMany();

  // ---------------------------------------------------------------- modules & categories
  const modules: Record<string, { id: number; type: string }> = {};
  for (const [i, m] of MODULES.entries()) {
    const row = await prisma.module.create({
      data: { name: m.name, slug: m.key, type: m.type, description: m.description, color: m.color, sortOrder: i, icon: m.emoji, thumbnail: write(`modules/${m.key}.svg`, moduleSvg(m.emoji, m.color)) },
    });
    modules[m.key] = { id: row.id, type: m.type };
  }
  const categoryIds: Record<string, Record<string, number>> = {};
  for (const [mk, cats] of Object.entries(CATEGORIES)) {
    categoryIds[mk] = {};
    for (const [i, c] of cats.entries()) {
      const image = c.image.product
        ? productImg(c.image.product)
        : c.image.recipe
          ? recipeImg(c.image.recipe)
          : write(`categories/${slugify(c.name)}.svg`, iconTileSvg(c.image.emoji!, c.image.color!));
      const row = await prisma.category.create({ data: { moduleId: modules[mk].id, name: c.name, slug: slugify(c.name), image, priority: cats.length - i } });
      categoryIds[mk][c.name] = row.id;
    }
  }
  for (const p of PARCEL_CATEGORIES) {
    await prisma.parcelCategory.create({
      data: { name: p.name, description: p.description, image: write(`parcel/${slugify(p.name)}.svg`, iconTileSvg(p.emoji, p.color)), perKmCharge: p.perKmCharge ?? null, minCharge: p.minCharge ?? null },
    });
  }
  const parcelCats = await prisma.parcelCategory.findMany();

  // ---------------------------------------------------------------- people
  const admin = await prisma.user.create({
    data: { name: 'Martly Admin', email: 'admin@martly.app', phone: '+15550000000', password: adminPassword, role: 'admin', referralCode: 'ADMIN0001' },
  });

  const namedCustomers = [
    { name: 'Sarah Johnson', email: 'customer@martly.app', phone: '+15550200001', zone: 'manhattan' as ZoneKey, addresses: [{ label: 'Home', address: '245 W 52nd St, Apt 12B, New York, NY 10019', lat: 40.7634, lng: -73.985 }, { label: 'Office', address: '1 Liberty Plaza, 21st Floor, New York, NY 10006', lat: 40.7094, lng: -74.011 }] },
    { name: 'Michael Chen', email: 'michael@example.com', phone: '+15550200002', zone: 'manhattan' as ZoneKey, addresses: [{ label: 'Home', address: '155 E 76th St, New York, NY 10021', lat: 40.7726, lng: -73.959 }] },
    { name: 'Aisha Rahman', email: 'aisha@example.com', phone: '+15550200003', zone: 'manhattan' as ZoneKey, addresses: [{ label: 'Home', address: '88 Lexington Ave, Gramercy, New York, NY 10016', lat: 40.7425, lng: -73.9822 }] },
    { name: 'David Miller', email: 'david@example.com', phone: '+15550200004', zone: 'brooklyn' as ZoneKey, addresses: [{ label: 'Home', address: '402 Bedford Ave, Brooklyn, NY 11249', lat: 40.7094, lng: -73.9625 }] },
    { name: 'Emma Wilson', email: 'emma@example.com', phone: '+15550200005', zone: 'brooklyn' as ZoneKey, addresses: [{ label: 'Home', address: '350 Prospect Park W, Brooklyn, NY 11215', lat: 40.662, lng: -73.979 }] },
  ];
  type Cust = { id: number; name: string; zone: ZoneKey; address: { id: number; label: string; contactName: string; contactPhone: string; address: string; details: string | null; lat: number; lng: number } };
  const customers: Cust[] = [];
  for (const c of namedCustomers) {
    const u = await prisma.user.create({ data: { name: c.name, email: c.email, phone: c.phone, password, referralCode: refCode(c.name), createdAt: new Date(now - minutes(60 * 24 * 90)) } });
    for (const [i, a] of c.addresses.entries()) {
      const addr = await prisma.address.create({ data: { userId: u.id, label: a.label, contactName: c.name, contactPhone: c.phone, address: a.address, lat: a.lat, lng: a.lng, zoneId: zones[c.zone].id, isDefault: i === 0 } });
      if (i === 0) customers.push({ id: u.id, name: c.name, zone: c.zone, address: { ...addr } });
    }
  }
  const sarah = customers[0];
  // Michael & David were referred by Sarah
  await prisma.user.updateMany({ where: { id: { in: [customers[1].id, customers[3].id] } }, data: { referredById: sarah.id } });

  const randomPoint = (zone: ZoneKey) => {
    const poly = zones[zone].polygon;
    const lats = poly.map((p) => p[0]);
    const lngs = poly.map((p) => p[1]);
    for (;;) {
      const lat = Math.min(...lats) + rand() * (Math.max(...lats) - Math.min(...lats));
      const lng = Math.min(...lngs) + rand() * (Math.max(...lngs) - Math.min(...lngs));
      if (pointInPolygon(lat, lng, poly) && (zone !== 'manhattan' || lat < 40.82)) return { lat: r2(lat * 1e4) / 1e4, lng: r2(lng * 1e4) / 1e4 };
    }
  };
  for (let i = 0; i < 22; i++) {
    const zone: ZoneKey = i < 15 ? 'manhattan' : 'brooklyn';
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    const phone = `+1555050${String(i).padStart(4, "0")}`;
    const u = await prisma.user.create({
      data: { name, email: `${slugify(name).replace('-', '.')}${i}@example.com`, phone, password, referralCode: refCode(name), createdAt: new Date(now - minutes(60 * 24 * int(10, 80))) },
    });
    const p = randomPoint(zone);
    const addr = await prisma.address.create({
      data: { userId: u.id, label: 'Home', contactName: name, contactPhone: phone, address: `${int(10, 980)} ${pick(zone === 'manhattan' ? STREETS : BK_STREETS)}, ${zone === 'manhattan' ? 'New York, NY' : 'Brooklyn, NY'}`, lat: p.lat, lng: p.lng, zoneId: zones[zone].id, isDefault: true },
    });
    customers.push({ id: u.id, name, zone, address: addr });
  }

  // ---------------------------------------------------------------- stores & items
  type StoreCtx = { row: Store; items: Item[]; zone: ZoneKey; seedKey: string };
  const stores: Record<string, StoreCtx> = {};
  for (const s of STORES) {
    const owner = await prisma.user.create({ data: { name: s.owner.name, email: s.owner.email, phone: s.owner.phone, password, referralCode: refCode(s.owner.name), createdAt: new Date(now - minutes(60 * 24 * 120)) } });
    const logo = write(`stores/${s.key}-logo.svg`, logoSvg(s.emoji, s.color));
    const cover = s.coverRecipe ? recipeImg(s.coverRecipe) : write(`stores/${s.key}-cover.svg`, coverSvg(s.coverEmojis || [s.emoji], s.color));
    const row = await prisma.store.create({
      data: {
        ownerId: owner.id,
        moduleId: modules[s.module].id,
        zoneId: zones[s.zone].id,
        name: s.name,
        slug: slugify(s.name),
        tagline: s.tagline,
        description: s.description,
        logo,
        cover,
        phone: s.owner.phone,
        email: s.owner.email,
        address: s.address,
        lat: s.lat,
        lng: s.lng,
        minDeliveryTime: s.minDeliveryTime,
        maxDeliveryTime: s.maxDeliveryTime,
        minimumOrder: s.minimumOrder,
        commissionRate: s.commissionRate ?? null,
        status: s.status || 'approved',
        featured: !!s.featured,
        freeDelivery: !!s.freeDelivery,
        takeaway: s.takeaway ?? s.module !== 'shop',
        opensAt: s.opensAt || '00:00',
        closesAt: s.closesAt || '23:59',
        cuisine: s.cuisine || null,
        veg: true,
        nonVeg: s.module === 'food' ? s.items.some((i) => !i.veg) : true,
        bankInfo: JSON.stringify({ bankName: 'Chase Bank', accountName: s.owner.name, accountNumber: `****${int(1000, 9999)}` }),
        createdAt: new Date(now - minutes(60 * 24 * int(60, 200))),
      },
    });
    const items: Item[] = [];
    for (const [idx, it] of s.items.entries()) {
      const meta = it.product ? products[it.product] : undefined;
      let image: string;
      if (it.product) image = productImg(it.product);
      else if (it.recipe) image = recipeImg(it.recipe);
      else image = write(`pharma/${slugify(it.name!)}.svg`, pharmaSvg({ name: it.name!, strength: it.pharma!.strength, color: it.pharma!.color, shape: it.pharma!.shape, emoji: it.pharma!.emoji }));
      const basePrice = it.price ?? meta?.price ?? 9.99;
      const price = r2(basePrice * (s.priceFactor || 1));
      const autoDiscount = it.discount === undefined && it.product && s.module === 'shop' && rand() < 0.28 ? pick([5, 10, 15, 20, 25]) : undefined;
      const stockDefault = s.module === 'food' ? null : Math.max(3, Math.min(150, meta?.stock ?? int(20, 120)));
      const item = await prisma.item.create({
        data: {
          storeId: row.id,
          moduleId: modules[s.module].id,
          categoryId: categoryIds[s.module === 'shop' ? 'shop' : s.module][it.category] ?? null,
          name: it.name || meta?.title || 'Item',
          description: it.description || meta?.description || `${it.name} from ${s.name}.`,
          image,
          images: JSON.stringify([image]),
          price,
          discount: it.discount ?? autoDiscount ?? 0,
          discountType: it.discountType || 'percent',
          unit: it.unit || null,
          stock: it.stock !== undefined ? it.stock : stockDefault,
          veg: !!it.veg,
          brand: it.brand || meta?.brand || null,
          requiresPrescription: !!it.rx,
          variations: JSON.stringify(it.variations || []),
          addons: JSON.stringify(it.addons || []),
          isRecommended: !!it.recommended,
          createdAt: new Date(now - minutes(60 * 24 * int(1, 60)) - idx * 1000),
        },
      });
      items.push(item);
    }
    stores[s.key] = { row, items, zone: s.zone, seedKey: s.key };
  }

  // ---------------------------------------------------------------- riders
  const riderDefs = [
    { name: 'James Carter', email: 'rider@martly.app', phone: '+15550300001', zone: 'manhattan' as ZoneKey, vehicle: 'bike', plate: 'NY-4821', lat: 40.7505, lng: -73.9934, online: true },
    { name: 'Luis Garcia', email: 'luis.rider@martly.app', phone: '+15550300002', zone: 'manhattan' as ZoneKey, vehicle: 'scooter', plate: 'NY-7713', lat: 40.7614, lng: -73.9776, online: true },
    { name: 'Aaron Lee', email: 'aaron.rider@martly.app', phone: '+15550300003', zone: 'manhattan' as ZoneKey, vehicle: 'bicycle', plate: null, lat: 40.7282, lng: -73.9942, online: false },
    { name: 'Priya Patel', email: 'priya.rider@martly.app', phone: '+15550300004', zone: 'brooklyn' as ZoneKey, vehicle: 'car', plate: 'NY-2290', lat: 40.689, lng: -73.98, online: true },
    { name: "Kevin O'Brien", email: 'kevin.rider@martly.app', phone: '+15550300005', zone: 'brooklyn' as ZoneKey, vehicle: 'bike', plate: 'NY-1187', lat: 40.6782, lng: -73.9442, online: false },
  ];
  const riders: Array<{ id: number; userId: number; zone: ZoneKey; name: string }> = [];
  for (const r of riderDefs) {
    const u = await prisma.user.create({ data: { name: r.name, email: r.email, phone: r.phone, password, referralCode: refCode(r.name), createdAt: new Date(now - minutes(60 * 24 * 100)) } });
    const dm = await prisma.deliveryMan.create({
      data: {
        userId: u.id, zoneId: zones[r.zone].id, vehicleType: r.vehicle, vehicleNumber: r.plate, identityType: 'driving_license', identityNumber: `DL${int(1000000, 9999999)}`,
        status: 'approved', isOnline: r.online, lat: r.lat, lng: r.lng, locationUpdatedAt: new Date(),
        bankInfo: JSON.stringify({ bankName: 'Bank of America', accountName: r.name, accountNumber: `****${int(1000, 9999)}` }),
      },
    });
    riders.push({ id: dm.id, userId: u.id, zone: r.zone, name: r.name });
  }
  const pendingRiderUser = await prisma.user.create({ data: { name: 'Tom Baker', email: 'newrider@martly.app', phone: '+15550300009', password, referralCode: refCode('Tom Baker') } });
  await prisma.deliveryMan.create({ data: { userId: pendingRiderUser.id, zoneId: zones.manhattan.id, vehicleType: 'scooter', vehicleNumber: 'NY-5544', identityType: 'national_id', identityNumber: 'ID-88231', status: 'pending' } });

  // ---------------------------------------------------------------- coupons, campaigns, banners
  const start = new Date(now - minutes(60 * 24 * 7));
  const expire = new Date(now + minutes(60 * 24 * 60));
  await prisma.coupon.createMany({
    data: [
      { code: 'WELCOME20', title: '20% off your first order', description: 'New here? Enjoy 20% off (up to $10) on your first order.', type: 'percent', discount: 20, maxDiscount: 10, minPurchase: 15, firstOrderOnly: true, startAt: start, expireAt: expire },
      { code: 'SAVE5', title: '$5 off orders over $30', description: 'Valid on all stores and categories.', type: 'amount', discount: 5, minPurchase: 30, limitPerUser: 5, startAt: start, expireAt: expire },
      { code: 'FREEDEL', title: 'Free delivery', description: 'Free delivery on orders over $20.', type: 'free_delivery', minPurchase: 20, limitPerUser: 3, startAt: start, expireAt: expire },
      { code: 'FRESH10', title: '10% off groceries', description: 'Save on fresh produce & pantry staples.', type: 'percent', discount: 10, maxDiscount: 8, minPurchase: 20, limitPerUser: 3, moduleId: modules.grocery.id, startAt: start, expireAt: expire },
      { code: 'HEALTH5', title: '$5 off health & wellness', description: 'On pharmacy orders over $25.', type: 'amount', discount: 5, minPurchase: 25, limitPerUser: 2, moduleId: modules.pharmacy.id, startAt: start, expireAt: expire },
      { code: 'TECH50', title: '$50 off tech over $500', description: 'Upgrade your gear for less.', type: 'amount', discount: 50, minPurchase: 500, limitPerUser: 1, moduleId: modules.shop.id, startAt: start, expireAt: expire },
      { code: 'PIZZA15', title: '15% off at Bella Napoli', description: 'Up to $6 off wood-fired pizzas.', type: 'percent', discount: 15, maxDiscount: 6, minPurchase: 15, limitPerUser: 2, storeId: stores.bella.row.id, moduleId: modules.food.id, createdBy: 'vendor', startAt: start, expireAt: expire },
    ],
  });

  const byName = (key: string, names: string[]) => stores[key].items.filter((i) => names.includes(i.name)).map((i) => i.id);
  const flash = await prisma.campaign.create({
    data: { moduleId: modules.grocery.id, title: 'Weekend Flash Sale', description: '25% off fresh favourites — while stocks last!', discount: 25, startAt: new Date(now - minutes(60 * 20)), endAt: new Date(now + minutes(60 * 54)), image: write('campaigns/flash.svg', bannerSvg({ title: 'Weekend Flash Sale', subtitle: '25% off fresh favourites', cta: 'Shop now', color: '#16A34A', emojis: ['⚡', '🍓', '🥛'] })) },
  });
  const foodFest = await prisma.campaign.create({
    data: { moduleId: modules.food.id, title: 'Food Fest', description: '20% off dishes from top-rated restaurants', discount: 20, startAt: new Date(now - minutes(60 * 30)), endAt: new Date(now + minutes(60 * 24 * 5)), image: write('campaigns/foodfest.svg', bannerSvg({ title: 'Food Fest', subtitle: '20% off top restaurants', cta: 'Order now', color: '#F97316', emojis: ['🍜', '🍕', '🌮'] })) },
  });
  const techWeek = await prisma.campaign.create({
    data: { moduleId: modules.shop.id, title: 'Tech Week', description: 'Up to 15% off phones, audio and laptops', discount: 15, startAt: new Date(now - minutes(60 * 24)), endAt: new Date(now + minutes(60 * 24 * 6)), image: write('campaigns/techweek.svg', bannerSvg({ title: 'Tech Week', subtitle: '15% off gadgets', cta: 'Explore', color: '#2563EB', emojis: ['🎧', '📱', '💻'] })) },
  });
  const wellness = await prisma.campaign.create({
    data: { moduleId: modules.pharmacy.id, title: 'Wellness Week', description: '15% off vitamins and health devices', discount: 15, startAt: new Date(now - minutes(60 * 12)), endAt: new Date(now + minutes(60 * 24 * 4)), image: write('campaigns/wellness.svg', bannerSvg({ title: 'Wellness Week', subtitle: '15% off vitamins', cta: 'Stay healthy', color: '#EA580C', emojis: ['🍊', '💪', '🌿'] })) },
  });
  const campaignItems = [
    ...byName('freshfields', ['Red Apples', 'Strawberries', 'Golden Kiwi', 'Whole Milk', 'Orange Juice', 'Basmati Rice', 'Whey Protein Powder', 'Farm Fresh Eggs']).map((itemId) => ({ campaignId: flash.id, itemId, stock: 40 })),
    ...byName('dailyneeds', ['Red Apples', 'Whole Milk', 'Orange Juice', 'Soft Drinks Pack']).map((itemId) => ({ campaignId: flash.id, itemId })),
    ...byName('tokyo', ['Korean Bibimbap', 'Tonkotsu Ramen']).map((itemId) => ({ campaignId: foodFest.id, itemId })),
    ...byName('spice', ['Butter Chicken (Murgh Makhani)', 'Masala Dosa']).map((itemId) => ({ campaignId: foodFest.id, itemId })),
    ...byName('medi', ['Lebanese Falafel Wrap', 'Chicken Souvlaki Skewers']).map((itemId) => ({ campaignId: foodFest.id, itemId })),
    ...byName('casa', ['Chicken Enchiladas', 'Mexican Street Corn (Elote)']).map((itemId) => ({ campaignId: foodFest.id, itemId })),
    ...byName('sweet', ['Chocolate Chip Cookies (6 pcs)']).map((itemId) => ({ campaignId: foodFest.id, itemId })),
    ...byName('techhub', ['Apple Airpods', 'Samsung Galaxy S10', 'iPad Mini 2021 Starlight', 'New DELL XPS 13 9300 Laptop', 'Beats Flex Wireless Earphones', 'Apple HomePod Mini Cosmic Grey']).map((itemId) => ({ campaignId: techWeek.id, itemId })),
    ...byName('carewell', ['Vitamin C 1000mg', 'Daily Multivitamin', 'Omega-3 Fish Oil', 'Blood Pressure Monitor', 'Vitamin D3 1000 IU']).map((itemId) => ({ campaignId: wellness.id, itemId })),
  ];
  await prisma.campaignItem.createMany({ data: campaignItems });

  const banner = (key: string, o: Parameters<typeof bannerSvg>[0]) => write(`banners/${key}.svg`, bannerSvg(o));
  await prisma.banner.createMany({
    data: [
      { title: 'Everything you need, delivered', featured: true, image: banner('hero-1', { title: 'Everything you need, delivered fast', subtitle: 'Groceries, meals, medicine & more — in minutes', cta: 'Start shopping', color: '#059669', emojis: ['🛵', '🛒', '🍔', '💊'] }) },
      { title: 'Free delivery over $50', featured: true, image: banner('hero-2', { title: 'Free delivery on orders over $50', subtitle: 'No code needed — applied automatically', cta: 'Order now', color: '#F97316', emojis: ['🎉', '🛍️', '📦'], tag: 'Every day' }) },
      { title: 'Become a seller', featured: true, type: 'url', url: '/join/seller', image: banner('hero-3', { title: 'Sell online, reach thousands', subtitle: 'Open your store in minutes — zero setup fee', cta: 'Become a seller', color: '#7C3AED', emojis: ['🏪', '📈', '💸'] }) },
      { title: 'Weekend Flash Sale', moduleId: modules.grocery.id, type: 'url', url: `/campaign/${flash.id}`, image: banner('grocery-1', { title: 'Weekend Flash Sale — 25% off', subtitle: 'Fresh fruit, dairy & pantry favourites', cta: 'Shop the sale', color: '#16A34A', emojis: ['🍓', '🥝', '🥛', '🍎'], tag: 'Limited time' }) },
      { title: 'Farm-fresh produce', moduleId: modules.grocery.id, type: 'store', targetId: stores.freshfields.row.id, image: banner('grocery-2', { title: 'Farm-fresh produce in 30 minutes', subtitle: 'Picked this morning, at your door today', cta: 'Shop FreshFields', color: '#65A30D', emojis: ['🥬', '🥕', '🍅'] }) },
      { title: 'Food Fest', moduleId: modules.food.id, type: 'url', url: `/campaign/${foodFest.id}`, image: banner('food-1', { title: 'Food Fest: 20% off top restaurants', subtitle: 'Ramen, biryani, tacos & more', cta: 'Grab the deal', color: '#F97316', emojis: ['🍜', '🍕', '🌮', '🥙'], tag: 'This week' }) },
      { title: 'Wood-fired pizza', moduleId: modules.food.id, type: 'store', targetId: stores.bella.row.id, image: banner('food-2', { title: 'Wood-fired pizza, ready in 25 min', subtitle: 'Use code PIZZA15 for 15% off', cta: 'Order from Bella Napoli', color: '#E11D48', emojis: ['🍕', '🧀', '🍅'] }) },
      { title: 'Upload your prescription', moduleId: modules.pharmacy.id, type: 'store', targetId: stores.carewell.row.id, image: banner('pharmacy-1', { title: 'Upload your prescription, we deliver', subtitle: 'Licensed pharmacists, open 24/7', cta: 'Order medicine', color: '#0EA5E9', emojis: ['💊', '📋', '🩺'] }) },
      { title: 'Wellness Week', moduleId: modules.pharmacy.id, type: 'url', url: `/campaign/${wellness.id}`, image: banner('pharmacy-2', { title: 'Wellness Week — 15% off vitamins', subtitle: 'Boost your immunity this season', cta: 'Stay healthy', color: '#EA580C', emojis: ['🍊', '💪', '🌿'], tag: 'Wellness' }) },
      { title: 'Tech Week', moduleId: modules.shop.id, type: 'url', url: `/campaign/${techWeek.id}`, image: banner('shop-1', { title: 'Tech Week: up to 15% off', subtitle: 'Phones, audio, laptops & more', cta: 'Explore gadgets', color: '#2563EB', emojis: ['🎧', '📱', '⌚', '💻'], tag: 'Hot deals' }) },
      { title: 'New season styles', moduleId: modules.shop.id, type: 'store', targetId: stores.urbanwear.row.id, image: banner('shop-2', { title: 'New season, new styles', subtitle: 'Fresh drops from UrbanWear Studio', cta: 'Shop fashion', color: '#7C3AED', emojis: ['👗', '👟', '🕶️', '👜'] }) },
      { title: 'Send a parcel', moduleId: modules.parcel.id, type: 'url', url: '/parcel', image: banner('parcel-1', { title: 'Send anything across the city', subtitle: 'Pickup in 15 minutes • live tracking', cta: 'Send a parcel', color: '#F59E0B', emojis: ['📦', '🛵', '📍'] }) },
    ],
  });

  // ---------------------------------------------------------------- historical orders
  console.log('🧾 Generating order history…');
  const approvedStores = Object.values(stores).filter((s) => s.row.status === 'approved');
  const zoneOf = (key: ZoneKey) => zoneRows.find((z) => z.id === zones[key].id)!;
  const storeAgg = new Map<number, { wallet: number; total: number; count: number; cash: number }>();
  const riderAgg = new Map<number, { wallet: number; total: number; count: number; cash: number }>();
  const itemAgg = new Map<number, number>();
  // Customer wallet ledger, kept in memory so running balances can be computed in time order at the end
  type WalletEvent = { type: string; amount: number; reference?: string; note: string; at: number };
  const walletEvents = new Map<number, WalletEvent[]>();
  const addWallet = (userId: number, e: WalletEvent) => walletEvents.set(userId, [...(walletEvents.get(userId) || []), e]);
  const balanceAt = (userId: number, t: number) => r2((walletEvents.get(userId) || []).filter((e) => e.at <= t).reduce((sum, e) => sum + e.amount, 0));
  const pointsAgg = new Map<number, number>();
  let orderSeq = 0;

  const priceLines = (store: StoreCtx) => {
    const n = store.row.moduleId === modules.shop.id ? int(1, 2) : int(1, 4);
    const chosen = new Set<Item>();
    while (chosen.size < Math.min(n, store.items.length)) chosen.add(pick(store.items));
    return [...chosen].map((item) => {
      const vars = JSON.parse(item.variations) as { name: string; required: boolean; options: { label: string; price: number }[] }[];
      const addons = JSON.parse(item.addons) as { name: string; price: number }[];
      const variation = vars.filter((v) => v.required).map((v) => { const o = pick(v.options); return { name: v.name, option: o.label, price: o.price }; });
      const pickedAddons = addons.length && rand() < 0.3 ? [pick(addons)] : [];
      const discountable = item.price + variation.reduce((s, v) => s + v.price, 0);
      const unitPrice = r2(discountable + pickedAddons.reduce((s, a) => s + a.price, 0));
      const unitDiscount = r2(item.discountType === 'percent' ? (discountable * item.discount) / 100 : Math.min(item.discount, discountable));
      const quantity = store.row.moduleId === modules.shop.id ? 1 : int(1, 3);
      return { item, quantity, variation, addons: pickedAddons, unitPrice, unitDiscount, total: r2((unitPrice - unitDiscount) * quantity) };
    });
  };

  async function createOrder(opts: {
    store: StoreCtx; customer: Cust; createdAt: number; status: string; paymentMethod: string; orderType?: string;
    lines?: ReturnType<typeof priceLines>; riderId?: number | null; coupon?: boolean; tip?: number; processingTime?: number;
  }) {
    const { store, customer } = opts;
    const lines = opts.lines || priceLines(store);
    const zone = zoneOf(store.zone);
    const orderType = opts.orderType || 'delivery';
    const subtotal = r2(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
    const itemDiscount = r2(lines.reduce((s, l) => s + l.unitDiscount * l.quantity, 0));
    const after = r2(subtotal - itemDiscount);
    const couponDiscount = opts.coupon && after >= 30 ? 5 : 0;
    const distanceKm = orderType === 'delivery' ? roadKm(store.row, customer.address) : 0;
    let deliveryOriginal = 0;
    if (orderType === 'delivery') {
      deliveryOriginal = Math.max(zone.minDeliveryCharge, distanceKm * zone.perKmCharge);
      if (zone.maxDeliveryCharge) deliveryOriginal = Math.min(deliveryOriginal, zone.maxDeliveryCharge);
      deliveryOriginal = r2(deliveryOriginal);
    }
    const freeBy = orderType === 'delivery' ? (store.row.freeDelivery ? 'store' : after >= 50 ? 'admin' : null) : null;
    const deliveryFee = freeBy ? 0 : deliveryOriginal;
    const taxable = Math.max(0, after - couponDiscount);
    const tax = r2(taxable * 0.05);
    const tip = orderType === 'delivery' ? (opts.tip ?? (rand() < 0.3 ? pick([1, 2, 3]) : 0)) : 0;
    const total = r2(taxable + tax + deliveryFee + tip);
    const rate = store.row.commissionRate ?? 10;
    const adminCommission = r2((after * rate) / 100);
    const driverDelivery = r2(deliveryOriginal * 0.8);
    const storeEarning = r2(after - adminCommission + tax - (freeBy === 'store' ? deliveryOriginal : 0));
    const adminDeliveryCommission = r2(deliveryFee - driverDelivery + (freeBy === 'store' ? deliveryOriginal : 0));
    const driverEarning = orderType === 'delivery' ? r2(driverDelivery + tip) : 0;
    const status = opts.status;
    const t0 = opts.createdAt;
    const delivered = ['delivered', 'refunded', 'refund_requested'].includes(status);
    const reached = (s: string) => {
      const flow = ['pending', 'confirmed', 'processing', 'handover', 'picked_up', 'delivered'];
      const target = delivered ? 'delivered' : status;
      return flow.indexOf(target) >= flow.indexOf(s) && flow.indexOf(target) >= 0;
    };
    const tConfirmed = t0 + minutes(int(1, 4));
    const tProcessing = tConfirmed + minutes(1);
    const tHandover = tProcessing + minutes(int(8, 22));
    const tPicked = tHandover + minutes(int(2, 7));
    const tDelivered = tPicked + minutes(int(8, 22));
    const riderId = orderType === 'delivery' ? (opts.riderId !== undefined ? opts.riderId : reached('confirmed') ? pick(riders.filter((r) => r.zone === store.zone)).id : null) : null;
    const paymentStatus = status === 'refunded' ? 'refunded' : opts.paymentMethod === 'cod' ? (delivered ? 'paid' : 'unpaid') : status === 'canceled' ? 'refunded' : 'paid';
    orderSeq += 1;
    const logs: { status: string; note: string; actor: string; createdAt: Date }[] = [{ status: 'pending', note: 'Order placed', actor: 'customer', createdAt: new Date(t0) }];
    if (reached('confirmed')) logs.push({ status: 'confirmed', note: 'Accepted by store', actor: 'store', createdAt: new Date(tConfirmed) });
    if (reached('processing')) logs.push({ status: 'processing', note: 'Preparing', actor: 'store', createdAt: new Date(tProcessing) });
    if (reached('handover')) logs.push({ status: 'handover', note: 'Ready for pickup', actor: 'store', createdAt: new Date(tHandover) });
    if (reached('picked_up') && orderType === 'delivery') logs.push({ status: 'picked_up', note: 'Picked up by rider', actor: 'driver', createdAt: new Date(tPicked) });
    if (delivered) logs.push({ status: 'delivered', note: orderType === 'takeaway' ? 'Picked up by customer' : 'Delivered to customer', actor: orderType === 'takeaway' ? 'store' : 'driver', createdAt: new Date(tDelivered) });
    if (status === 'canceled') logs.push({ status: 'canceled', note: 'Ordered by mistake', actor: 'customer', createdAt: new Date(t0 + minutes(2)) });
    const order = await prisma.order.create({
      data: {
        code: `TMP-${orderSeq}`,
        userId: customer.id,
        storeId: store.row.id,
        moduleId: store.row.moduleId,
        zoneId: store.row.zoneId,
        deliveryManId: riderId,
        orderType,
        status,
        paymentMethod: opts.paymentMethod,
        paymentStatus,
        subtotal, itemDiscount, couponCode: couponDiscount ? 'SAVE5' : null, couponDiscount, couponFundedBy: couponDiscount ? 'admin' : null,
        tax, deliveryFee, tip, total, distanceKm,
        deliveryAddress: orderType === 'delivery' ? JSON.stringify({ label: customer.address.label, contactName: customer.address.contactName, contactPhone: customer.address.contactPhone, address: customer.address.address, details: customer.address.details, lat: customer.address.lat, lng: customer.address.lng }) : null,
        otp: String(int(1000, 9999)),
        processingTime: opts.processingTime ?? (reached('processing') ? int(10, 25) : null),
        adminCommission, adminDeliveryCommission, storeEarning, driverEarning,
        cancelReason: status === 'canceled' ? 'Ordered by mistake' : null,
        canceledBy: status === 'canceled' ? 'customer' : null,
        confirmedAt: reached('confirmed') ? new Date(tConfirmed) : null,
        processingAt: reached('processing') ? new Date(tProcessing) : null,
        handoverAt: reached('handover') ? new Date(tHandover) : null,
        dmAcceptedAt: riderId ? new Date(tConfirmed + minutes(2)) : null,
        pickedUpAt: reached('picked_up') && orderType === 'delivery' ? new Date(tPicked) : null,
        deliveredAt: delivered ? new Date(tDelivered) : null,
        canceledAt: status === 'canceled' ? new Date(t0 + minutes(2)) : null,
        createdAt: new Date(t0),
        items: { create: lines.map((l) => ({ itemId: l.item.id, name: l.item.name, image: l.item.image, price: l.unitPrice, discount: l.unitDiscount, quantity: l.quantity, variation: JSON.stringify(l.variation), addons: JSON.stringify(l.addons), total: l.total })) },
        logs: { create: logs },
      },
    });
    const code = String(100000 + order.id);
    await prisma.order.update({ where: { id: order.id }, data: { code } });

    // customer wallet history for wallet payments
    if (opts.paymentMethod === 'wallet') {
      const bal = balanceAt(customer.id, t0);
      if (bal < total) addWallet(customer.id, { type: 'add_fund', amount: Math.ceil((total - bal + 20) / 10) * 10, reference: `PAYSEED${order.id}`, note: 'Wallet top-up', at: t0 - minutes(5) });
      addWallet(customer.id, { type: 'order_payment', amount: -total, reference: code, note: `Payment for order #${code}`, at: t0 });
    }
    // Approved refunds and cancellations of prepaid orders go back to the customer's wallet
    if (status === 'refunded' || (status === 'canceled' && opts.paymentMethod !== 'cod')) {
      const at = status === 'canceled' ? t0 + minutes(3) : Math.min(tDelivered + minutes(180), now - minutes(20));
      addWallet(customer.id, { type: 'order_refund', amount: total, reference: code, note: `Refund for order #${code}`, at });
    }

    if (delivered) {
      const sa = storeAgg.get(store.row.id) || { wallet: 0, total: 0, count: 0, cash: 0 };
      sa.wallet += storeEarning;
      sa.total += storeEarning;
      sa.count += 1;
      if (orderType === 'takeaway' && opts.paymentMethod === 'cod') sa.cash += total;
      storeAgg.set(store.row.id, sa);
      if (riderId) {
        const ra = riderAgg.get(riderId) || { wallet: 0, total: 0, count: 0, cash: 0 };
        ra.wallet += driverEarning;
        ra.total += driverEarning;
        ra.count += 1;
        if (opts.paymentMethod === 'cod') ra.cash += total;
        riderAgg.set(riderId, ra);
      }
      for (const l of lines) itemAgg.set(l.item.id, (itemAgg.get(l.item.id) || 0) + l.quantity);
      const pts = Math.floor(Math.max(0, subtotal - itemDiscount - couponDiscount));
      if (pts > 0) {
        pointsAgg.set(customer.id, (pointsAgg.get(customer.id) || 0) + pts);
        await prisma.loyaltyTransaction.create({ data: { userId: customer.id, type: 'earned', points: pts, reference: code, createdAt: new Date(tDelivered) } });
      }
    }
    return { order: { ...order, code }, lines, riderId, tDelivered };
  }

  const weights = approvedStores.map((s) => (s.row.moduleId === modules.food.id ? 5 : s.row.moduleId === modules.grocery.id ? 4 : s.row.moduleId === modules.pharmacy.id ? 2 : 1.4));
  const weightedStore = () => {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let i = 0; i < approvedStores.length; i++) if ((r -= weights[i]) <= 0) return approvedStores[i];
    return approvedStores[0];
  };
  const deliveredOrders: Awaited<ReturnType<typeof createOrder>>[] = [];
  const history: { t: number; store: StoreCtx }[] = [];
  for (let i = 0; i < 190; i++) {
    const daysBack = Math.floor(Math.pow(rand(), 1.35) * 45);
    const t = now - daysBack * 86400000 - minutes(int(30, 60 * 11));
    history.push({ t: Math.min(t, now - minutes(90)), store: weightedStore() });
  }
  history.sort((a, b) => a.t - b.t);
  for (const h of history) {
    const pool = customers.filter((c) => c.zone === h.store.zone);
    const customer = pool[0] === sarah && rand() < 0.18 ? sarah : pick(pool);
    const isShop = h.store.row.moduleId === modules.shop.id;
    const r = rand();
    let status = r < 0.86 ? 'delivered' : r < 0.95 ? 'canceled' : 'refunded';
    if (isShop && status === 'refunded') status = 'delivered';
    const pm = rand();
    let paymentMethod = pm < 0.48 ? 'cod' : pm < 0.8 ? 'digital' : 'wallet';
    if (status === 'canceled' && (isShop || rand() < 0.7)) paymentMethod = 'cod';
    const orderType = h.store.row.takeaway && rand() < 0.08 ? 'takeaway' : 'delivery';
    const res = await createOrder({ store: h.store, customer, createdAt: h.t, status, paymentMethod, orderType, coupon: rand() < 0.08 });
    if (status === 'delivered') deliveredOrders.push(res);
    if (status === 'refunded') {
      await prisma.refund.create({ data: { orderId: res.order.id, userId: customer.id, reason: pick(['Item missing', 'Damaged or spoiled item', 'Wrong item delivered']), amount: res.order.total, status: 'approved', adminNote: 'Refunded to wallet', createdAt: new Date(Math.min(res.tDelivered + minutes(120), now - minutes(40))) } });
      await prisma.orderLog.create({ data: { orderId: res.order.id, status: 'refunded', note: 'Refunded to wallet', actor: 'admin', createdAt: new Date(Math.min(res.tDelivered + minutes(180), now - minutes(20))) } });
    }
  }

  // ---------------------------------------------------------------- reviews
  for (const d of deliveredOrders) {
    if (rand() > 0.58) continue;
    const roll = rand();
    const rating = roll < 0.6 ? 5 : roll < 0.88 ? 4 : roll < 0.96 ? 3 : 2;
    const comment = rating >= 4 ? pick(REVIEW_GOOD) : rating === 3 ? pick(REVIEW_OK) : pick(REVIEW_BAD);
    const createdAt = new Date(Math.min(d.tDelivered + minutes(int(20, 300)), now - minutes(5)));
    await prisma.review.create({ data: { userId: d.order.userId, orderId: d.order.id, storeId: d.order.storeId, rating, comment, createdAt, reply: rand() < 0.35 ? 'Thank you so much for your feedback! 💚' : null } });
    const line = d.lines[0];
    await prisma.review.create({ data: { userId: d.order.userId, orderId: d.order.id, storeId: d.order.storeId, itemId: line.item.id, rating: Math.min(5, rating + (rand() < 0.3 ? 1 : 0)), comment: rand() < 0.5 ? comment : null, createdAt } });
    if (d.riderId && rand() < 0.7) {
      await prisma.review.create({ data: { userId: d.order.userId, orderId: d.order.id, deliveryManId: d.riderId, rating: rand() < 0.8 ? 5 : 4, comment: rand() < 0.4 ? 'Quick and friendly delivery!' : null, createdAt } });
    }
  }

  // ---------------------------------------------------------------- live demo orders (right now)
  console.log('🚦 Creating live demo orders…');
  const find = (key: string, name: string) => stores[key].items.find((i) => i.name === name)!;
  const line = (item: Item, quantity: number, variation: { name: string; option: string; price: number }[] = [], addons: { name: string; price: number }[] = []) => {
    const discountable = item.price + variation.reduce((s, v) => s + v.price, 0);
    const unitPrice = r2(discountable + addons.reduce((s, a) => s + a.price, 0));
    const unitDiscount = r2(item.discountType === 'percent' ? (discountable * item.discount) / 100 : Math.min(item.discount, discountable));
    return { item, quantity, variation, addons, unitPrice, unitDiscount, total: r2((unitPrice - unitDiscount) * quantity) };
  };
  const [michael, aisha] = [customers[1], customers[2]];
  const james = riders[0];
  await createOrder({
    store: stores.bella, customer: sarah, createdAt: now - minutes(3), status: 'pending', paymentMethod: 'cod', riderId: null, tip: 2,
    lines: [line(find('bella', 'Classic Margherita Pizza'), 1, [{ name: 'Size', option: 'Medium 12"', price: 3 }], [{ name: 'Extra mozzarella', price: 1.5 }]), line(find('bella', 'Classic Tiramisu'), 1)],
  });
  await createOrder({
    store: stores.freshfields, customer: michael, createdAt: now - minutes(12), status: 'processing', paymentMethod: 'wallet', riderId: riders[1].id, processingTime: 15,
    lines: [line(find('freshfields', 'Strawberries'), 2), line(find('freshfields', 'Farm Fresh Eggs'), 1), line(find('freshfields', 'Whole Milk'), 2)],
  });
  await createOrder({
    store: stores.spice, customer: aisha, createdAt: now - minutes(26), status: 'handover', paymentMethod: 'digital', riderId: null, tip: 1,
    lines: [line(find('spice', 'Chicken Dum Biryani'), 1, [{ name: 'Portion', option: 'Single', price: 0 }, { name: 'Spice level', option: 'Medium', price: 0 }]), line(find('spice', 'Mango Lassi'), 2, [{ name: 'Size', option: 'Regular 350ml', price: 0 }])],
  });
  const live = await createOrder({
    store: stores.tokyo, customer: sarah, createdAt: now - minutes(32), status: 'picked_up', paymentMethod: 'cod', riderId: james.id, tip: 3,
    lines: [line(find('tokyo', 'Tonkotsu Ramen'), 2, [{ name: 'Size', option: 'Regular', price: 0 }], [{ name: 'Soft-boiled egg', price: 1.5 }]), line(find('tokyo', 'Vietnamese Spring Rolls'), 1)],
  });
  // put James 55% of the way between the restaurant and Sarah
  const tokyo = stores.tokyo.row;
  await prisma.deliveryMan.update({
    where: { id: james.id },
    data: { lat: tokyo.lat + (sarah.address.lat - tokyo.lat) * 0.55, lng: tokyo.lng + (sarah.address.lng - tokyo.lng) * 0.55, locationUpdatedAt: new Date() },
  });
  await prisma.order.update({ where: { id: live.order.id }, data: { pickedUpAt: new Date(now - minutes(6)), handoverAt: new Date(now - minutes(9)) } });

  // Parcel request waiting for a rider
  const parcelOrder = await prisma.order.create({
    data: {
      code: 'TMP-PARCEL', userId: michael.id, moduleId: modules.parcel.id, zoneId: zones.manhattan.id, orderType: 'parcel', status: 'pending', paymentMethod: 'cod', paymentStatus: 'unpaid',
      deliveryFee: 6.4, total: 6.4, distanceKm: 4.9, parcelCategoryId: parcelCats[0].id, chargePayer: 'sender', otp: String(int(1000, 9999)),
      senderInfo: JSON.stringify({ name: michael.name, phone: '+15550200002', address: michael.address.address, lat: michael.address.lat, lng: michael.address.lng }),
      receiverInfo: JSON.stringify({ name: 'Rachel Green', phone: '+15550400010', address: '90 Bedford St, West Village, New York', lat: 40.7323, lng: -74.0054, details: 'Ring apartment 20' }),
      deliveryAddress: JSON.stringify({ contactName: 'Rachel Green', contactPhone: '+15550400010', address: '90 Bedford St, West Village, New York', lat: 40.7323, lng: -74.0054 }),
      note: 'Signed contract documents — please keep them flat.', driverEarning: 5.12, adminDeliveryCommission: 1.28, createdAt: new Date(now - minutes(4)),
      logs: { create: { status: 'pending', note: 'Parcel request placed', actor: 'customer', createdAt: new Date(now - minutes(4)) } },
    },
  });
  await prisma.order.update({ where: { id: parcelOrder.id }, data: { code: String(100000 + parcelOrder.id) } });

  // A refund waiting for admin review (Sarah's most recent delivered order)
  const sarahDelivered = deliveredOrders.filter((d) => d.order.userId === sarah.id).sort((a, b) => b.tDelivered - a.tDelivered)[0];
  if (sarahDelivered) {
    await prisma.order.update({ where: { id: sarahDelivered.order.id }, data: { status: 'refund_requested', deliveredAt: new Date(now - minutes(60 * 20)) } });
    await prisma.refund.create({ data: { orderId: sarahDelivered.order.id, userId: sarah.id, reason: 'Item missing', note: 'One of the items was not in the bag.', amount: sarahDelivered.order.total } });
    await prisma.orderLog.create({ data: { orderId: sarahDelivered.order.id, status: 'refund_requested', note: 'Item missing', actor: 'customer' } });
  }

  // ---------------------------------------------------------------- settle balances
  for (const [storeId, a] of storeAgg) {
    const withdrawn = r2(a.wallet * 0.55);
    const s = Object.values(stores).find((x) => x.row.id === storeId)!;
    if (withdrawn > 20) {
      await prisma.withdrawRequest.create({ data: { userId: s.row.ownerId, type: 'store', storeId, amount: withdrawn, method: s.row.bankInfo!, status: 'approved', adminNote: 'Paid via bank transfer', processedAt: new Date(now - minutes(60 * 24 * 6)), createdAt: new Date(now - minutes(60 * 24 * 7)) } });
    }
    await prisma.store.update({
      where: { id: storeId },
      data: { walletBalance: r2(a.wallet - (withdrawn > 20 ? withdrawn : 0)), totalEarning: r2(a.total), orderCount: a.count, cashInHand: r2(Math.min(a.cash, 35)) },
    });
  }
  for (const [riderId, a] of riderAgg) {
    const keep = r2(Math.min(a.cash, int(25, 70)));
    if (a.cash - keep > 0) await prisma.cashCollection.create({ data: { deliveryManId: riderId, amount: r2(a.cash - keep), reference: 'Weekly cash deposit', createdAt: new Date(now - minutes(60 * 24 * 2)) } });
    const withdrawn = r2(a.wallet * 0.5);
    const r = riders.find((x) => x.id === riderId)!;
    if (withdrawn > 10) {
      await prisma.withdrawRequest.create({ data: { userId: r.userId, type: 'driver', deliveryManId: riderId, amount: withdrawn, method: JSON.stringify({ bankName: 'Bank of America', accountName: r.name, accountNumber: '****4410' }), status: 'approved', processedAt: new Date(now - minutes(60 * 24 * 4)), createdAt: new Date(now - minutes(60 * 24 * 5)) } });
    }
    await prisma.deliveryMan.update({ where: { id: riderId }, data: { walletBalance: r2(a.wallet - (withdrawn > 10 ? withdrawn : 0)), totalEarning: r2(a.total), orderCount: a.count, cashInHand: keep } });
  }
  // pending withdrawals for the admin to review
  const bella = await prisma.store.findUniqueOrThrow({ where: { id: stores.bella.row.id } });
  if (bella.walletBalance > 40) await prisma.withdrawRequest.create({ data: { userId: bella.ownerId, type: 'store', storeId: bella.id, amount: r2(Math.min(150, bella.walletBalance * 0.6)), method: bella.bankInfo!, createdAt: new Date(now - minutes(90)) } });
  const jamesRow = await prisma.deliveryMan.findUniqueOrThrow({ where: { id: james.id } });
  if (jamesRow.walletBalance > 15) await prisma.withdrawRequest.create({ data: { userId: james.userId, type: 'driver', deliveryManId: james.id, amount: r2(Math.min(40, jamesRow.walletBalance * 0.6)), method: jamesRow.bankInfo!, createdAt: new Date(now - minutes(45)) } });

  for (const [itemId, qty] of itemAgg) await prisma.item.update({ where: { id: itemId }, data: { orderCount: qty } });

  // ratings
  const storeRatings = await prisma.review.groupBy({ by: ['storeId'], where: { itemId: null, deliveryManId: null, storeId: { not: null } }, _avg: { rating: true }, _count: { _all: true } });
  for (const r of storeRatings) await prisma.store.update({ where: { id: r.storeId! }, data: { rating: r._avg.rating || 0, ratingCount: r._count._all } });
  const itemRatings = await prisma.review.groupBy({ by: ['itemId'], where: { itemId: { not: null } }, _avg: { rating: true }, _count: { _all: true } });
  for (const r of itemRatings) await prisma.item.update({ where: { id: r.itemId! }, data: { rating: r._avg.rating || 0, ratingCount: r._count._all } });
  const riderRatings = await prisma.review.groupBy({ by: ['deliveryManId'], where: { deliveryManId: { not: null } }, _avg: { rating: true }, _count: { _all: true } });
  for (const r of riderRatings) await prisma.deliveryMan.update({ where: { id: r.deliveryManId! }, data: { rating: r._avg.rating || 0, ratingCount: r._count._all } });

  // customer wallets & loyalty
  addWallet(sarah.id, { type: 'referral_bonus', amount: 5, reference: 'REF', note: 'Referral bonus — Michael Chen completed their first order', at: now - minutes(60 * 24 * 12) });
  await prisma.user.update({ where: { id: customers[1].id }, data: { referralRewarded: true } });
  const sarahPts = pointsAgg.get(sarah.id) || 0;
  if (sarahPts > 420) {
    const convert = Math.floor((sarahPts - 320) / 100) * 100;
    const credit = r2(convert / 100);
    const at = now - minutes(60 * 24 * 3);
    await prisma.loyaltyTransaction.create({ data: { userId: sarah.id, type: 'converted', points: -convert, reference: `wallet:${credit}`, createdAt: new Date(at) } });
    addWallet(sarah.id, { type: 'loyalty_convert', amount: credit, note: `Converted ${convert} loyalty points`, at });
    pointsAgg.set(sarah.id, sarahPts - convert);
  }
  const sarahNow = balanceAt(sarah.id, now);
  if (sarahNow < 40) addWallet(sarah.id, { type: 'add_fund', amount: Math.ceil((75 - sarahNow) / 5) * 5, reference: 'PAYSEEDTOPUP', note: 'Wallet top-up', at: now - minutes(60 * 24) });
  for (const c of customers) {
    let bal = 0;
    const rows = (walletEvents.get(c.id) || [])
      .sort((a, b) => a.at - b.at)
      .map((e) => {
        bal = r2(bal + e.amount);
        return { userId: c.id, type: e.type, amount: r2(e.amount), balance: bal, reference: e.reference ?? null, note: e.note, createdAt: new Date(e.at) };
      });
    if (rows.length) await prisma.walletTransaction.createMany({ data: rows });
    await prisma.user.update({ where: { id: c.id }, data: { walletBalance: bal, loyaltyPoints: pointsAgg.get(c.id) || 0 } });
  }

  // ---------------------------------------------------------------- chat & notifications
  const bellaOwner = stores.bella.row.ownerId;
  const [a1, b1] = sarah.id < bellaOwner ? [sarah.id, bellaOwner] : [bellaOwner, sarah.id];
  const conv = await prisma.conversation.create({ data: { userAId: a1, userBId: b1, lastMessage: "Of course! We'll keep it in the oven a little longer 🍕", lastMessageAt: new Date(now - minutes(2)) } });
  await prisma.message.createMany({
    data: [
      { conversationId: conv.id, senderId: sarah.id, body: 'Hi! Could you make my Margherita extra crispy please?', createdAt: new Date(now - minutes(3)), readAt: new Date() },
      { conversationId: conv.id, senderId: bellaOwner, body: "Of course! We'll keep it in the oven a little longer 🍕", createdAt: new Date(now - minutes(2)) },
    ],
  });
  const [a2, b2] = sarah.id < admin.id ? [sarah.id, admin.id] : [admin.id, sarah.id];
  const support = await prisma.conversation.create({ data: { userAId: a2, userBId: b2, lastMessage: 'Glad I could help! Have a great day 😊', lastMessageAt: new Date(now - minutes(60 * 26)) } });
  await prisma.message.createMany({
    data: [
      { conversationId: support.id, senderId: sarah.id, body: 'Hello! How do I use my loyalty points?', createdAt: new Date(now - minutes(60 * 27)), readAt: new Date() },
      { conversationId: support.id, senderId: admin.id, body: 'Hi Sarah! Open Account → Loyalty points and tap “Convert to wallet”. You can then pay with your wallet at checkout.', createdAt: new Date(now - minutes(60 * 26.5)), readAt: new Date() },
      { conversationId: support.id, senderId: sarah.id, body: 'Perfect, thank you!', createdAt: new Date(now - minutes(60 * 26.2)), readAt: new Date() },
      { conversationId: support.id, senderId: admin.id, body: 'Glad I could help! Have a great day 😊', createdAt: new Date(now - minutes(60 * 26)), readAt: new Date() },
    ],
  });
  await prisma.notification.createMany({
    data: [
      { userId: sarah.id, title: 'Weekend Flash Sale is live ⚡', body: '25% off fresh favourites at FreshFields Market and more.', type: 'promo', createdAt: new Date(now - minutes(60 * 5)) },
      { userId: sarah.id, title: 'On the way', body: `James Carter picked up order #${live.order.code} and is on the way.`, type: 'order', data: JSON.stringify({ orderId: live.order.id, code: live.order.code }), createdAt: new Date(now - minutes(6)) },
      { userId: bellaOwner, title: 'New order received', body: 'A new order is waiting for your confirmation.', type: 'order', createdAt: new Date(now - minutes(3)) },
      { userId: admin.id, title: 'New store application', body: 'Urban Greens Salad Bar applied to join as a seller.', type: 'system', createdAt: new Date(now - minutes(60 * 3)) },
      { userId: admin.id, title: 'New rider application', body: 'Tom Baker applied to become a delivery partner.', type: 'system', createdAt: new Date(now - minutes(60 * 2)) },
    ],
  });

  const counts = await Promise.all([prisma.store.count(), prisma.item.count(), prisma.order.count(), prisma.user.count()]);
  console.log(`✅ Done: ${counts[0]} stores, ${counts[1]} items, ${counts[2]} orders, ${counts[3]} users.`);
  console.log('   Demo logins are listed in README.md (section "Demo accounts").');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
