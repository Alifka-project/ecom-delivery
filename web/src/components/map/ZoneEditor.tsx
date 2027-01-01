import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Marker, Polygon, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { Eraser, Loader2, MapPin, Maximize2, MousePointerClick, Search, TriangleAlert, Undo2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { searchPlaces, type Place } from '@/lib/geo';
import type { LatLngTuple } from '@/lib/types';
import { useDebounce } from '@/hooks/useUtils';
import { Button, inputClass } from '@/components/ui';
import { InvalidateSize, MapView, mapIcons } from './MapView';

export interface ZoneEditorShape {
  id: number;
  name: string;
  polygon: LatLngTuple[];
}

export interface ZoneEditorProps {
  /** Polygon vertices as [lat, lng]. */
  value: LatLngTuple[];
  onChange: (points: LatLngTuple[]) => void;
  /** Other zones, drawn faintly for reference. */
  others?: ZoneEditorShape[];
  /** Map center used when there is nothing to fit to. */
  center?: LatLngTuple;
  /** Height of the map, e.g. "h-[440px]". */
  mapClassName?: string;
  className?: string;
  disabled?: boolean;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

// Cached icons keep marker identity stable between renders (no icon swaps mid-drag).
const vertexIcons = new Map<number, L.DivIcon>();
const vertexIcon = (n: number) => {
  let icon = vertexIcons.get(n);
  if (!icon) {
    icon = mapIcons.vertex(n);
    vertexIcons.set(n, icon);
  }
  return icon;
};
const midpointIcon = L.divIcon({
  className: '',
  html: '<span style="display:block;width:12px;height:12px;border-radius:9999px;background:#fff;border:2px solid #059669;opacity:.9;box-shadow:0 1px 4px rgba(15,23,42,.3)"></span>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

/** Approximate polygon area in km² (equirectangular projection — fine for city-sized zones). */
export function polygonAreaKm2(points: LatLngTuple[]) {
  if (points.length < 3) return 0;
  const R = 6371;
  const lat0 = ((points.reduce((s, p) => s + p[0], 0) / points.length) * Math.PI) / 180;
  const xy = points.map(([lat, lng]) => [((R * lng * Math.PI) / 180) * Math.cos(lat0), (R * lat * Math.PI) / 180]);
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function segmentsCross(a: LatLngTuple, b: LatLngTuple, c: LatLngTuple, d: LatLngTuple) {
  const o = (p: LatLngTuple, q: LatLngTuple, r: LatLngTuple) => (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when two non-adjacent edges of the closed polygon cross each other. */
export function polygonSelfIntersects(points: LatLngTuple[]) {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // these edges share vertex 0
      if (segmentsCross(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return true;
    }
  }
  return false;
}

function MapSetup({ mapRef, disabled, onAdd }: { mapRef: { current: L.Map | null }; disabled?: boolean; onAdd: (p: LatLngTuple) => void }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    map.doubleClickZoom.disable();
    return () => {
      map.doubleClickZoom.enable();
    };
  }, [map, mapRef]);
  useEffect(() => {
    const el = map.getContainer();
    el.style.cursor = disabled ? '' : 'crosshair';
    return () => {
      el.style.cursor = '';
    };
  }, [map, disabled]);
  useMapEvents({
    click(e) {
      if (!disabled) onAdd([round6(e.latlng.lat), round6(e.latlng.lng)]);
    },
  });
  return null;
}

function fitMap(map: L.Map | null, pts: LatLngTuple[]) {
  if (!map || !pts.length) return;
  if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), 14));
  else map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
}

function PlaceSearch({ onPick, near, className }: { onPick: (p: Place) => void; near?: { lat: number; lng: number } | null; className?: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const debounced = useDebounce(q, 350);
  useEffect(() => {
    let alive = true;
    if (debounced.trim().length < 3) {
      setResults([]);
      return;
    }
    setBusy(true);
    searchPlaces(debounced, near)
      .then((r) => alive && setResults(r))
      .catch(() => alive && setResults([]))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (results[0]) {
              onPick(results[0]);
              setResults([]);
              setQ('');
            }
          }
        }}
        placeholder="Jump to a city or area"
        className={cn(inputClass, 'h-10 pl-10 pr-9')}
      />
      {busy && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
      {results.length > 0 && (
        <div className="absolute inset-x-0 top-full z-[1200] mt-1.5 overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                onPick(r);
                setResults([]);
                setQ('');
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
  );
}

/**
 * Polygon drawing tool for delivery zones.
 * Click the map to add vertices, drag the numbered handles to adjust, click a midpoint to insert a vertex,
 * double-click / right-click a vertex to remove it. Undo walks back through every edit.
 */
export function ZoneEditor({ value, onChange, others = [], center, mapClassName = 'h-[440px]', className, disabled }: ZoneEditorProps) {
  const mapRef = useRef<L.Map | null>(null);
  const history = useRef<LatLngTuple[][]>([]);
  const valueRef = useRef(value);
  valueRef.current = value;
  const [, setTick] = useState(0); // re-render after history changes (undo button state)

  const commit = (next: LatLngTuple[], record = true) => {
    if (record) {
      history.current.push(valueRef.current);
      if (history.current.length > 100) history.current.shift();
      setTick((t) => t + 1);
    }
    onChange(next);
  };

  const add = (p: LatLngTuple) => commit([...valueRef.current, p]);
  const insertAt = (index: number, p: LatLngTuple) => {
    const next = [...valueRef.current];
    next.splice(index, 0, p);
    commit(next);
  };
  const removeAt = (index: number) => {
    if (disabled) return;
    commit(valueRef.current.filter((_, i) => i !== index));
  };
  const moveTo = (index: number, p: LatLngTuple) => {
    const next = valueRef.current.map((q, i) => (i === index ? p : q));
    commit(next, false);
  };
  const undo = () => {
    const prev = history.current.pop();
    setTick((t) => t + 1);
    if (prev) onChange(prev);
  };
  const clear = () => {
    if (!valueRef.current.length) return;
    commit([]);
  };

  const othersPoints = useMemo(() => others.flatMap((z) => z.polygon), [others]);
  const initialCenter: LatLngTuple = value[0] || center || (others[0]?.polygon[0] as LatLngTuple | undefined) || [40.7549, -73.984];

  // Fit to the shape being edited (or to the other zones) once the map is ready.
  useEffect(() => {
    const t = setTimeout(() => fitMap(mapRef.current, value.length ? value : othersPoints), 250);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const midpoints = useMemo(() => {
    if (value.length < 2) return [];
    const edges = value.length === 2 ? 1 : value.length;
    return Array.from({ length: edges }, (_, i) => {
      const a = value[i];
      const b = value[(i + 1) % value.length];
      return { index: i + 1, pos: [round6((a[0] + b[0]) / 2), round6((a[1] + b[1]) / 2)] as LatLngTuple };
    });
  }, [value]);

  const area = polygonAreaKm2(value);
  const crossing = polygonSelfIntersects(value);
  const map = mapRef.current;

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <PlaceSearch
          className="min-w-0 flex-1 basis-56"
          near={map ? { lat: map.getCenter().lat, lng: map.getCenter().lng } : null}
          onPick={(p) => mapRef.current?.flyTo([p.lat, p.lng], 13, { duration: 0.6 })}
        />
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" leftIcon={<Undo2 className="h-4 w-4" />} onClick={undo} disabled={disabled || history.current.length === 0}>
            Undo
          </Button>
          <Button variant="outline" size="sm" leftIcon={<Eraser className="h-4 w-4" />} onClick={clear} disabled={disabled || value.length === 0}>
            Clear
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className="h-9 w-9 rounded-xl"
            onClick={() => fitMap(mapRef.current, value.length ? value : othersPoints)}
            title="Fit map to the zone"
            aria-label="Fit map to the zone"
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="relative">
        <MapView center={initialCenter} zoom={12} className={cn('rounded-2xl', mapClassName)}>
          <InvalidateSize />
          <MapSetup mapRef={mapRef} disabled={disabled} onAdd={add} />

          {others.map((z) => (
            <Polygon
              key={`o${z.id}`}
              positions={z.polygon}
              pathOptions={{ color: '#64748b', weight: 1, opacity: 0.55, fillColor: '#94a3b8', fillOpacity: 0.07, dashArray: '4 5' }}
            >
              <Tooltip sticky direction="top" opacity={0.9}>
                {z.name}
              </Tooltip>
            </Polygon>
          ))}

          {value.length >= 3 ? (
            <Polygon
              positions={value}
              pathOptions={{ color: crossing ? '#e11d48' : '#059669', weight: 2.5, opacity: 0.95, fillColor: crossing ? '#fb7185' : '#10b981', fillOpacity: 0.16 }}
            />
          ) : value.length === 2 ? (
            <Polyline positions={value} pathOptions={{ color: '#059669', weight: 2.5, dashArray: '6 6' }} />
          ) : null}

          {!disabled &&
            midpoints.map((m) => (
              <Marker
                key={`m${m.index}`}
                position={m.pos}
                icon={midpointIcon}
                draggable
                zIndexOffset={-100}
                eventHandlers={{
                  click: () => insertAt(m.index, m.pos),
                  dragend: (e) => {
                    const ll = (e.target as L.Marker).getLatLng();
                    insertAt(m.index, [round6(ll.lat), round6(ll.lng)]);
                  },
                }}
              />
            ))}

          {value.map((p, i) => (
            <Marker
              key={`v${i}`}
              position={p}
              icon={vertexIcon(i + 1)}
              draggable={!disabled}
              eventHandlers={{
                dragstart: () => {
                  history.current.push(valueRef.current);
                  setTick((t) => t + 1);
                },
                drag: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  moveTo(i, [round6(ll.lat), round6(ll.lng)]);
                },
                dragend: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  moveTo(i, [round6(ll.lat), round6(ll.lng)]);
                },
                dblclick: () => removeAt(i),
                contextmenu: () => removeAt(i),
              }}
            />
          ))}
        </MapView>

        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-lift">
            <MousePointerClick className="h-3.5 w-3.5 text-brand-600" />
            {value.length === 0 ? 'Click the map to start drawing' : value.length < 3 ? `${value.length} of 3 points — keep clicking` : `${value.length} points · ≈ ${area < 10 ? area.toFixed(2) : area.toFixed(1)} km²`}
          </span>
          {crossing && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lift">
              <TriangleAlert className="h-3.5 w-3.5" />
              Edges cross — drag points to untangle
            </span>
          )}
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Click to add points · drag a numbered point to move it · click a small white dot to add a point between two others · double-click or right-click a point to remove it.
        {others.length > 0 && ' Grey dashed shapes are your other zones.'}
      </p>
    </div>
  );
}
