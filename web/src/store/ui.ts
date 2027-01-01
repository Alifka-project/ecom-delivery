import { create } from 'zustand';
import type { Item } from '@/lib/types';

/** Storefront UI state shared across pages: the cart drawer, the location chooser and the item-options sheet. */
interface UIState {
  cartOpen: boolean;
  locationOpen: boolean;
  optionsItem: Item | null;
  /** Module the shopper is browsing (drives search scope and the highlighted module tab). */
  currentModuleId: number | null;
  setCurrentModule: (id: number | null) => void;
  openCart: () => void;
  closeCart: () => void;
  openLocation: () => void;
  closeLocation: () => void;
  openOptions: (item: Item) => void;
  closeOptions: () => void;
}

export const useUI = create<UIState>()((set) => ({
  cartOpen: false,
  locationOpen: false,
  optionsItem: null,
  currentModuleId: null,
  setCurrentModule: (currentModuleId) => set((s) => (s.currentModuleId === currentModuleId ? s : { currentModuleId })),
  openCart: () => set({ cartOpen: true }),
  closeCart: () => set({ cartOpen: false }),
  openLocation: () => set({ locationOpen: true }),
  closeLocation: () => set({ locationOpen: false }),
  openOptions: (item) => set({ optionsItem: item }),
  closeOptions: () => set({ optionsItem: null }),
}));
