import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { Marker, Tooltip as MapTooltip, useMap } from 'react-leaflet';
import { Bike, Expand, MapPinOff, RefreshCw, SearchX, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { num, timeAgo, VEHICLE_LABEL } from '@/lib/format';
import { useSocketEvent } from '@/lib/socket';
import type { LatLngTuple, Paged } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useNow } from '@/hooks/useUtils';
import { useStartChat } from '@/components/common/ChatPanel';
import { MapView, ZonePolygons } from '@/components/map/MapView';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, SearchInput, SegmentedControl, Skeleton, StatusBadge } from '@/components/ui';
import { ContactActions, useQueryState } from './ops/shared';
import type { DriverLocationEvent, DriverRow, LiveDriver, LiveOrderRef } from './ops/types';

type RiderState = 'busy' | 'online' | 'offline';
type Show = 'all' | 'online' | 'busy' | 'offline';

interface MapRider {
  id: number;
  userId: number;
  name: string;
  phone: string | null;
  avatar: string | null;
  zone?: { id: number; name: string };
  vehicleType: string;
  vehicleNumber: string | null;
  online: boolean;
  lat: number | null;
  lng: number | null;
  updatedAt: string | null;
  orders: LiveOrderRef[];
  activeCount: number;
  state: RiderState;
}

const STATE_DOT: Record<RiderState, string> = { online: 'bg-emerald-500', busy: 'bg-amber-500', offline: 'bg-slate-300' };

