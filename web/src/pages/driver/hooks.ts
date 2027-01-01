import { useEffect, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { money, plural } from '@/lib/format';
import { currentPosition, type LatLng } from '@/lib/geo';
import { emitDriverLocation, useSocketConnected } from '@/lib/socket';
import type { Conversation, DeliveryMan, Paged } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { confirm } from '@/components/ui';
import { areaOf, cashToCollect, driverKeys, dropoffStop, itemCount, pickupStop, useRiderLocation, type DriverMe, type DriverOrder } from './lib';

/** Rider dashboard: profile, today's stats and the 7-day series. */
export function useDriverMe() {
  return useQuery({ queryKey: driverKeys.me, queryFn: () => api.get<DriverMe>('/driver/me') });
}

/**
 * My in-progress orders. Under the "rider confirms" model the server keeps accepted store orders that the
 * store hasn't confirmed yet ("pending") out of /active — they only show up in /history — so merge them back in.
 */
export function useActiveOrders() {
  const connected = useSocketConnected();
  const model = useAppConfig().settings.orderConfirmationModel;
  return useQuery({
    queryKey: driverKeys.active,
    queryFn: async () => {
      const active = await api.get<DriverOrder[]>('/driver/orders/active');
      if (model !== 'deliveryman') return active;
      const recent = await api.get<Paged<DriverOrder>>('/driver/orders/history', { page: 1, limit: 20 }).catch(() => null);
      const waiting = (recent?.data || []).filter((o) => o.status === 'pending' && !active.some((a) => a.id === o.id));
      if (!waiting.length) return active;
      const acceptedAt = (o: DriverOrder) => new Date(o.dmAcceptedAt || o.createdAt).getTime();
      return [...active, ...waiting].sort((a, b) => acceptedAt(a) - acceptedAt(b));
    },
    // Lists refresh live through RealtimeBridge (keys contain 'orders'); polling is only a safety net.
    refetchInterval: connected ? 120_000 : 20_000,
  });
}

export function useIsOnline() {
  const me = useDriverMe();
  const fallback = useAuth((s) => s.deliveryMan?.isOnline);
  return me.data?.profile.isOnline ?? fallback ?? false;
}

/** Best-effort GPS fix that never hangs (a pending permission prompt would otherwise block forever). */
async function quickPosition(ms = 8000): Promise<LatLng | null> {
  const cached = useRiderLocation.getState();
  if (cached.pos && cached.at && Date.now() - cached.at < 60_000) return cached.pos;
  return Promise.race([currentPosition(ms).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms + 500))]);
}

const ONLINE_KEY = ['driver', 'online'];

