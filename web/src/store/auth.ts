import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DeliveryMan, PrivateStore, Session, User } from '@/lib/types';

interface AuthState {
  token: string | null;
  user: User | null;
  store: PrivateStore | null;
  deliveryMan: DeliveryMan | null;
  /** Save a fresh login (token + session) or refresh the session part only. */
  setSession: (session: Partial<Session> & { token?: string }) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      store: null,
      deliveryMan: null,
      setSession: (s) =>
        set((prev) => ({
          token: s.token ?? prev.token,
          user: s.user !== undefined ? s.user : prev.user,
          store: s.store !== undefined ? s.store : prev.store,
          deliveryMan: s.deliveryMan !== undefined ? s.deliveryMan : prev.deliveryMan,
        })),
      logout: () => set({ token: null, user: null, store: null, deliveryMan: null }),
    }),
    { name: 'martly-auth', version: 1 },
  ),
);

export const isLoggedIn = () => !!useAuth.getState().token;
