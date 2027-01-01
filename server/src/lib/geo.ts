import { prisma } from '../db.js';
import { parseJSON } from './util.js';

export type LatLng = [number, number];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Approximate road distance (straight line * road factor). */
export const roadKm = (lat1: number, lng1: number, lat2: number, lng2: number) =>
  Math.round(haversineKm(lat1, lng1, lat2, lng2) * 1.3 * 100) / 100;

/** Ray-casting point-in-polygon. Polygon points are [lat, lng]. */
export function pointInPolygon(lat: number, lng: number, polygon: LatLng[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export async function detectZone(lat: number, lng: number) {
  const zones = await prisma.zone.findMany({ where: { status: true } });
  return zones.find((z) => pointInPolygon(lat, lng, parseJSON<LatLng[]>(z.polygon, []))) || null;
}

export function polygonCenter(polygon: LatLng[]): LatLng {
  if (!polygon.length) return [0, 0];
  const lat = polygon.reduce((s, p) => s + p[0], 0) / polygon.length;
  const lng = polygon.reduce((s, p) => s + p[1], 0) / polygon.length;
  return [lat, lng];
}