/** Online / offline switch shared by the header pill and the home screen. */
export function useOnlineToggle() {
  const qc = useQueryClient();
  const me = useDriverMe();
  const isOnline = useIsOnline();
  const pending = useIsMutating({ mutationKey: ONLINE_KEY }) > 0;
  const m = useMutation({
    mutationKey: ONLINE_KEY,
    mutationFn: async (next: boolean) => {
      const pos = next ? await quickPosition() : useRiderLocation.getState().pos;
      const dm = await api.post<DeliveryMan>('/driver/online', { isOnline: next, ...(pos ? { lat: pos.lat, lng: pos.lng } : {}) });
      return { dm, pos, next };
    },
    onSuccess: ({ dm, pos, next }) => {
      useAuth.getState().setSession({ deliveryMan: dm });
      qc.setQueryData<DriverMe>(driverKeys.me, (old) => (old ? { ...old, profile: dm } : old));
      qc.invalidateQueries({ queryKey: driverKeys.all });
      if (next) {
        toast.success("You're online", {
          description: pos ? 'New delivery requests will show up on your home screen.' : "We couldn't get your location yet — turn on GPS so distances are accurate.",
        });
      } else {
        toast("You're offline", { description: "You won't receive new delivery requests." });
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = async () => {
    if (pending) return;
    if (isOnline) {
      const list = qc.getQueryData<DriverOrder[]>(driverKeys.active);
      // The server refuses to go offline while an order is on board — say so up front.
      if (list?.some((o) => o.status === 'picked_up')) {
        toast.error('Finish your delivery first', { description: 'You can go offline once the order you picked up is delivered.' });
        return;
      }
      const active = list?.length ?? me.data?.stats.activeOrders ?? 0;
      if (active > 0) {
        const ok = await confirm({
          title: 'Go offline?',
          message: `You still have ${plural(active, 'active delivery', 'active deliveries')}. You can finish them, but you won't get new requests while offline.`,
          confirmText: 'Go offline',
        });
        if (!ok) return;
      }
    }
    m.mutate(!isOnline);
  };
  return { isOnline, toggle, pending };
}

const EMIT_EVERY = 5_000;
const POST_EVERY = 30_000;

/**
 * While online: watches GPS, streams it over the socket (throttled to ~5 s, trailing edge kept)
 * and posts it to the API every ~30 s as a fallback for socket gaps. Stops when offline / unmounted.
 */
export function useLocationStreaming(enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      useRiderLocation.setState({ watching: false });
      return;
    }
    if (!('geolocation' in navigator)) {
      useRiderLocation.setState({ error: 'Location is not available on this device', watching: false });
      return;
    }
    let lastEmit = 0;
    let trailing: number | undefined;
    let warned = false;
    const emitLatest = () => {
      trailing = undefined;
      const { pos } = useRiderLocation.getState();
      if (!pos) return;
      lastEmit = Date.now();
      emitDriverLocation(pos.lat, pos.lng);
    };
    useRiderLocation.setState({ watching: true });
    const watchId = navigator.geolocation.watchPosition(
      (p) => {
        useRiderLocation.setState({
          pos: { lat: p.coords.latitude, lng: p.coords.longitude },
          accuracy: p.coords.accuracy,
          at: Date.now(),
          error: null,
          watching: true,
        });
        const wait = EMIT_EVERY - (Date.now() - lastEmit);
        if (wait <= 0) emitLatest();
        else if (trailing === undefined) trailing = window.setTimeout(emitLatest, wait);
      },
      (e) => {
        const denied = e.code === 1;
        useRiderLocation.setState({ error: denied ? 'Location permission is off' : 'Searching for GPS signal…' });
        if (denied && !warned) {
          warned = true;
          toast.warning('Location is off', { description: 'Allow location access so customers can follow their delivery.' });
        }
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    const fallback = window.setInterval(() => {
      const { pos } = useRiderLocation.getState();
      if (pos) api.post('/driver/location', pos).catch(() => {});
    }, POST_EVERY);
    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(fallback);
      window.clearTimeout(trailing);
      useRiderLocation.setState({ watching: false });
    };
  }, [enabled]);
}

/** My live GPS position for maps, updated at most every `minMs` (avoids re-rendering on every GPS fix). */
export function useRiderPosition(minMs = 4_000) {
  const [pos, setPos] = useState(() => useRiderLocation.getState().pos);
  useEffect(() => {
    let last = 0;
    let timer: number | undefined;
    const apply = () => {
      timer = undefined;
      last = Date.now();
      setPos(useRiderLocation.getState().pos);
    };
    const unsub = useRiderLocation.subscribe((s, prev) => {
      if (!s.pos || s.pos === prev.pos) return;
      const wait = minMs - (Date.now() - last);
      if (wait <= 0) apply();
      else if (timer === undefined) timer = window.setTimeout(apply, wait);
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, [minMs]);
  return pos;
}

/** Unread chat messages (shares the ChatPanel's conversation list cache, so reading a chat clears it). */
export function useChatUnread() {
  const q = useQuery({ queryKey: ['chat', 'conversations'], queryFn: () => api.get<Conversation[]>('/chat/conversations'), refetchInterval: 60_000 });
  return (q.data || []).reduce((s, c) => s + (c.unread || 0), 0);
}

export function useAcceptOrder() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (o: DriverOrder) => api.post(`/driver/orders/${o.id}/accept`),
    onSuccess: (_d, o) => {
      const pickup = pickupStop(o);
      toast.success(`Order #${o.code} accepted`, {
        description: pickup ? `Head to ${pickup.name}${areaOf(pickup.address) ? `, ${areaOf(pickup.address)}` : ''}.` : undefined,
        action: { label: 'Open', onClick: () => navigate(`/driver/orders/${o.id}`) },
      });
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: driverKeys.all }),
  });
}

/** Confirm-then-pickup flow used by the home cards and the order screen. */
export function usePickupFlow() {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (o: DriverOrder) => api.post(`/driver/orders/${o.id}/pickup`),
    onSuccess: (_d, o) => {
      const drop = dropoffStop(o);
      toast.success('Picked up — you’re on your way!', { description: drop ? `Deliver to ${drop.name} in ${areaOf(drop.address)}.` : undefined });
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: driverKeys.all }),
  });
  const start = async (o: DriverOrder) => {
    const pickup = pickupStop(o);
    const cash = cashToCollect(o);
    const n = itemCount(o);
    const ok = await confirm({
      title: 'Confirm pickup?',
      message:
        o.orderType === 'parcel'
          ? `Make sure you have the parcel from ${pickup?.name || 'the sender'}.${cash?.at === 'pickup' ? ` Collect ${money(cash.amount)} in cash from the sender.` : ''}`
          : `Check that you have ${n ? `all ${plural(n, 'item')}` : 'the whole order'} from ${pickup?.name || 'the store'} before leaving.`,
      confirmText: 'Yes, picked up',
    });
    if (ok) m.mutate(o);
  };
  return { start, pendingId: m.isPending ? m.variables?.id : undefined };
}
