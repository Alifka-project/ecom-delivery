import crypto from 'node:crypto';
import type { Request } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { badRequest } from './errors.js';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function parseJSON<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const randomCode = (len = 8) =>
  crypto.randomBytes(len).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, len).toUpperCase();

export const randomDigits = (len = 4) =>
  Array.from({ length: len }, () => crypto.randomInt(0, 10)).join('');

/** A phone number: digits with an optional leading +, plus spaces, dashes, dots or brackets; 6–15 digits. */
export const phoneSchema = z
  .string()
  .trim()
  .max(20, 'Enter a valid phone number')
  .regex(/^\+?[\d\s().-]+$/, 'Enter a valid phone number')
  .refine((v) => {
    const digits = v.replace(/\D/g, '').length;
    return digits >= 6 && digits <= 15;
  }, 'Enter a valid phone number');

export function validate<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const field = first?.path?.join('.');
    throw badRequest(field ? `${field}: ${first.message}` : first?.message || 'Invalid input', result.error.flatten());
  }
  return result.data;
}

export function pageParams(req: Request, defaultLimit = 20) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export const paged = <T>(data: T[], total: number, page: number, limit: number) => ({
  data,
  total,
  page,
  limit,
  pages: Math.max(1, Math.ceil(total / limit)),
});

export const qStr = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
export const qNum = (v: unknown) => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
export const qBool = (v: unknown) => v === '1' || v === 'true';

export function idParam(req: Request, name = 'id') {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`Invalid ${name}`);
  return n;
}

/** Minutes since midnight for "HH:mm". */
export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function isWithinHours(opensAt: string, closesAt: string, at = new Date()) {
  const now = at.getHours() * 60 + at.getMinutes();
  const open = toMinutes(opensAt);
  const close = toMinutes(closesAt);
  if (open === close) return true;
  if (open < close) return now >= open && now < close;
  return now >= open || now < close; // overnight
}

export const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Local midnight `n` calendar days before `from` (safe across daylight-saving changes). */
export const daysAgo = (n: number, from = new Date()) => new Date(from.getFullYear(), from.getMonth(), from.getDate() - n);
/** Local midnight `n` calendar days after `d`. */
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Last millisecond of the local day that contains `d`. */
export const endOfDay = (d = new Date()) => new Date(addDays(d, 1).getTime() - 1);
/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date). */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Parses a YYYY-MM-DD query value as local midnight. Returns undefined when missing or invalid. */
export function parseDay(v: unknown): Date | undefined {
  if (typeof v !== 'string' || !v.trim()) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getMonth() === Number(m[2]) - 1 ? d : undefined;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : startOfDay(d);
}
