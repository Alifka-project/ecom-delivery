import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Crosshair, Loader2, Map as MapIcon, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currentPosition, findZone, reverseGeocode } from '@/lib/geo';
import type { Address } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { useGeo, type DeliveryLocation } from '@/store/geo';
import { useUI } from '@/store/ui';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button, Modal, Skeleton } from '@/components/ui';
import { AddressFormModal } from './AddressFormModal';

export const addressToLocation = (a: Address): DeliveryLocation => ({
  lat: a.lat,
  lng: a.lng,
  address: a.address,
  label: a.label,
  addressId: a.id,
  zoneId: a.zoneId,
  zoneName: a.zone?.name,
});

/** First line of an address ("350 5th Ave, New York, NY" → "350 5th Ave"). */
export const shortAddress = (a?: string | null) => (a ? a.split(',')[0].trim() : '');

export function useAddresses() {
  const token = useAuth((s) => s.token);
  return useQuery({ queryKey: ['addresses', token], queryFn: () => api.get<Address[]>('/customer/addresses'), enabled: !!token });
}

/**
 * A signed-in customer with no delivery location yet (new device, cleared storage) starts from
 * their default saved address instead of being asked again. A location they picked is never replaced.
 */
export function useDefaultAddressLocation() {
  const addresses = useAddresses();
  const hasLocation = useGeo((s) => !!s.location);
  useEffect(() => {
    const list = addresses.data;
    if (hasLocation || !list?.length) return;
    useGeo.getState().setLocation(addressToLocation(list.find((a) => a.isDefault) ?? list[0]));
  }, [hasLocation, addresses.data]);
}

/** Mounted once by the storefront layout. */
export function LocationModalHost() {
  const open = useUI((s) => s.locationOpen);
  const close = useUI((s) => s.closeLocation);
  if (!open) return null;
  return <LocationModal onClose={close} />;
}

function LocationModal({ onClose }: { onClose: () => void }) {
  const token = useAuth((s) => s.token);
  const { zones } = useAppConfig();
  const { location, setLocation } = useGeo();
  const [mode, setMode] = useState<'list' | 'map'>(token ? 'list' : 'map');
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [adding, setAdding] = useState(false);
  const [locating, setLocating] = useState(false);
  const addresses = useAddresses();

  const choose = (l: DeliveryLocation) => {
    setLocation(l);
    if (l.zoneId) toast.success(`Delivering to ${l.label && l.label !== 'Pinned location' ? l.label : shortAddress(l.address)}`);
    else toast.warning("We don't deliver to this location yet — you can still browse every store.");
    onClose();
  };

  const useGps = async () => {
    setLocating(true);
    try {
      const p = await currentPosition();
      const address = await reverseGeocode(p.lat, p.lng);
      const z = findZone(zones, p.lat, p.lng);
      choose({ ...p, address: address || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, label: 'Current location', zoneId: z?.id ?? null, zoneName: z?.name });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not get your location');
    } finally {
      setLocating(false);
    }
  };

  if (adding) {
    return (
      <AddressFormModal
        open
        onClose={() => setAdding(false)}
        initial={location}
        onSaved={(a) => choose(addressToLocation(a))}
      />
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      size={mode === 'map' ? 'lg' : 'md'}
      title="Where should we deliver?"
      description={mode === 'map' ? 'Move the map so the pin marks your delivery spot.' : 'Choose a saved address or set a new location.'}
      footer={
        mode === 'map' ? (
          <>
            {token && (
              <Button variant="ghost" onClick={() => setMode('list')}>
                Back
              </Button>
            )}
            <Button
              disabled={!picked}
              onClick={() =>
                picked &&
                choose({ lat: picked.lat, lng: picked.lng, address: picked.address || 'Pinned location', label: 'Pinned location', zoneId: picked.zone?.id ?? null, zoneName: picked.zone?.name })
              }
            >
              Confirm location
            </Button>
          </>
        ) : undefined
      }
    >
      {mode === 'map' ? (
        <LocationPicker value={location} onChange={setPicked} mapClassName="h-64 sm:h-80" autoLocate={!location} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={useGps} disabled={locating} className="flex items-center gap-2.5 rounded-2xl border border-line bg-white p-3 text-left text-sm font-semibold transition hover:border-brand-300 hover:bg-brand-50/40">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
              </span>
              Use current location
            </button>
            <button onClick={() => setMode('map')} className="flex items-center gap-2.5 rounded-2xl border border-line bg-white p-3 text-left text-sm font-semibold transition hover:border-brand-300 hover:bg-brand-50/40">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <MapIcon className="h-4 w-4" />
              </span>
              Pick on the map
            </button>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">Saved addresses</h3>
              <Button size="xs" variant="soft" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAdding(true)}>
                Add new
              </Button>
            </div>
            {addresses.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
            ) : !addresses.data?.length ? (
              <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No saved addresses yet. Add one for faster checkout.</p>
            ) : (
              <div className="space-y-2">
                {addresses.data.map((a) => {
                  const active = location?.addressId === a.id;
                  return (
                    <button
                      key={a.id}
                      onClick={() => choose(addressToLocation(a))}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition',
                        active ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/10' : 'border-line hover:border-slate-300',
                      )}
                    >
                      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500')}>
                        <MapPin className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-bold text-ink">
                          {a.label}
                          {a.isDefault && <span className="rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-semibold text-slate-500">Default</span>}
                        </span>
                        <span className="block truncate text-xs text-muted">{a.address}</span>
                        {!a.zoneId && <span className="mt-0.5 block text-[11px] font-medium text-amber-700">Outside delivery area</span>}
                      </span>
                      {active && <Check className="mt-1 h-4 w-4 shrink-0 text-brand-600" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
