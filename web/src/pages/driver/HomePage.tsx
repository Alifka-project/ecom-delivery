import dayjs from 'dayjs';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Banknote, Bike, HandCoins, LoaderCircle, LocateFixed, PackageCheck, Power, Radar, RefreshCw, Star, TriangleAlert, WifiOff } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural, timeAgo } from '@/lib/format';
import { useSocketConnected } from '@/lib/socket';
import { useNow } from '@/hooks/useUtils';
import { useAuth } from '@/store/auth';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { ActiveOrderCard, RequestCard, SectionHeader, StatTile, useDeliveryFlow } from './components';
import { useAcceptOrder, useActiveOrders, useDriverMe, useIsOnline, useOnlineToggle, usePickupFlow } from './hooks';
import { driverKeys, useIgnoredRequests, useRiderLocation, type DriverMe, type DriverOrder } from './lib';

export default function HomePage() {
  const me = useDriverMe();
  const isOnline = useIsOnline();
  const connected = useSocketConnected();
  const now = useNow(30_000);
  // Lists refresh live through RealtimeBridge (keys contain 'orders'); polling is only a safety net.
  const active = useActiveOrders();
  const available = useQuery({
    queryKey: driverKeys.available,
    queryFn: () => api.get<DriverOrder[]>('/driver/orders/available'),
    enabled: isOnline,
    refetchInterval: isOnline ? (connected ? 90_000 : 20_000) : false,
  });
  const accept = useAcceptOrder();
  const pickup = usePickupFlow();
  const delivery = useDeliveryFlow();
  const { ids: ignored, ignore, reset } = useIgnoredRequests();
  const requests = (available.data || []).filter((o) => !ignored.includes(o.id));
  const maxActive = me.data?.stats.maxActiveOrders ?? 0;
  const activeCount = active.data?.length ?? me.data?.stats.activeOrders ?? 0;
  const atLimit = maxActive > 0 && activeCount >= maxActive;
  const hidden = (available.data?.length || 0) - requests.length;

  return (
    <div className="space-y-6">
      <StatusHero />
      <TodayStats query={me} />

      <section>
        <SectionHeader title="Active deliveries" count={active.data?.length} />
        {active.isLoading ? (
          <Skeleton className="h-52 rounded-2xl!" />
        ) : active.isError ? (
          <Card padded={false}>
            <ErrorState error={active.error} onRetry={() => active.refetch()} className="py-8!" />
          </Card>
        ) : active.data && active.data.length > 0 ? (
          <div className="space-y-3">
            {active.data.map((o) => (
              <ActiveOrderCard
                key={o.id}
                order={o}
                now={now}
                onPickup={pickup.start}
                onDeliver={delivery.start}
                pickupPending={pickup.pendingId === o.id}
                deliverPending={delivery.pendingId === o.id}
              />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
              <Bike className="h-5 w-5" />
            </span>
            <p className="text-sm text-muted">No active deliveries. {isOnline ? 'Accept a request below to get started.' : 'Go online to pick up new orders.'}</p>
          </div>
        )}
      </section>

      <section>
        <SectionHeader
          title="New requests"
          count={isOnline ? requests.length : undefined}
          action={
            isOnline && (
              <Button variant="ghost" size="icon-lg" onClick={() => available.refetch()} aria-label="Refresh requests">
                <RefreshCw className={cn('h-5 w-5', available.isFetching && 'animate-spin')} />
              </Button>
            )
          }
        />
        {!isOnline ? (
          <OfflineRequests />
        ) : available.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-64 rounded-2xl!" />
            <Skeleton className="h-64 rounded-2xl!" />
          </div>
        ) : available.isError ? (
          <Card padded={false}>
            <ErrorState error={available.error} onRetry={() => available.refetch()} />
          </Card>
        ) : requests.length === 0 ? (
          <Card padded={false}>
            <EmptyState
              icon={<Radar />}
              title="No requests right now"
              description="New orders near you will pop up here automatically — we'll play a sound when one arrives."
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {atLimit && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <Bike className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <p>
                  <span className="font-semibold">You're carrying {plural(maxActive, 'order')}, the most at once.</span> Deliver one to accept a new request.
                </p>
              </div>
            )}
            {requests.map((o) => (
              <RequestCard
                key={o.id}
                order={o}
                accepting={accept.isPending && accept.variables?.id === o.id}
                atLimit={atLimit}
                onAccept={() => accept.mutate(o)}
                onIgnore={() => ignore(o.id)}
              />
            ))}
          </div>
        )}
        {isOnline && hidden > 0 && (
          <button type="button" onClick={reset} className="mx-auto mt-3 flex h-11 items-center px-4 text-sm font-semibold text-brand-700 hover:underline">
            Show {plural(hidden, 'ignored request')}
          </button>
        )}
      </section>

      {delivery.ui}
    </div>
  );
}

function StatusHero() {
  const { isOnline, toggle, pending } = useOnlineToggle();
  const zone = useAuth((s) => s.deliveryMan?.zone?.name);
  if (!isOnline) {
    return (
      <section className="rounded-3xl border border-line bg-white p-5 shadow-soft">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Power className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-ink">You're offline</p>
            <p className="text-sm text-muted">Go online to start receiving delivery requests{zone ? ` in ${zone}` : ''}.</p>
          </div>
        </div>
        <Button size="lg" full className="mt-4 h-14! text-base!" loading={pending} onClick={toggle} leftIcon={<Power className="h-5 w-5" />}>
          Go online
        </Button>
      </section>
    );
  }
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-600 to-brand-800 p-5 text-white shadow-lift">
      <span aria-hidden className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-20 right-16 h-36 w-36 rounded-full bg-white/5" />
      <div className="relative flex items-center gap-4">
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center">
          <span className="absolute inset-2 animate-pulse-ring rounded-full bg-white/40" />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/25">
            <Radar className="h-7 w-7" />
          </span>
        </span>
        <div className="min-w-0">
          <p className="text-lg font-bold">You're online</p>
          <p className="text-sm text-white/80">Looking for orders{zone ? ` in ${zone}` : ' near you'}</p>
        </div>
      </div>
      <GpsStatus />
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="relative mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-bold text-brand-800 shadow-sm transition active:scale-[0.98] disabled:opacity-70"
      >
        {pending ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Power className="h-5 w-5" />}
        Go offline
      </button>
    </section>
  );
}

