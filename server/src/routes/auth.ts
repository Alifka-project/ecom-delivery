import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db.js';
import { optionalAuth, requireAuth, signToken } from '../middleware/auth.js';
import { badRequest, conflict, HttpError, unauthorized } from '../lib/errors.js';
import { detectZone } from '../lib/geo.js';
import { notifyAdmins } from '../lib/notify.js';
import { publicUser, serializeDriver, serializeStore } from '../lib/serialize.js';
import { createLimiter, rateLimit, tooManyRequests } from '../lib/rateLimit.js';
import { phoneSchema, randomCode, randomDigits, slugify, validate } from '../lib/util.js';
import { config } from '../config.js';

const router = Router();

const MINUTE = 60_000;
/** Per-client limits on the public auth endpoints (brute force and spam protection). */
const signInLimit = rateLimit({ max: 30, windowMs: 15 * MINUTE, what: 'sign-in attempts' });
const signUpLimit = rateLimit({ max: 10, windowMs: 60 * MINUTE, what: 'sign-ups from this network' });
const codeRequestLimit = rateLimit({ max: 5, windowMs: 15 * MINUTE, what: 'code requests' });
const resetLimit = rateLimit({ max: 20, windowMs: 15 * MINUTE, what: 'attempts' });
/** Wrong passwords per account before sign-in is paused for that account. */
const wrongPasswords = createLimiter(8, 15 * MINUTE);
/** Wrong reset codes per account before the code is cancelled. */
const wrongResetCodes = createLimiter(5, 15 * MINUTE);

export async function sessionPayload(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { store: { include: { module: true, zone: true } }, deliveryMan: { include: { zone: true, user: true } } },
  });
  return {
    user: publicUser(user),
    store: user.store ? serializeStore(user.store, { private: true }) : null,
    deliveryMan: user.deliveryMan ? serializeDriver(user.deliveryMan, true) : null,
  };
}

async function uniqueReferralCode() {
  for (;;) {
    const code = randomCode(8);
    if (!(await prisma.user.findUnique({ where: { referralCode: code } }))) return code;
  }
}

const normalizePhone = (p: string) => p.replace(/[^\d+]/g, '');

const accountSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  phone: phoneSchema,
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  referralCode: z.string().trim().optional(),
});

async function createAccount(input: z.infer<typeof accountSchema>) {
  const phone = normalizePhone(input.phone);
  const email = input.email ? input.email.toLowerCase() : null;
  if (await prisma.user.findUnique({ where: { phone } })) throw conflict('This phone number is already registered');
  if (email && (await prisma.user.findUnique({ where: { email } }))) throw conflict('This email is already registered');
  let referredById: number | undefined;
  if (input.referralCode) {
    const ref = await prisma.user.findUnique({ where: { referralCode: input.referralCode.toUpperCase() } });
    if (!ref) throw badRequest('Referral code is not valid');
    referredById = ref.id;
  }
  return prisma.user.create({
    data: {
      name: input.name,
      phone,
      email,
      password: await bcrypt.hash(input.password, 10),
      referralCode: await uniqueReferralCode(),
      referredById,
    },
  });
}

router.post('/auth/register', signUpLimit, async (req, res) => {
  const body = validate(accountSchema, req.body);
  const user = await createAccount(body);
  res.status(201).json({ token: signToken(user.id), ...(await sessionPayload(user.id)) });
});

router.post('/auth/login', signInLimit, async (req, res) => {
  const body = validate(z.object({ login: z.string().trim().min(3), password: z.string().min(1) }), req.body);
  const login = body.login.toLowerCase();
  const wait = wrongPasswords.blockedFor(login);
  if (wait) throw tooManyRequests(wait, 'wrong passwords for this account');
  const user = login.includes('@')
    ? await prisma.user.findUnique({ where: { email: login } })
    : await prisma.user.findUnique({ where: { phone: normalizePhone(login) } });
  if (!user || !(await bcrypt.compare(body.password, user.password))) {
    wrongPasswords.hit(login);
    throw unauthorized('Incorrect email/phone or password');
  }
  wrongPasswords.clear(login);
  if (user.status !== 'active') throw new HttpError(403, 'Your account has been blocked. Please contact support.', 'blocked');
  res.json({ token: signToken(user.id), ...(await sessionPayload(user.id)) });
});

router.get('/auth/me', requireAuth, async (req, res) => {
  res.json(await sessionPayload(req.user!.id));
});

