import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/lib/types';

export interface DeliveryLocation {
  lat: number;
  lng: number;
  address: string;
  label?: string;
  /** Saved address id, when the location came from the address book. */
  addressId?: ID;
  zoneId: ID | null;
  zoneName?: string;
}

interface GeoState {
  location: DeliveryLocation | null;
  setLocation: (l: DeliveryLocation) => void;
  clear: () => void;
}

/** The customer's current delivery location (drives zone, nearby stores and delivery fees). */
export const useGeo = create<GeoState>()(
  persist(
    (set) => ({
      location: null,
      setLocation: (location) => set({ location }),
      clear: () => set({ location: null }),
    }),
    { name: 'martly-location', version: 1 },
  ),
);

/** Query params for location-aware endpoints (/home, /stores, /search …). */
export function geoParams() {
  const l = useGeo.getState().location;
  return l ? { lat: l.lat, lng: l.lng, zoneId: l.zoneId ?? undefined } : {};
}

/** Reactive version of geoParams() — use it in query keys so feeds refetch when the location changes. */
export function useGeoParams(): { lat?: number; lng?: number; zoneId?: number } {
  const l = useGeo((s) => s.location);
  return useMemo(() => (l ? { lat: l.lat, lng: l.lng, zoneId: l.zoneId ?? undefined } : {}), [l]);
}
