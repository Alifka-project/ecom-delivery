import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { Item, Store } from '@/lib/types';
import { loginPath } from '@/routes/guards';
import { useAuth } from '@/store/auth';

export interface WishlistData {
  items: Item[];
  stores: Store[];
  itemIds: number[];
  storeIds: number[];
}

const flip = (ids: number[], id?: number) => (id === undefined ? ids : ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** Saved items & stores of the signed-in customer, with an optimistic toggle (sends guests to sign in). */
export function useWishlist() {
  const token = useAuth((s) => s.token);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const loc = useLocation();
  const key = ['wishlist', token];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<WishlistData>('/customer/wishlist'), enabled: !!token, staleTime: 5 * 60_000 });

  const toggle = async (target: { itemId?: number; storeId?: number }) => {
    if (!token) {
      toast('Sign in to save your favourites');
      navigate(loginPath(loc.pathname + loc.search));
      return;
    }
    qc.setQueryData<WishlistData>(key, (d) => (d ? { ...d, itemIds: flip(d.itemIds, target.itemId), storeIds: flip(d.storeIds, target.storeId) } : d));
    try {
      const r = await api.post<{ saved: boolean }>('/customer/wishlist/toggle', target);
      toast.success(r.saved ? 'Saved to your favourites' : 'Removed from favourites');
    } catch (e) {
      toast.error(errorMessage(e));
    }
    qc.invalidateQueries({ queryKey: ['wishlist'] });
  };

  return {
    query: q,
    data: q.data,
    hasItem: (id: number) => !!q.data?.itemIds.includes(id),
    hasStore: (id: number) => !!q.data?.storeIds.includes(id),
    toggle,
  };
}
