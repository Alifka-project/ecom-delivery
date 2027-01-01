import type { LatLngTuple, ZoneLite } from './types';

export interface LatLng {
  lat: number;
  lng: number;
}

export function pointInPolygon(lat: number, lng: number, poly: LatLngTuple[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}

export const findZone = (zones: ZoneLite[], lat: number, lng: number) => zones.find((z) => pointInPolygon(lat, lng, z.polygon));

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export interface Place extends LatLng {
  label: string;
  secondary: string;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

function photonLabel(p: PhotonFeature['properties']) {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const main = p.name && p.name !== p.street ? p.name : street || p.name || p.city || 'Pinned location';
  const secondary = [p.name && street && p.name !== street ? street : null, p.district || p.locality, p.city, p.state].filter(Boolean).join(', ');
  return { main, secondary };
}

/** [minLng, minLat, maxLng, maxLat] */
export type BBox = [number, number, number, number];

/** Bounding box around every zone, padded by `pad` degrees (~5 km by default). Null when there are no zones. */
export function zonesBBox(zones: ZoneLite[], pad = 0.05): BBox | null {
  const pts = zones.flatMap((z) => z.polygon);
  if (!pts.length) return null;
  const lats = pts.map((p) => p[0]);
  const lngs = pts.map((p) => p[1]);
  return [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad];
}

/**
 * Address autocomplete (Photon / OpenStreetMap — free, no key).
 * `near` biases results towards a point; `bbox` limits them to an area (e.g. the delivery zones).
 */
export async function searchPlaces(q: string, near?: LatLng | null, bbox?: BBox | null): Promise<Place[]> {
  if (q.trim().length < 3) return [];
  const params = new URLSearchParams({ q, limit: '6', lang: 'en' });
  if (near) {
    params.set('lat', String(near.lat));
    params.set('lon', String(near.lng));
    params.set('zoom', '12');
    params.set('location_bias_scale', '0.5');
  }
  if (bbox) params.set('bbox', bbox.map((n) => n.toFixed(5)).join(','));
  const res = await fetch(`https://photon.komoot.io/api/?${params}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { features: PhotonFeature[] };
  return data.features.map((f) => {
    const { main, secondary } = photonLabel(f.properties);
    return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], label: main, secondary };
  });
}

/** Coordinates → human readable address. Falls back to the coordinates. */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=en&limit=1`);
    const data = (await res.json()) as { features: PhotonFeature[] };
    const f = data.features[0];
    if (!f) throw new Error('none');
    const { main, secondary } = photonLabel(f.properties);
    return [main, secondary].filter(Boolean).join(', ');
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}

export interface RouteResult {
  coords: LatLngTuple[];
  distanceKm: number;
  durationMin: number;
}

/** Driving route through the given points (OSRM demo server). Returns null if routing is unavailable. */
export async function fetchRoute(points: LatLng[]): Promise<RouteResult | null> {
  if (points.length < 2) return null;
  try {
    const path = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`);
    const data = (await res.json()) as { routes?: Array<{ geometry: { coordinates: [number, number][] }; distance: number; duration: number }> };
    const r = data.routes?.[0];
    if (!r) return null;
    return { coords: r.geometry.coordinates.map(([x, y]) => [y, x]), distanceKm: r.distance / 1000, durationMin: r.duration / 60 };
  } catch {
    return null;
  }
}

/** Browser / Android WebView geolocation as a promise. */
export function currentPosition(timeout = 10000): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available on this device'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? 'Location permission was denied' : 'Could not get your location')),
      { enableHighAccuracy: true, timeout, maximumAge: 30000 },
    );
  });
}

/** Opens turn-by-turn navigation in Google Maps (works on Android and desktop). */
export const navigationUrl = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
