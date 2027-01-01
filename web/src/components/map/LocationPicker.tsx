import { useEffect, useMemo, useRef, useState } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import { AlertTriangle, Crosshair, Loader2, MapPin, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAppConfig } from '@/hooks/useConfig';
import { useDebounce } from '@/hooks/useUtils';
import { cn } from '@/lib/cn';
import { currentPosition, findZone, reverseGeocode, searchPlaces, zonesBBox, type LatLng, type Place } from '@/lib/geo';
import type { LatLngTuple, ZoneLite } from '@/lib/types';
import { inputClass } from '@/components/ui';
import { InvalidateSize, MapView, ZonePolygons } from './MapView';

export interface PickedLocation extends LatLng {
  address: string;
  zone: ZoneLite | null;
}

function CenterWatcher({ onMove }: { onMove: (p: LatLng) => void }) {
  useMapEvents({
    moveend: (e) => {
      const c = e.target.getCenter();
      onMove({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) });
    },
  });
  return null;
}

/**
 * Centre-pin behaviour: zoom around the pin (never the cursor), so zooming can't move the picked spot,
 * and wheel-zoom only after the map is clicked, so scrolling the page past the map doesn't zoom it.
 */
function PinFriendlyZoom() {
  const map = useMap();
  useEffect(() => {
    Object.assign(map.options, { scrollWheelZoom: 'center', doubleClickZoom: 'center', touchZoom: 'center' });
    map.scrollWheelZoom.disable();
    const enable = () => map.scrollWheelZoom.enable();
    const disable = () => map.scrollWheelZoom.disable();
    map.on('focus click', enable);
    map.on('blur mouseout', disable);
    return () => {
      map.off('focus click', enable);
      map.off('blur mouseout', disable);
    };
  }, [map]);
  return null;
}

function FlyTo({ target }: { target: (LatLng & { n: number }) | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [target?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/**
 * Drag the map under a fixed centre pin, search an address, or use GPS.
 * Calls onChange with coordinates, a readable address and the service zone (null = outside service area).
 */
export function LocationPicker({
  value,
  onChange,
  className,
  mapClassName = 'h-72',
  showZones = true,
  autoLocate = false,
}: {
  value?: LatLng | null;
  onChange: (loc: PickedLocation) => void;
  className?: string;
  mapClassName?: string;
  showZones?: boolean;
  autoLocate?: boolean;
}) {
  const { zones } = useAppConfig();
  const initial: LatLngTuple = value ? [value.lat, value.lng] : zones[0]?.center || [40.7549, -73.984];
  const [center, setCenter] = useState<LatLng>({ lat: initial[0], lng: initial[1] });
  const [address, setAddress] = useState('');
  const [resolving, setResolving] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const area = useMemo(() => zonesBBox(zones), [zones]);
  const [fly, setFly] = useState<(LatLng & { n: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const debounced = useDebounce(query, 350);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const zone = findZone(zones, center.lat, center.lng) || null;

  // reverse geocode the pin
  useEffect(() => {
    let alive = true;
    setResolving(true);
    const t = setTimeout(async () => {
      const a = await reverseGeocode(center.lat, center.lng);
      if (!alive) return;
      setAddress(a);
      setResolving(false);
      onChangeRef.current({ ...center, address: a, zone: findZone(zones, center.lat, center.lng) || null });
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [center.lat, center.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    if (debounced.trim().length < 3) {
      setResults([]);
      setNoResults(false);
      return;
    }
    setSearching(true);
    searchPlaces(debounced, center, area)
      .then((r) => {
        if (!alive) return;
        setResults(r);
        setNoResults(r.length === 0);
      })
      .catch(() => alive && setResults([]))
      .finally(() => alive && setSearching(false));
    return () => {
      alive = false;
    };
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = async () => {
    setLocating(true);
    try {
      const p = await currentPosition();
      setFly({ ...p, n: Date.now() });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not get your location');
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    if (autoLocate && !value) void locate();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cn('space-y-3', className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search street, building or area" className={cn(inputClass, 'pl-10 pr-10')} />
        {searching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
        {noResults && !searching && query.trim().length >= 3 && (
          <div className="absolute inset-x-0 top-full z-[1200] mt-1.5 rounded-2xl border border-line bg-white px-4 py-3 text-sm text-muted shadow-lift">
            No matching places in our delivery area. Try a street name, or move the map to your spot.
          </div>
        )}
        {results.length > 0 && (
          <div className="absolute inset-x-0 top-full z-[1200] mt-1.5 overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
            {results.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setFly({ lat: r.lat, lng: r.lng, n: Date.now() });
                  setResults([]);
                  setNoResults(false);
                  setQuery('');
                }}
                className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{r.label}</span>
                  <span className="block truncate text-xs text-muted">{r.secondary}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <MapView center={initial} zoom={15} className={mapClassName}>
          <InvalidateSize />
          {showZones && <ZonePolygons zones={zones} highlightId={zone?.id} />}
          <CenterWatcher onMove={setCenter} />
          <PinFriendlyZoom />
          <FlyTo target={fly} />
        </MapView>
        {/* fixed centre pin */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full">
          <div className="flex flex-col items-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-700/40 ring-4 ring-white">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="h-3 w-0.5 bg-brand-700" />
          </div>
        </div>
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[499] h-2 w-4 -translate-x-1/2 rounded-full bg-slate-900/30 blur-[1px]" />
        <button
          type="button"
          onClick={locate}
          className="absolute bottom-3 right-3 z-[500] inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-ink shadow-lift hover:bg-slate-50"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4 text-brand-600" />}
          Use my location
        </button>
      </div>

      <div className={cn('flex items-start gap-3 rounded-2xl border p-3.5', zone ? 'border-line bg-white' : 'border-amber-200 bg-amber-50')}>
        {zone ? <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-ink">{resolving ? 'Finding address…' : address || 'Move the map to set the pin'}</p>
          <p className={cn('mt-0.5 text-xs', zone ? 'text-muted' : 'font-medium text-amber-700')}>
            {zone ? `Delivery zone: ${zone.name}` : 'This spot is outside our delivery zones. Move the pin into a highlighted area.'}
          </p>
        </div>
      </div>
    </div>
  );
}
