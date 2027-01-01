import { useQuery } from '@tanstack/react-query';
import { Marker, Polyline, Popup } from 'react-leaflet';
import { fetchRoute, type LatLng } from '@/lib/geo';
import type { LatLngTuple } from '@/lib/types';
import { FitBounds, MapView, mapIcons } from './MapView';

export interface TrackingPoint extends LatLng {
  label?: string;
  emoji?: string;
}

/**
 * Store → customer map with the live rider and a road route.
 * The route is drawn from the rider (when known) to the next stop, otherwise from the store to the customer.
 */
export function TrackingMap({
  from,
  to,
  rider,
  riderHeading = 'to',
  className = 'h-80',
}: {
  from?: TrackingPoint | null;
  to?: TrackingPoint | null;
  rider?: LatLng | null;
  /** Where the rider is heading: to the pickup ("from") or to the drop-off ("to"). */
  riderHeading?: 'from' | 'to';
  className?: string;
}) {
  const routeStart = rider || from;
  const routeEnd = rider ? (riderHeading === 'from' ? from : to) : to;
  const r = (n?: number) => (n === undefined ? '' : n.toFixed(3));
  const route = useQuery({
    queryKey: ['route', r(routeStart?.lat), r(routeStart?.lng), r(routeEnd?.lat), r(routeEnd?.lng)],
    queryFn: () => fetchRoute([routeStart!, routeEnd!]),
    enabled: !!routeStart && !!routeEnd,
    staleTime: 5 * 60_000,
  });
  const pts: LatLngTuple[] = [from, to, rider].filter(Boolean).map((p) => [p!.lat, p!.lng]);
  const center: LatLngTuple = pts[0] || [40.75, -73.98];
  const line: LatLngTuple[] | null =
    route.data?.coords || (routeStart && routeEnd ? [[routeStart.lat, routeStart.lng], [routeEnd.lat, routeEnd.lng]] : null);

  return (
    <MapView center={center} zoom={14} className={className}>
      <FitBounds points={pts} padding={56} />
      {line && <Polyline positions={line} pathOptions={{ color: '#059669', weight: 5, opacity: 0.85, dashArray: route.data ? undefined : '8 10' }} />}
      {from && (
        <Marker position={[from.lat, from.lng]} icon={mapIcons.store(from.emoji || '🏪')}>
          {from.label && <Popup>{from.label}</Popup>}
        </Marker>
      )}
      {to && (
        <Marker position={[to.lat, to.lng]} icon={mapIcons.home(to.emoji || '🏠')}>
          {to.label && <Popup>{to.label}</Popup>}
        </Marker>
      )}
      {rider && <Marker position={[rider.lat, rider.lng]} icon={mapIcons.rider()} zIndexOffset={1000} />}
    </MapView>
  );
}

/** ETA helper from the same OSRM route (minutes), or null. */
export function useRouteEta(a?: LatLng | null, b?: LatLng | null) {
  const r = (n?: number) => (n === undefined ? '' : n.toFixed(3));
  const q = useQuery({
    queryKey: ['route', r(a?.lat), r(a?.lng), r(b?.lat), r(b?.lng)],
    queryFn: () => fetchRoute([a!, b!]),
    enabled: !!a && !!b,
    staleTime: 5 * 60_000,
  });
  return q.data ? { minutes: Math.max(1, Math.round(q.data.durationMin)), km: q.data.distanceKm } : null;
}
