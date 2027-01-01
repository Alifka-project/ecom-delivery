import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Addon, ID, Item } from '@/lib/types';

export interface CartLine {
  key: string;
  itemId: ID;
  name: string;
  image: string | null;
  basePrice: number;
  unitPrice: number; // base + variations + add-ons
  unitDiscount: number;
  quantity: number;
  variation: Array<{ name: string; option: string; price: number }>;
  addons: Addon[];
  unit: string | null;
  stock: number | null;
  maxOrderQty: number | null;
  requiresPrescription: boolean;
  veg: boolean;
}

export interface CartStore {
  id: ID;
  name: string;
  slug: string;
  logo: string | null;
  moduleId: ID;
  minimumOrder: number;
  freeDelivery: boolean;
}

export interface Cart {
  moduleId: ID;
  store: CartStore;
  lines: CartLine[];
  updatedAt: number;
}

export interface AddOptions {
  quantity?: number;
  variation?: Array<{ name: string; option: string; price: number }>;
  addons?: Addon[];
}

const lineKey = (itemId: ID, variation: AddOptions['variation'] = [], addons: Addon[] = []) =>
  [itemId, ...variation.map((v) => `${v.name}:${v.option}`).sort(), ...addons.map((a) => `+${a.name}`).sort()].join('|');

/** Mirrors the server: item discounts apply to base price + variations; add-ons are never discounted. */
export function computeUnit(item: Pick<Item, 'price' | 'discount' | 'discountType' | 'campaign'>, opts: AddOptions) {
  const variationTotal = (opts.variation || []).reduce((s, v) => s + (Number(v.price) || 0), 0);
  const addonTotal = (opts.addons || []).reduce((s, a) => s + (Number(a.price) || 0), 0);
  const discountable = item.price + variationTotal;
  let d = item.discountType === 'percent' ? (discountable * item.discount) / 100 : Math.min(item.discount, discountable);
  if (item.campaign) d = Math.max(d, (discountable * item.campaign.discount) / 100);
  const r = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  return { unitPrice: r(discountable + addonTotal), unitDiscount: r(Math.max(0, d)) };
}

interface CartState {
  carts: Record<string, Cart>;
  /** Adds an item. Returns 'conflict' when the module cart holds another store's items (call replace to switch). */
  add: (item: Item, store: CartStore, opts?: AddOptions) => 'added' | 'conflict';
  replace: (item: Item, store: CartStore, opts?: AddOptions) => void;
  setQty: (moduleId: ID, key: string, quantity: number) => void;
  remove: (moduleId: ID, key: string) => void;
  clear: (moduleId: ID) => void;
}

function buildLine(item: Item, opts: AddOptions): CartLine {
  const { unitPrice, unitDiscount } = computeUnit(item, opts);
  return {
    key: lineKey(item.id, opts.variation, opts.addons),
    itemId: item.id,
    name: item.name,
    image: item.image,
    basePrice: item.price,
    unitPrice,
    unitDiscount,
    quantity: opts.quantity || 1,
    variation: opts.variation || [],
    addons: opts.addons || [],
    unit: item.unit,
    stock: item.stock,
    maxOrderQty: item.maxOrderQty,
    requiresPrescription: item.requiresPrescription,
    veg: item.veg,
  };
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      carts: {},
      add: (item, store, opts = {}) => {
        const cart = get().carts[store.moduleId];
        if (cart && cart.store.id !== store.id && cart.lines.length) return 'conflict';
        const line = buildLine(item, opts);
        const lines = cart && cart.store.id === store.id ? [...cart.lines] : [];
        const existing = lines.find((l) => l.key === line.key);
        if (existing) existing.quantity += line.quantity;
        else lines.push(line);
        set((s) => ({ carts: { ...s.carts, [store.moduleId]: { moduleId: store.moduleId, store, lines, updatedAt: Date.now() } } }));
        return 'added';
      },
      replace: (item, store, opts = {}) => {
        const line = buildLine(item, opts);
        set((s) => ({ carts: { ...s.carts, [store.moduleId]: { moduleId: store.moduleId, store, lines: [line], updatedAt: Date.now() } } }));
      },
      setQty: (moduleId, key, quantity) =>
        set((s) => {
          const cart = s.carts[moduleId];
          if (!cart) return s;
          const lines = quantity <= 0 ? cart.lines.filter((l) => l.key !== key) : cart.lines.map((l) => (l.key === key ? { ...l, quantity } : l));
          const carts = { ...s.carts };
          if (lines.length) carts[moduleId] = { ...cart, lines, updatedAt: Date.now() };
          else delete carts[moduleId];
          return { carts };
        }),
      remove: (moduleId, key) => get().setQty(moduleId, key, 0),
      clear: (moduleId) =>
        set((s) => {
          const carts = { ...s.carts };
          delete carts[moduleId];
          return { carts };
        }),
    }),
    { name: 'martly-cart', version: 1 },
  ),
);

export const cartCount = (cart?: Cart | null) => (cart ? cart.lines.reduce((s, l) => s + l.quantity, 0) : 0);
export const cartSubtotal = (cart?: Cart | null) =>
  cart ? Math.round(cart.lines.reduce((s, l) => s + (l.unitPrice - l.unitDiscount) * l.quantity, 0) * 100) / 100 : 0;
export const allCarts = (carts: Record<string, Cart>) => Object.values(carts).filter((c) => c.lines.length);

/** Quantity of an item already in the cart (all variations). */
export const qtyInCart = (cart: Cart | undefined, itemId: ID) => (cart ? cart.lines.filter((l) => l.itemId === itemId).reduce((s, l) => s + l.quantity, 0) : 0);

export const toOrderLines = (cart: Cart) =>
  cart.lines.map((l) => ({
    itemId: l.itemId,
    quantity: l.quantity,
    variation: l.variation.map((v) => ({ name: v.name, option: v.option })),
    addons: l.addons.map((a) => a.name),
  }));
