import { ApiError } from '@/lib/api';

export type FieldErrors = Record<string, string>;

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The API prefixes validation messages with the field path ("account.phone: Enter a valid phone number"). */
const PATH_PREFIX = /^([\w.]+): (.+)$/;

/** User-facing error text without the field-path prefix. */
export function cleanErrorMessage(e: unknown, fallback = 'Something went wrong. Please try again.') {
  const msg = e instanceof Error && e.message ? e.message : fallback;
  const m = PATH_PREFIX.exec(msg);
  return capitalize(m ? m[2] : msg);
}

/**
 * Maps a failed request onto form fields:
 * - zod issues (`details.fieldErrors` for flat bodies, and the "path: message" prefix for nested ones)
 * - well-known messages without a path, e.g. `[/email/i, 'email']` for "This email is already registered".
 */
export function apiFieldErrors(e: unknown, match: Array<[RegExp, string]> = []): FieldErrors {
  const out: FieldErrors = {};
  if (!(e instanceof ApiError)) return out;
  const details = e.details as { fieldErrors?: Record<string, string[] | undefined> } | null | undefined;
  for (const [k, v] of Object.entries(details?.fieldErrors ?? {})) if (v?.[0]) out[k] = capitalize(v[0]);
  const m = PATH_PREFIX.exec(e.message);
  if (m) out[m[1]] = capitalize(m[2]);
  else for (const [re, key] of match) if (re.test(e.message) && !out[key]) out[key] = capitalize(e.message);
  return out;
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Scrolls the first invalid field (by element id) into view. */
export function focusFirstError(errors: FieldErrors, order: string[]) {
  const key = order.find((k) => errors[k]) ?? Object.keys(errors)[0];
  if (!key) return;
  const el = document.getElementById(key.replace(/\./g, '-'));
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true });
}

/** Element id for a dotted field key ("store.name" → "store-name"). */
export const fieldId = (key: string) => key.replace(/\./g, '-');