function GpsStatus() {
  const loc = useRiderLocation();
  const connected = useSocketConnected();
  const now = useNow(5_000);
  const age = loc.at ? Math.max(0, Math.round((now - loc.at) / 1000)) : null;
  return (
    <div className="relative mt-4 flex items-center gap-2 rounded-2xl bg-black/15 px-3 py-2.5 text-xs font-medium [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
      {loc.error && !loc.pos ? (
        <>
          <TriangleAlert className="text-amber-300" />
          <span className="min-w-0 flex-1">{loc.error} — check your location settings.</span>
        </>
      ) : loc.pos && age !== null ? (
        <>
          <LocateFixed />
          <span className="min-w-0 flex-1 truncate">
            GPS live{loc.accuracy ? ` · ±${Math.round(loc.accuracy)} m` : ''} · {age < 10 ? 'just now' : age < 60 ? `${age}s ago` : timeAgo(new Date(now - age * 1000))}
          </span>
        </>
      ) : (
        <>
          <LoaderCircle className="animate-spin" />
          <span className="min-w-0 flex-1">Finding your location…</span>
        </>
      )}
      {!connected && (
        <span className="inline-flex shrink-0 items-center gap-1 text-amber-200">
          <WifiOff /> Reconnecting
        </span>
      )}
    </div>
  );
}

function TodayStats({ query }: { query: UseQueryResult<DriverMe> }) {
  if (query.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[122px] rounded-2xl!" />
        ))}
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Card padded={false}>
        <ErrorState error={query.error} onRetry={() => query.refetch()} className="py-8!" />
      </Card>
    );
  }
  const { stats, profile } = query.data;
  const cash = profile.cashInHand ?? 0;
  return (
    <section>
      <SectionHeader title="Today" action={<span className="text-xs font-medium text-muted">{dayjs().format('ddd, MMM D')}</span>} />
      <div className="grid grid-cols-2 gap-3">
        <StatTile icon={<PackageCheck />} tone="green" label="Deliveries" value={num(stats.todayOrders)} hint={`${num(stats.totalDelivered)} all time`} to="/driver/orders" />
        <StatTile icon={<Banknote />} tone="blue" label="Earned today" value={money(stats.todayEarning)} hint="Tips included" to="/driver/earnings" />
        <StatTile
          icon={<Star />}
          tone="amber"
          label="Your rating"
          value={profile.rating ? `★ ${profile.rating.toFixed(1)}` : 'New'}
          hint={profile.ratingCount ? plural(profile.ratingCount, 'rating') : 'No ratings yet'}
          to="/driver/profile"
        />
        <StatTile icon={<HandCoins />} tone={cash > 0 ? 'orange' : 'gray'} label="Cash in hand" value={money(cash)} hint={cash > 0 ? 'To deposit' : 'Nothing to deposit'} to="/driver/earnings" />
      </div>
    </section>
  );
}

function OfflineRequests() {
  const { toggle, pending } = useOnlineToggle();
  return (
    <Card padded={false}>
      <EmptyState
        icon={<Power />}
        title="Requests are paused"
        description="You're offline, so new delivery requests won't reach you. Go online whenever you're ready to ride."
        action={
          <Button variant="soft" size="lg" loading={pending} onClick={toggle} leftIcon={<Power className="h-5 w-5" />}>
            Go online
          </Button>
        }
      />
    </Card>
  );
}
