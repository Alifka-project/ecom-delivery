import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DeliveryMan, Store, User } from '@prisma/client';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { forbidden, HttpError, unauthorized } from '../lib/errors.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
      store?: Store;
      deliveryMan?: DeliveryMan;
    }
  }
}

export const signToken = (userId: number) =>
  jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] });

export function verifyToken(token: string): number | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    const id = Number(payload.sub);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

async function userFromRequest(req: Request) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return null;
  const id = verifyToken(token);
  if (!id) return null;
  return prisma.user.findUnique({ where: { id } });
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (user && user.status === 'active') req.user = user;
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) throw unauthorized();
  if (user.status !== 'active') throw new HttpError(403, 'Your account has been blocked. Please contact support.', 'blocked');
  req.user = user;
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => undefined);
  if (req.user?.role !== 'admin') throw forbidden('Admin access only');
  next();
}

/** Loads the vendor's store. Unless `allowUnapproved`, the store must be approved. */
export const requireVendor = (allowUnapproved = false) =>
  async function vendorGuard(req: Request, res: Response, next: NextFunction) {
    await requireAuth(req, res, () => undefined);
    const store = await prisma.store.findUnique({ where: { ownerId: req.user!.id } });
    if (!store) throw new HttpError(403, 'You do not have a store yet. Apply to become a seller first.', 'no_store');
    if (!allowUnapproved && store.status !== 'approved') {
      throw new HttpError(403, `Your store is ${store.status}. You can use the seller center once it is approved.`, 'store_' + store.status);
    }
    req.store = store;
    next();
  };

export const requireDriver = (allowUnapproved = false) =>
  async function driverGuard(req: Request, res: Response, next: NextFunction) {
    await requireAuth(req, res, () => undefined);
    const dm = await prisma.deliveryMan.findUnique({ where: { userId: req.user!.id } });
    if (!dm) throw new HttpError(403, 'You are not registered as a delivery partner yet.', 'no_driver');
    if (!allowUnapproved && dm.status !== 'approved') {
      throw new HttpError(403, `Your rider account is ${dm.status}. You can start delivering once it is approved.`, 'driver_' + dm.status);
    }
    req.deliveryMan = dm;
    next();
  };