router.put('/auth/me', requireAuth, async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().trim().email().optional().or(z.literal('')),
      phone: phoneSchema.optional(),
      avatar: z.string().nullable().optional(),
    }),
    req.body,
  );
  const data: Record<string, unknown> = {};
  if (body.name) data.name = body.name;
  if (body.avatar !== undefined) data.avatar = body.avatar;
  if (body.email !== undefined) {
    const email = body.email ? body.email.toLowerCase() : null;
    if (email) {
      const other = await prisma.user.findUnique({ where: { email } });
      if (other && other.id !== req.user!.id) throw conflict('This email is already in use');
    }
    data.email = email;
  }
  if (body.phone) {
    const phone = normalizePhone(body.phone);
    const other = await prisma.user.findUnique({ where: { phone } });
    if (other && other.id !== req.user!.id) throw conflict('This phone number is already in use');
    data.phone = phone;
  }
  await prisma.user.update({ where: { id: req.user!.id }, data });
  res.json(await sessionPayload(req.user!.id));
});

router.put('/auth/me/password', requireAuth, async (req, res) => {
  const body = validate(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(6).max(100) }), req.body);
  if (!(await bcrypt.compare(body.currentPassword, req.user!.password))) throw badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: req.user!.id }, data: { password: await bcrypt.hash(body.newPassword, 10) } });
  res.json({ ok: true });
});

router.post('/auth/forgot-password', codeRequestLimit, async (req, res) => {
  const body = validate(z.object({ login: z.string().trim().min(3) }), req.body);
  const login = body.login.toLowerCase();
  const user = login.includes('@')
    ? await prisma.user.findUnique({ where: { email: login } })
    : await prisma.user.findUnique({ where: { phone: normalizePhone(login) } });
  if (!user) throw badRequest('No account found with this email or phone');
  const otp = randomDigits(6);
  await prisma.user.update({
    where: { id: user.id },
    data: { resetOtp: await bcrypt.hash(otp, 8), resetOtpExpires: new Date(Date.now() + 10 * 60000) },
  });
  wrongResetCodes.clear(`user:${user.id}`);
  // No SMS/email provider is connected yet. Outside production the code is logged and returned so the flow can be tested;
  // in production connect a provider here and never return the code.
  if (!config.showDevOtp) return res.json({ ok: true, message: 'A verification code has been sent.' });
  console.log(`[auth] password reset code for ${body.login}: ${otp}`);
  res.json({ ok: true, message: 'A verification code has been sent.', devOtp: otp });
});

router.post('/auth/reset-password', resetLimit, async (req, res) => {
  const body = validate(z.object({ login: z.string().trim(), otp: z.string().trim().length(6), password: z.string().min(6).max(100) }), req.body);
  const login = body.login.toLowerCase();
  const user = login.includes('@')
    ? await prisma.user.findUnique({ where: { email: login } })
    : await prisma.user.findUnique({ where: { phone: normalizePhone(login) } });
  if (!user || !user.resetOtp || !user.resetOtpExpires || user.resetOtpExpires < new Date()) throw badRequest('The code has expired. Request a new one.');
  if (!(await bcrypt.compare(body.otp, user.resetOtp))) {
    if (wrongResetCodes.hit(`user:${user.id}`)) {
      await prisma.user.update({ where: { id: user.id }, data: { resetOtp: null, resetOtpExpires: null } });
      throw badRequest('Too many wrong codes. Request a new code to continue.');
    }
    throw badRequest('Incorrect verification code');
  }
  wrongResetCodes.clear(`user:${user.id}`);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(body.password, 10), resetOtp: null, resetOtpExpires: null },
  });
  res.json({ token: signToken(user.id), ...(await sessionPayload(user.id)) });
});

// ----------------------------------------------------------------------------
// Become a seller / Become a rider

const storeSchema = z.object({
  name: z.string().trim().min(2).max(80),
  moduleId: z.coerce.number().int().positive(),
  address: z.string().trim().min(3),
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  phone: phoneSchema,
  email: z.string().trim().email().optional().or(z.literal('')),
  logo: z.string().optional().nullable(),
  cover: z.string().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  cuisine: z.string().max(120).optional().nullable(),
  minDeliveryTime: z.coerce.number().int().min(5).max(240).default(20),
  maxDeliveryTime: z.coerce.number().int().min(5).max(300).default(40),
});