// Marker icons are cached so react-leaflet doesn't rebuild the DOM on every location update.
const iconCache = new Map<string, L.DivIcon>();
function riderIcon(state: RiderState, selected: boolean, count: number) {
  const key = `${state}-${selected ? 1 : 0}-${count}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const color = state === 'offline' ? '#94a3b8' : '#059669';
  const size = selected ? 50 : 42;
  const pulse = state === 'offline' ? '' : `<span style="position:absolute;inset:0;border-radius:9999px;background:rgba(5,150,105,.28);animation:pulse-ring 1.8s cubic-bezier(.2,.8,.2,1) infinite"></span>`;
  const badge =
    count > 0
      ? `<span style="position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:#f59e0b;color:#fff;font:700 10px/18px system-ui,sans-serif;text-align:center;border:2px solid #fff">${count}</span>`
      : '';
  const shadow = selected ? '0 0 0 4px rgba(15,23,42,.16),0 6px 14px rgba(15,23,42,.3)' : '0 4px 10px rgba(15,23,42,.25)';
  const icon = L.divIcon({
    className: '',
    html: `<div style="position:relative;width:${size}px;height:${size}px">${pulse}<span style="position:absolute;inset:4px;border-radius:9999px;background:#fff;border:3px solid ${color};display:flex;align-items:center;justify-content:center;font-size:${selected ? 21 : 17}px;box-shadow:${shadow};${state === 'offline' ? 'filter:grayscale(1);opacity:.9;' : ''}">🛵</span>${badge}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function FlyTo({ target }: { target: { lat: number; lng: number; n: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [target?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Fits the map to the riders once when they first load, and again whenever `n` changes ("Show all"). */
function FitRiders({ points, n }: { points: LatLngTuple[]; n: number }) {
  const map = useMap();
  const fittedFor = useRef(-1);
  useEffect(() => {
    if (!points.length || fittedFor.current === n) return;
    fittedFor.current = n;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(L.latLngBounds(points), { padding: [56, 56], maxZoom: 15 });
  }, [points, n, map]);
  return null;
}

export default function LiveMapPage() {
  const qc = useQueryClient();
  const { zones } = useAppConfig();
  const startChat = useStartChat('/admin/chat');
  const { get, set } = useQueryState();
  const show = (['all', 'online', 'busy', 'offline'] as const).find((s) => s === get('show')) || 'all';
  const search = get('q');
  const selectedId = Number(get('rider')) || null;
  const [positions, setPositions] = useState<Record<number, { lat: number; lng: number; at: string }>>({});
  const [fly, setFly] = useState<{ lat: number; lng: number; n: number } | null>(null);
  const [fitN, setFitN] = useState(0);
  useNow(10_000); // refresh "updated … ago" labels

  const live = useQuery({
    queryKey: ['admin', 'drivers', 'live'],
    queryFn: () => api.get<LiveDriver[]>('/admin/drivers/live'),
    refetchInterval: 30_000,
  });
  // The live endpoint only returns online riders; the roster adds offline riders and their last known position.
  const roster = useQuery({
    queryKey: ['admin', 'drivers', 'live-roster'],
    queryFn: () => api.get<Paged<DriverRow>>('/admin/drivers', { status: 'approved', limit: 100 }),
    refetchInterval: 60_000,
  });

  const onlineIds = useMemo(() => new Set((live.data || []).map((d) => d.id)), [live.data]);

  // Live positions from the admin room; unknown riders probably just came online → refresh the list (throttled).
  const lastRefresh = useRef(0);
  useSocketEvent<DriverLocationEvent>('driver:location', (p) => {
    setPositions((prev) => ({ ...prev, [p.deliveryManId]: { lat: p.lat, lng: p.lng, at: p.at || new Date().toISOString() } }));
    if (live.data && !onlineIds.has(p.deliveryManId) && Date.now() - lastRefresh.current > 10_000) {
      lastRefresh.current = Date.now();
      qc.invalidateQueries({ queryKey: ['admin', 'drivers', 'live'] });
    }
  });
  // Active orders change with order events → refresh the busy indicators (debounced).
  const orderTimer = useRef<number | undefined>(undefined);
  useSocketEvent('order:update', () => {
    window.clearTimeout(orderTimer.current);
    orderTimer.current = window.setTimeout(() => qc.invalidateQueries({ queryKey: ['admin', 'drivers', 'live'] }), 1500);
  });
  useEffect(() => () => window.clearTimeout(orderTimer.current), []);

  const riders = useMemo<MapRider[]>(() => {
    const map = new Map<number, MapRider>();
    for (const d of roster.data?.data || []) {
      map.set(d.id, {
        id: d.id,
        userId: d.userId,
        name: d.name || `Rider #${d.id}`,
        phone: d.phone ?? null,
        avatar: d.avatar ?? null,
        zone: d.zone,
        vehicleType: d.vehicleType,
        vehicleNumber: d.vehicleNumber,
        online: live.data ? false : d.isOnline,
        lat: d.lat,
        lng: d.lng,
        updatedAt: d.locationUpdatedAt,
        orders: [],
        activeCount: d.activeOrders,
        state: 'offline',
      });
    }
    for (const d of live.data || []) {
      const prev = map.get(d.id);
      map.set(d.id, {
        id: d.id,
        userId: d.userId,
        name: d.name || prev?.name || `Rider #${d.id}`,
        phone: d.phone ?? prev?.phone ?? null,
        avatar: d.avatar ?? prev?.avatar ?? null,
        zone: d.zone || prev?.zone,
        vehicleType: d.vehicleType,
        vehicleNumber: d.vehicleNumber,
        online: true,
        lat: d.lat,
        lng: d.lng,
        updatedAt: d.locationUpdatedAt,
        orders: d.activeOrders,
        activeCount: d.activeOrders.length,
        state: 'online',
      });
    }
    return [...map.values()]
      .map((r) => {
        const p = positions[r.id];
        const merged = p ? { ...r, lat: p.lat, lng: p.lng, updatedAt: p.at } : r;
        return { ...merged, state: (merged.online ? (merged.activeCount > 0 ? 'busy' : 'online') : 'offline') as RiderState };
      })
      .sort((a, b) => rank(a.state) - rank(b.state) || a.name.localeCompare(b.name));
  }, [roster.data, live.data, positions]);

  const counts = useMemo(
    () => ({
      all: riders.length,
      online: riders.filter((r) => r.state !== 'offline').length,
      busy: riders.filter((r) => r.state === 'busy').length,
      offline: riders.filter((r) => r.state === 'offline').length,
    }),
    [riders],
  );

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase();
    return riders.filter((r) => {
      if (show === 'online' && r.state === 'offline') return false;
      if (show === 'busy' && r.state !== 'busy') return false;
      if (show === 'offline' && r.state !== 'offline') return false;
      return !s || [r.name, r.phone, r.vehicleNumber, r.zone?.name].some((v) => v?.toLowerCase().includes(s));
    });
  }, [riders, show, search]);

  const located = visible.filter((r) => r.lat !== null && r.lng !== null);
  const fitPoints = useMemo<LatLngTuple[]>(() => located.map((r) => [r.lat!, r.lng!]), [located.length, show, search]); // eslint-disable-line react-hooks/exhaustive-deps
  const selected = riders.find((r) => r.id === selectedId) || null;

  const flown = useRef(false);
  const select = (r: MapRider) => {
    flown.current = true;
    set({ rider: r.id });
    if (r.lat !== null && r.lng !== null) setFly({ lat: r.lat, lng: r.lng, n: Date.now() });
  };
  // Deep link (?rider=ID): focus that rider once the data is in.
  useEffect(() => {
    if (flown.current || !selected || selected.lat === null || selected.lng === null) return;
    flown.current = true;
    setFly({ lat: selected.lat, lng: selected.lng, n: Date.now() });
  }, [selected]);

  const loading = live.isLoading || (roster.isLoading && !roster.isError);
  const center: LatLngTuple = zones[0]?.center || [40.7549, -73.984];

  return (
    <>
      <PageHeader
        title="Live map"
        subtitle="Where every rider is right now. Positions update as riders move."
        actions={
          <>
            <span className="hidden items-center gap-3 text-sm text-muted sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> {num(counts.online - counts.busy)} available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> {num(counts.busy)} busy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-slate-300" /> {num(counts.offline)} offline
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className={cn('h-4 w-4', (live.isFetching || roster.isFetching) && 'animate-spin')} />}
              onClick={() => {
                live.refetch();
                roster.refetch();
              }}
            >
              Refresh
            </Button>
          </>
        }
      />

      {live.isError && !live.data ? (
        <Card>
          <ErrorState error={live.error} onRetry={() => live.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Rider list */}
          <Card padded={false} className="order-2 flex min-h-0 flex-col overflow-hidden lg:order-1 lg:h-[calc(100vh-13.5rem)] lg:min-h-[520px]">
            <div className="space-y-3 border-b border-line p-4">
              <SearchInput value={search} onChange={(v) => set({ q: v })} placeholder="Search riders, plates or zones" />
              <SegmentedControl
                size="sm"
                className="w-full"
                value={show}
                onChange={(v) => set({ show: v === 'all' ? null : v })}
                options={[
                  { value: 'all', label: `All ${counts.all}` },
                  { value: 'online', label: `Online ${counts.online}` },
                  { value: 'busy', label: `Busy ${counts.busy}` },
                  { value: 'offline', label: `Offline ${counts.offline}` },
                ]}
              />
            </div>
            <div className="max-h-[480px] min-h-0 flex-1 overflow-y-auto lg:max-h-none">
              {loading ? (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-2/3" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : riders.length === 0 ? (
                <EmptyState
                  icon={<Bike />}
                  title="No riders yet"
                  description="Approved riders appear here with their live location."
                  action={
                    <Link to="/admin/drivers" className="text-sm font-semibold text-brand-700 hover:underline">
                      Manage riders
                    </Link>
                  }
                />
              ) : visible.length === 0 ? (
                <EmptyState icon={<SearchX />} title="No riders match" description="Try another search or filter." />
              ) : (
                <ul className="divide-y divide-line">
                  {visible.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => select(r)}
                        className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50', selectedId === r.id && 'bg-brand-50/70 hover:bg-brand-50')}
                      >
                        <span className="relative shrink-0">
                          <Avatar src={r.avatar} name={r.name} size={40} />
                          <span className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white', STATE_DOT[r.state])} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">{r.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {[r.zone?.name, VEHICLE_LABEL[r.vehicleType] || r.vehicleType].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {r.state === 'busy' ? (
                            <Badge tone="amber">{r.activeCount} active</Badge>
                          ) : r.state === 'online' ? (
                            <Badge tone="green">Available</Badge>
                          ) : (
                            <span className="block text-xs text-muted">{r.activeCount ? `${r.activeCount} active · offline` : 'Offline'}</span>
                          )}
                          {r.lat === null || r.lng === null ? (
                            <span className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-muted">
                              <MapPinOff className="h-3 w-3" /> No location
                            </span>
                          ) : (
                            r.updatedAt && <span className="mt-0.5 block text-[11px] text-muted">{timeAgo(r.updatedAt)}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          {/* Map */}
          <div className="relative order-1 h-[58vh] min-h-[340px] overflow-hidden rounded-2xl border border-line bg-white shadow-soft lg:order-2 lg:h-[calc(100vh-13.5rem)] lg:min-h-[520px]">
            {loading ? (
              <Skeleton className="h-full w-full rounded-none" />
            ) : (
              <MapView center={center} zoom={12} className="h-full! rounded-none!">
                <ZonePolygons zones={zones} highlightId={selected?.zone?.id} />
                <FitRiders points={fitPoints} n={fitN} />
                <FlyTo target={fly} />
                {located.map((r) => (
                  <Marker
                    key={r.id}
                    position={[r.lat!, r.lng!]}
                    icon={riderIcon(r.state, r.id === selectedId, r.activeCount)}
                    zIndexOffset={r.id === selectedId ? 2000 : r.state === 'offline' ? 0 : 1000}
                    eventHandlers={{ click: () => select(r) }}
                  >
                    <MapTooltip direction="top" offset={[0, -22]}>
                      {r.name}
                    </MapTooltip>
                  </Marker>
                ))}
              </MapView>
            )}

            {!loading && (
              <div className="pointer-events-none absolute right-3 top-3 z-[1000] flex flex-col items-end gap-2">
                <Button
                  variant="white"
                  size="sm"
                  className="pointer-events-auto"
                  leftIcon={<Expand className="h-4 w-4" />}
                  onClick={() => setFitN((n) => n + 1)}
                  disabled={!located.length}
                >
                  Show all
                </Button>
                <div className="pointer-events-auto hidden rounded-xl bg-white/95 px-3 py-2 text-xs font-medium text-slate-600 shadow-soft sm:block">
                  <p className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Available
                  </p>
                  <p className="mt-1 flex items-center gap-2">
                    <span className="flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">2</span> Busy (active orders)
                  </p>
                  <p className="mt-1 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Offline · last seen
                  </p>
                </div>
              </div>
            )}

            {selected && (
              <div className="absolute inset-x-3 bottom-3 z-[1000] sm:right-auto sm:w-[340px]">
                <RiderCard rider={selected} onClose={() => set({ rider: null })} onChat={() => startChat({ userId: selected.userId })} />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const rank = (s: RiderState) => (s === 'busy' ? 0 : s === 'online' ? 1 : 2);

function RiderCard({ rider: r, onClose, onChat }: { rider: MapRider; onClose: () => void; onChat: () => void }) {
  return (
    <div className="max-h-[50vh] overflow-y-auto rounded-2xl border border-line bg-white shadow-lift">
      <div className="flex items-start gap-3 p-4">
        <span className="relative shrink-0">
          <Avatar src={r.avatar} name={r.name} size={44} />
          <span className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white', STATE_DOT[r.state])} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{r.name}</p>
          <p className="truncate text-xs text-muted">
            {[r.zone?.name, VEHICLE_LABEL[r.vehicleType] || r.vehicleType, r.vehicleNumber].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {r.state === 'busy' ? 'On a delivery' : r.state === 'online' ? 'Online · available' : 'Offline'}
            {r.lat === null || r.lng === null ? ' · no location yet' : r.updatedAt ? ` · updated ${timeAgo(r.updatedAt)}` : ''}
          </p>
        </div>
        <button onClick={onClose} className="-mr-1 -mt-1 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      {(r.orders.length > 0 || r.activeCount > 0) && (
        <div className="border-t border-line px-4 py-3">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Active orders</p>
          {r.orders.length > 0 ? (
            <ul className="-mx-2">
              {r.orders.map((o) => (
                <li key={o.id}>
                  <Link to={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm transition hover:bg-slate-50">
                    <span className="font-semibold text-ink">#{o.code}</span>
                    <StatusBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link to={`/admin/orders?status=running&rider=${r.id}`} className="text-sm font-semibold text-brand-700 hover:underline">
              {r.activeCount} active {r.activeCount === 1 ? 'order' : 'orders'}
            </Link>
          )}
        </div>
      )}
      <div className="border-t border-line px-4 py-3">
        <ContactActions phone={r.phone} onChat={onChat} to={`/admin/drivers/${r.id}`} />
      </div>
    </div>
  );
}
