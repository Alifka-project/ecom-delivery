import { useEffect, type ReactNode } from 'react';
import L from 'leaflet';
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet';
import { cn } from '@/lib/cn';
import type { LatLngTuple, ZoneLite } from '@/lib/types';

/**
 * Raster map tiles. The default is OpenStreetMap's standard tiles, which need no API key but are meant for light use
 * (https://operations.osmfoundation.org/policies/tiles/). For production, set VITE_MAP_TILE_URL and
 * VITE_MAP_ATTRIBUTION to a tile provider you have an account with (MapTiler, Stadia, Mapbox, Thunderforest …).
 */
const CUSTOM_TILES = !!import.meta.env.VITE_MAP_TILE_URL;
export const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface MapViewProps {
  center: LatLngTuple;
  zoom?: number;
  className?: string;
  children?: ReactNode;
  scrollWheelZoom?: boolean;
  zoomControl?: boolean;
  dragging?: boolean;
}

/** Base map. Give it a height via className, e.g. "h-80". */
export function MapView({ center, zoom = 14, className, children, scrollWheelZoom = true, zoomControl = true, dragging = true }: MapViewProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom={scrollWheelZoom}
      zoomControl={zoomControl}
      dragging={dragging}
      className={cn('z-0 h-72 w-full overflow-hidden rounded-2xl', className)}
      attributionControl
    >
      {/* the default OSM tiles are toned down a little to match the light UI */}
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} className={CUSTOM_TILES ? undefined : 'map-tiles-soft'} />
      {children}
    </MapContainer>
  );
}

/** Fits the map to the given points whenever they change meaningfully. */
export function FitBounds({ points, padding = 48, maxZoom = 16 }: { points: Array<LatLngTuple | null | undefined>; padding?: number; maxZoom?: number }) {
  const map = useMap();
  const valid = points.filter((p): p is LatLngTuple => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const key = valid.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join('|');
  useEffect(() => {
    if (!valid.length) return;
    if (valid.length === 1) map.setView(valid[0], Math.min(maxZoom, Math.max(map.getZoom(), 15)));
    else map.fitBounds(L.latLngBounds(valid), { padding: [padding, padding], maxZoom });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Re-centers when `center` changes. */
export function Recenter({ center, zoom }: { center: LatLngTuple; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom ?? map.getZoom());
  }, [center[0], center[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Leaflet measures its container on mount; call this inside maps that live in modals/tabs. */
export function InvalidateSize() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

export function ZonePolygons({ zones, highlightId }: { zones: ZoneLite[]; highlightId?: number | null }) {
  return (
    <>
      {zones.map((z) => (
        <Polygon
          key={z.id}
          positions={z.polygon}
          pathOptions={{
            color: '#059669',
            weight: z.id === highlightId ? 2 : 1,
            opacity: 0.55,
            fillColor: '#10b981',
            fillOpacity: z.id === highlightId ? 0.08 : 0.04,
            dashArray: '6 6',
          }}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- marker icons (HTML div icons, no image assets)

const pinHtml = (color: string, inner: string) => `
  <div style="position:relative;width:38px;height:46px;filter:drop-shadow(0 4px 6px rgba(15,23,42,.25))">
    <svg width="38" height="46" viewBox="0 0 38 46"><path d="M19 45s15-14.2 15-26A15 15 0 1 0 4 19c0 11.8 15 26 15 26Z" fill="${color}"/><circle cx="19" cy="19" r="11.5" fill="#fff"/></svg>
    <div style="position:absolute;top:7px;left:7px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:14px;line-height:1">${inner}</div>
  </div>`;

/**
 * Icons are cached per look: react-leaflet calls setIcon() whenever the icon object changes, so a fresh icon
 * on every render would rebuild the marker element on each live location update (flicker, closed popups).
 */
const iconCache = new Map<string, L.DivIcon>();
const cached = (key: string, make: () => L.DivIcon) => {
  let icon = iconCache.get(key);
  if (!icon) {
    icon = make();
    iconCache.set(key, icon);
  }
  return icon;
};

export const mapIcons = {
  /** Store / pickup point. */
  store: (emoji = '🏪', color = '#0f172a') => cached(`store|${emoji}|${color}`, () => L.divIcon({ className: '', html: pinHtml(color, emoji), iconSize: [38, 46], iconAnchor: [19, 45], popupAnchor: [0, -40] })),
  /** Customer / drop-off point. */
  home: (emoji = '🏠', color = '#059669') =>
    cached(`home|${emoji}|${color}`, () => L.divIcon({ className: '', html: pinHtml(color, emoji), iconSize: [38, 46], iconAnchor: [19, 45], popupAnchor: [0, -40] })),
  /** Live rider position with a pulsing ring. */
  rider: (emoji = '🛵') =>
    cached(`rider|${emoji}`, () =>
      L.divIcon({
        className: '',
        html: `<div style="position:relative;width:44px;height:44px">
          <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(5,150,105,.35);animation:pulse-ring 1.8s cubic-bezier(.2,.8,.2,1) infinite"></span>
          <span style="position:absolute;inset:4px;border-radius:9999px;background:#fff;border:3px solid #059669;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 4px 10px rgba(15,23,42,.25)">${emoji}</span>
        </div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      })),
  dot: (color = '#059669') =>
    cached(`dot|${color}`, () =>
      L.divIcon({
        className: '',
        html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35)"></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      })),
  /** Numbered vertex handle (zone editor). */
  vertex: (label: string | number) =>
    cached(`vertex|${label}`, () =>
      L.divIcon({
        className: '',
        html: `<span style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:9999px;background:#059669;color:#fff;font:700 11px/1 system-ui;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35)">${label}</span>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      })),
};
