import { toast } from 'sonner';
import { confirm } from '@/components/ui';
import { api } from '@/lib/api';
import type { ID, Item, Order } from '@/lib/types';
import { qtyInCart, useCart, type AddOptions, type CartStore } from '@/store/cart';
import { useUI } from '@/store/ui';

/** The store snapshot the cart keeps (taken from the item's embedded store). */
export function cartStoreFrom(item: Item): CartStore | null {
  const s = item.store;
  if (!s) return null;
  return { id: s.id, name: s.name, slug: s.slug, logo: s.logo, moduleId: s.moduleId, minimumOrder: s.minimumOrder ?? 0, freeDelivery: s.freeDelivery };
}

export const hasOptions = (item: Item) => item.variations.length > 0 || item.addons.length > 0;

/** Largest quantity of this item a customer may hold in the cart (stock and per-order limits). */
export function maxQtyFor(item: Pick<Item, 'stock' | 'maxOrderQty'>) {
  const limits = [item.stock, item.maxOrderQty].filter((n): n is number => typeof n === 'number' && n > 0);
  return limits.length ? Math.min(...limits) : null;
}

/**
 * Adds an item to its module's cart. Handles stock/limit checks and the
 * "your cart holds another store's items" conflict. Resolves to true when added.
 */
export async function addItemToCart(item: Item, opts: AddOptions = {}): Promise<boolean> {
  const store = cartStoreFrom(item);
  if (!store) {
    toast.error('This item is not available right now');
    return false;
  }
  if (item.stock === 0) {
    toast.error(`${item.name} is out of stock`);
    return false;
  }
  const quantity = opts.quantity || 1;
  const state = useCart.getState();
  const current = state.carts[store.moduleId];
  const sameStore = !current || current.store.id === store.id;
  const already = sameStore ? qtyInCart(current, item.id) : 0;
  const max = maxQtyFor(item);
  if (max !== null && already + quantity > max) {
    toast.error(item.stock === max ? `Only ${max} left in stock` : `You can order at most ${max} of this item`);
    return false;
  }

  if (state.add(item, store, opts) === 'conflict') {
    const ok = await confirm({
      title: 'Start a new cart?',
      message: `Your cart has items from ${current!.store.name}. Adding this item from ${store.name} will clear your current cart.`,
      confirmText: 'Start new cart',
      cancelText: 'Keep current cart',
    });
    if (!ok) return false;
    useCart.getState().replace(item, store, opts);
  }
  toast.success(`${item.name} added to cart`, { action: { label: 'View cart', onClick: () => useUI.getState().openCart() } });
  return true;
}

/** "+" button behaviour: open the options sheet when the item has variations / add-ons, otherwise add directly. */
export function startAddToCart(item: Item) {
  if (hasOptions(item)) useUI.getState().openOptions(item);
  else void addItemToCart(item);
}

/**
 * "Order again": puts the items of a past order back in its store's cart at today's prices.
 * Lines whose item is gone, unavailable or whose options no longer exist are skipped.
 * Resolves to the number of lines added, or null when the customer kept their current cart.
 */
export async function reorderToCart(order: Pick<Order, 'items'>): Promise<{ added: number; skipped: string[]; moduleId?: ID } | null> {
  const lines = order.items ?? [];
  const ids = [...new Set(lines.map((l) => l.itemId).filter((id): id is ID => id !== null && id !== undefined))];
  const items = new Map<ID, Item>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        items.set(id, await api.get<Item>(`/items/${id}`));
      } catch {
        // removed from the catalog
      }
    }),
  );

  const skipped: string[] = [];
  const toAdd: Array<{ item: Item; opts: AddOptions }> = [];
  for (const l of lines) {
    const item = l.itemId !== null ? items.get(l.itemId) : undefined;
    if (!item || !item.status || item.stock === 0 || !item.store) {
      skipped.push(l.name);
      continue;
    }
    const variation: NonNullable<AddOptions['variation']> = [];
    const addons: Item['addons'] = [];
    let ok = true;
    for (const v of l.variation) {
      const opt = item.variations.find((g) => g.name === v.name)?.options.find((o) => o.label === v.option);
      if (!opt) ok = false;
      else variation.push({ name: v.name, option: opt.label, price: opt.price });
    }
    for (const a of l.addons) {
      const cur = item.addons.find((x) => x.name === a.name);
      if (!cur) ok = false;
      else addons.push(cur);
    }
    if (!ok) {
      skipped.push(l.name);
      continue;
    }
    const max = maxQtyFor(item);
    toAdd.push({ item, opts: { quantity: max !== null ? Math.min(l.quantity, max) : l.quantity, variation, addons } });
  }
  if (!toAdd.length) return { added: 0, skipped };

  const store = cartStoreFrom(toAdd[0].item)!;
  const current = useCart.getState().carts[store.moduleId];
  let start = 0;
  if (current?.lines.length && current.store.id !== store.id) {
    const ok = await confirm({
      title: 'Start a new cart?',
      message: `Your cart has items from ${current.store.name}. Ordering again from ${store.name} will clear it.`,
      confirmText: 'Start new cart',
      cancelText: 'Keep current cart',
    });
    if (!ok) return null;
    useCart.getState().replace(toAdd[0].item, store, toAdd[0].opts);
    start = 1;
  }
  for (const { item, opts } of toAdd.slice(start)) useCart.getState().add(item, store, opts);
  return { added: toAdd.length, skipped, moduleId: store.moduleId };
}
