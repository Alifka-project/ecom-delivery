import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Category } from '@/lib/types';
import type { VendorOrdersPage } from './types';

/** Counts for every order group — the key contains 'orders' so RealtimeBridge refreshes it live. */
export function useOrderCounts() {
  return useQuery({
    queryKey: ['vendor', 'orders', 'counts'],
    queryFn: () => api.get<VendorOrdersPage>('/vendor/orders', { limit: 1 }),
    refetchInterval: 120_000,
    select: (d) => d.counts,
  });
}

/** Categories of the store's module (flat list, children have parentId), with this store's item counts. */
export function useVendorCategories() {
  return useQuery({
    queryKey: ['vendor', 'categories'],
    queryFn: () => api.get<Category[]>('/vendor/categories'),
    staleTime: 5 * 60_000,
  });
}

/** Category options with sub-categories indented under their parent. */
export function categoryOptions(cats: Category[] | undefined) {
  if (!cats) return [];
  const parents = cats.filter((c) => !c.parentId || !cats.some((p) => p.id === c.parentId));
  const out: Array<{ value: number; label: string }> = [];
  for (const p of parents) {
    out.push({ value: p.id, label: p.name });
    for (const ch of cats.filter((c) => c.parentId === p.id)) out.push({ value: ch.id, label: `— ${ch.name}` });
  }
  return out;
}
