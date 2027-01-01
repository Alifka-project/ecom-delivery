import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { api } from '@/lib/api';
import type { ModuleType } from '@/lib/types';
import type { AdminCategory, AdminModule, AdminZone } from './types';

// ---------------------------------------------------------------- URL state (tabs, filters, pagination)

/**
 * Reads/writes a group of query-string params. Values equal to their default are removed from the URL.
 * Changing any key other than `page` resets `page` (so filters always start on page 1).
 */
export function useUrlState<K extends string>(defaults: Record<K, string>) {
  const [sp, setSp] = useSearchParams();
  const key = sp.toString();
  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    for (const k of Object.keys(defaults) as K[]) out[k] = sp.get(k) ?? defaults[k];
    return out;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback(
    (patch: Partial<Record<K, string | number | null | undefined>>, opts?: { push?: boolean }) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, raw] of Object.entries(patch) as Array<[K, string | number | null | undefined]>) {
            const v = raw === null || raw === undefined ? '' : String(raw);
            if (v === '' || v === defaults[k]) next.delete(k);
            else next.set(k, v);
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: !opts?.push },
      );
    },
    [setSp], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return [values, set] as const;
}

// ---------------------------------------------------------------- shared admin lookups

export const MODULE_TYPE_LABEL: Record<ModuleType, string> = {
  grocery: 'Grocery',
  food: 'Food delivery',
  pharmacy: 'Pharmacy',
  ecommerce: 'Shop / e-commerce',
  parcel: 'Parcel delivery',
};

export const adminKeys = {
  modules: ['admin', 'modules'] as const,
  zones: ['admin', 'zones'] as const,
  categories: (moduleId?: number | null) => ['admin', 'categories', moduleId ?? 'all'] as const,
};

export function useAdminModules() {
  return useQuery({ queryKey: adminKeys.modules, queryFn: () => api.get<AdminModule[]>('/admin/modules'), staleTime: 60_000 });
}

export function useAdminZones() {
  return useQuery({ queryKey: adminKeys.zones, queryFn: () => api.get<AdminZone[]>('/admin/zones'), staleTime: 60_000 });
}

export function useAdminCategories(moduleId?: number | null, enabled = true) {
  return useQuery({
    queryKey: adminKeys.categories(moduleId),
    queryFn: () => api.get<AdminCategory[]>('/admin/categories', { moduleId: moduleId || undefined }),
    enabled,
    staleTime: 60_000,
  });
}

/** Categories as select options, children indented under their parent. */
export function categoryOptions(cats: AdminCategory[] | undefined) {
  if (!cats) return [];
  const parents = cats.filter((c) => !c.parentId);
  const out: Array<{ value: number; label: string }> = [];
  for (const p of parents) {
    out.push({ value: p.id, label: p.name });
    for (const c of cats.filter((x) => x.parentId === p.id)) out.push({ value: c.id, label: `   ↳ ${c.name}` });
  }
  // orphans (parent in another module / missing)
  for (const c of cats) if (c.parentId && !parents.some((p) => p.id === c.parentId)) out.push({ value: c.id, label: c.name });
  return out;
}

/** Refreshes the public /config payload (modules, zones, parcel types) used across the app. */
export const refreshConfig = (qc: QueryClient) => qc.invalidateQueries({ queryKey: ['config'] });

// ---------------------------------------------------------------- form helpers

/** "" → null, otherwise a finite number (NaN → null). */
export function numOrNull(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const toNum = (v: string | number | null | undefined, fallback = 0) => numOrNull(v) ?? fallback;

/** Number → input string ("" for null/undefined). */
export const str = (v: number | string | null | undefined) => (v === null || v === undefined ? '' : String(v));

export const toDateInput = (d?: string | Date | null) => (d ? dayjs(d).format('YYYY-MM-DD') : '');
export const toDateTimeInput = (d?: string | Date | null) => (d ? dayjs(d).format('YYYY-MM-DDTHH:mm') : '');
/** Local date input → ISO at the start (or end) of that day. */
export const fromDateInput = (v: string, endOfDay = false) => {
  const d = dayjs(v);
  return (endOfDay ? d.endOf('day') : d.startOf('day')).toISOString();
};
export const fromDateTimeInput = (v: string) => new Date(v).toISOString();

export type Timing = 'running' | 'upcoming' | 'ended';
export function timing(startAt: string, endAt: string, now = Date.now()): Timing {
  if (new Date(startAt).getTime() > now) return 'upcoming';
  if (new Date(endAt).getTime() < now) return 'ended';
  return 'running';
}
