import type { Request, RequestHandler } from 'express';
import { HttpError } from './errors.js';

/**
 * Fixed-window counter kept in memory. Good enough for a single API process;
 * put a shared store (e.g. Redis) behind it when running several instances.
 */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  const sweep = (now: number) => {
    if (hits.size < 5000) return;
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  };
  const current = (key: string, now: number) => {
    const h = hits.get(key);
    return h && h.reset > now ? h : null;
  };
  return {
    /** Counts one attempt. Returns the seconds to wait when the limit is exceeded, otherwise 0. */
    hit(key: string): number {
      const now = Date.now();
      sweep(now);
      let h = current(key, now);
      if (!h) {
        h = { count: 0, reset: now + windowMs };
        hits.set(key, h);
      }
      h.count += 1;
      return h.count > max ? Math.ceil((h.reset - now) / 1000) : 0;
    },
    /** Seconds to wait if the key is already over the limit (does not count an attempt). */
    blockedFor(key: string): number {
      const now = Date.now();
      const h = current(key, now);
      return h && h.count >= max ? Math.ceil((h.reset - now) / 1000) : 0;
    },
    clear(key: string) {
      hits.delete(key);
    },
  };
}

export const tooManyRequests = (seconds: number, what = 'attempts') =>
  new HttpError(429, `Too many ${what}. Please try again in ${seconds < 90 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`}.`, 'rate_limited');

/** Express middleware limiting requests per client IP (plus an optional extra key). */
export function rateLimit(opts: { max: number; windowMs: number; what?: string; key?: (req: Request) => string }): RequestHandler {
  const limiter = createLimiter(opts.max, opts.windowMs);
  return (req, res, next) => {
    const key = `${req.ip ?? 'unknown'}|${opts.key ? opts.key(req) : ''}`;
    const wait = limiter.hit(key);
    if (wait) {
      res.setHeader('Retry-After', String(wait));
      return next(tooManyRequests(wait, opts.what));
    }
    next();
  };
}