async function uniqueStoreSlug(name: string) {
  const base = slugify(name) || 'store';
  let slug = base;
  for (let i = 2; await prisma.store.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  return slug;
}

/** Checks a store application before anything is written, so a bad location never leaves a half-created account. */
export async function checkStoreInput(input: Pick<z.infer<typeof storeSchema>, 'moduleId' | 'lat' | 'lng'>) {
  const module = await prisma.module.findUnique({ where: { id: input.moduleId } });
  if (!module || module.type === 'parcel') throw badRequest('Choose a valid business type');
  const zone = await detectZone(input.lat, input.lng);
  if (!zone) throw badRequest('The store location is outside our service zones. Move the pin inside a service area.');
  return { module, zone };
}

/** Removes an account created moments ago when the rest of a sign-up failed, so the person can simply try again. */
export async function discardNewAccount(userId: number) {
  await prisma.user.delete({ where: { id: userId } }).catch((e) => console.error('could not remove incomplete account', userId, e));
}

export async function createStoreForUser(userId: number, input: z.infer<typeof storeSchema>, status = 'pending') {
  const { module, zone } = await checkStoreInput(input);
  return prisma.store.create({
    data: {
      ownerId: userId,
      moduleId: module.id,
      zoneId: zone.id,
      name: input.name,
      slug: await uniqueStoreSlug(input.name),
      address: input.address,
      lat: input.lat,
      lng: input.lng,
      phone: input.phone,
      email: input.email || null,
      logo: input.logo || null,
      cover: input.cover || null,
      description: input.description || null,
      cuisine: input.cuisine || null,
      minDeliveryTime: input.minDeliveryTime,
      maxDeliveryTime: Math.max(input.maxDeliveryTime, input.minDeliveryTime),
      status,
      opensAt: '00:00',
      closesAt: '23:59',
    },
  });
}

router.post('/join/seller', signUpLimit, optionalAuth, async (req, res) => {
  const body = validate(z.object({ account: accountSchema.optional(), store: storeSchema }), req.body);
  let userId = req.user?.id;
  let token: string | undefined;
  let newUserId: number | undefined;
  if (userId && (await prisma.store.findUnique({ where: { ownerId: userId } }))) throw conflict('You already have a store on this account');
  await checkStoreInput(body.store);
  if (!userId) {
    if (!body.account) throw badRequest('Account details are required');
    const user = await createAccount(body.account);
    userId = newUserId = user.id;
    token = signToken(user.id);
  }
  let store;
  try {
    store = await createStoreForUser(userId, body.store);
  } catch (e) {
    if (newUserId) await discardNewAccount(newUserId);
    throw e;
  }
  await notifyAdmins({ title: 'New store application', body: `${store.name} applied to join as a seller.`, type: 'system', data: { storeId: store.id } });
  res.status(201).json({ token, ...(await sessionPayload(userId)) });
});

const driverSchema = z.object({
  zoneId: z.coerce.number().int().positive(),
  vehicleType: z.enum(['bicycle', 'bike', 'scooter', 'car']),
  vehicleNumber: z.string().trim().max(30).optional().nullable(),
  identityType: z.enum(['passport', 'driving_license', 'national_id']),
  identityNumber: z.string().trim().min(3).max(40),
  identityImage: z.string().optional().nullable(),
});

router.post('/join/driver', signUpLimit, optionalAuth, async (req, res) => {
  const body = validate(z.object({ account: accountSchema.optional(), driver: driverSchema }), req.body);
  let userId = req.user?.id;
  let token: string | undefined;
  let newUserId: number | undefined;
  if (userId && (await prisma.deliveryMan.findUnique({ where: { userId } }))) throw conflict('You are already registered as a rider');
  const zone = await prisma.zone.findUnique({ where: { id: body.driver.zoneId } });
  if (!zone || !zone.status) throw badRequest('Choose a valid zone');
  if (!userId) {
    if (!body.account) throw badRequest('Account details are required');
    const user = await createAccount(body.account);
    userId = newUserId = user.id;
    token = signToken(user.id);
  }
  try {
    await prisma.deliveryMan.create({ data: { userId, ...body.driver } });
  } catch (e) {
    if (newUserId) await discardNewAccount(newUserId);
    throw e;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  await notifyAdmins({ title: 'New rider application', body: `${user.name} applied to become a delivery partner.`, type: 'system' });
  res.status(201).json({ token, ...(await sessionPayload(userId)) });
});

export default router;
