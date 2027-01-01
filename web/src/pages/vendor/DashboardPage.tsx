import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowRight, BellRing, ClipboardList, DollarSign, Moon, Package, PlusCircle, ShoppingBag, Star, TrendingUp, Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import {
  Avatar, Card, CardHeader, EmptyState, ErrorState, Img, LinkButton, PageHeader, SegmentedControl, Skeleton, StatCard, StatusBadge,
} from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, moneyCompact, num, plural, shortDate, timeAgo } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { itemCount, OrderTypeBadge, useVendorStore } from './helpers';
import { storeState, useToggleStoreOpen } from './components/StoreStatus';
import type { DashboardData } from './types';

type Metric = 'sales' | 'earning' | 'orders';
const METRIC_LABEL: Record<Metric, string> = { sales: 'Sales', earning: 'Earnings', orders: 'Orders' };

export default function DashboardPage() {
  const user = useAuth((s) => s.user);
  const store = useVendorStore();
  const [days, setDays] = useState<'7' | '30'>('7');
  const q = useQuery({
    queryKey: ['vendor', 'dashboard', Number(days)],
    queryFn: () => api.get<DashboardData>('/vendor/dashboard', { days }),
    refetchInterval: 120_000,
  });
  const d = q.data;
  const firstName = (user?.name || '').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div>
      <PageHeader
        title={`${greeting}${firstName ? `, ${firstName}` : ''}`}
        subtitle={`Here's what's happening at ${store?.name || 'your store'} today.`}
        actions={
          <>
            <LinkButton to="/vendor/items/new" variant="outline" size="sm" leftIcon={<PlusCircle className="h-4 w-4" />}>
              Add item
            </LinkButton>
            <LinkButton to="/vendor/orders" size="sm" leftIcon={<ClipboardList className="h-4 w-4" />}>
              Manage orders
            </LinkButton>
          </>
        }
      />

      <div className="space-y-5">
        <Alerts pending={d?.counts.pending || 0} />

        {q.isError && !d ? (
          <Card>
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {d ? (
                <>
                  <StatCard
                    label="Today's orders"
                    value={num(d.today.orders)}
                    icon={<ShoppingBag />}
                    tone="blue"
                    hint={d.counts.pending ? `${num(d.counts.pending)} waiting for you` : 'All caught up'}
                  />
                  <StatCard
                    label="Today's sales"
                    value={money(d.series[d.series.length - 1]?.sales || 0)}
                    icon={<DollarSign />}
                    tone="green"
                    hint={`You earned ${money(d.today.earning)} from delivered orders`}
                  />
                  <StatCard label="Wallet balance" value={money(d.wallet.balance)} icon={<Wallet />} tone="violet" hint={`${money(d.wallet.totalEarning)} earned all-time`} />
                  <StatCard
                    label="Store rating"
                    value={d.rating.count ? d.rating.value.toFixed(1) : 'New'}
                    icon={<Star />}
                    tone="amber"
                    hint={
                      d.rating.unanswered ? (
                        <Link to="/vendor/reviews" className="font-medium text-brand-700 hover:underline">
                          {plural(d.rating.unanswered, 'review')} to reply
                        </Link>
                      ) : (
                        `${plural(d.rating.count, 'review')}`
                      )
                    }
                  />
                </>
              ) : (
                Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[106px] rounded-2xl" />)
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <SalesChart data={d} days={days} setDays={setDays} loading={q.isLoading} />
              <StatusBreakdown data={d} />
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <RecentOrders data={d} />
              <TopItems data={d} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Alerts({ pending }: { pending: number }) {
  const store = useVendorStore();
  const { toggle, busy } = useToggleStoreOpen();
  const st = store ? storeState(store) : null;
  return (
    <>
      {st && st.tone !== 'open' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <Moon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink">{st.tone === 'closed' ? 'Your store is closed' : 'Your store is outside business hours'}</p>
            <p className="text-xs text-muted">
              {st.tone === 'closed' ? 'Customers can browse your menu but can’t place orders.' : `${st.hint}. You can change your hours in store settings.`}
            </p>
          </div>
          {st.tone === 'closed' ? (
            <button
              onClick={toggle}
              disabled={busy}
              className="inline-flex h-9 items-center rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              Open store
            </button>
          ) : (
            <LinkButton to="/vendor/settings?tab=operations" variant="outline" size="sm">
              Business hours
            </LinkButton>
          )}
        </div>
      )}
      {pending > 0 && (
        <Link
          to="/vendor/orders?status=pending"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 transition hover:bg-amber-100/70"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
            <BellRing className="h-5 w-5" />
            <span className="absolute -right-0.5 -top-0.5 h-3 w-3 animate-ping rounded-full bg-rose-500" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-900">{plural(pending, 'new order')} waiting for confirmation</p>
            <p className="text-xs text-amber-800/80">Accept them quickly — customers are waiting.</p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-amber-700" />
        </Link>
      )}
    </>
  );
}

function ChartTip({ active, payload, label, metric }: { active?: boolean; payload?: Array<{ value?: number | string }>; label?: string | number; metric: Metric }) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0]?.value) || 0;
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lift">
      <p className="font-medium text-muted">{dayjs(String(label)).format('ddd, MMM D')}</p>
      <p className="mt-0.5 text-sm font-bold text-ink">
        {metric === 'orders' ? plural(v, 'order') : money(v)}
        <span className="ml-1 text-xs font-medium text-muted">{METRIC_LABEL[metric].toLowerCase()}</span>
      </p>
    </div>
  );
}

function SalesChart({ data, days, setDays, loading }: { data?: DashboardData; days: '7' | '30'; setDays: (d: '7' | '30') => void; loading: boolean }) {
  const [metric, setMetric] = useState<Metric>('sales');
  const totals = useMemo(() => {
    const s = data?.series || [];
    return { sales: s.reduce((a, r) => a + r.sales, 0), earning: s.reduce((a, r) => a + r.earning, 0), orders: s.reduce((a, r) => a + r.orders, 0) };
  }, [data]);
  // The last point is always "today" on the server; label days from the end so the axis matches the local calendar.
  const series = useMemo(() => {
    const s = data?.series || [];
    return s.map((r, i) => ({ ...r, day: dayjs().subtract(s.length - 1 - i, 'day').format('YYYY-MM-DD') }));
  }, [data]);
  const fmt = (v: number) => (metric === 'orders' ? num(v) : moneyCompact(v));
  return (
    <Card className="lg:col-span-2">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-ink">
            <TrendingUp className="h-4 w-4 text-brand-600" /> {METRIC_LABEL[metric]} · last {days} days
          </h3>
          <div className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {loading ? <Skeleton className="h-8 w-28" /> : metric === 'orders' ? num(totals.orders) : money(totals[metric])}
          </div>
          <p className="text-xs text-muted">From delivered orders</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            size="sm"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'sales', label: 'Sales' },
              { value: 'earning', label: 'Earnings' },
              { value: 'orders', label: 'Orders' },
            ]}
          />
          <SegmentedControl
            size="sm"
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: '7D' },
              { value: '30', label: '30D' },
            ]}
          />
        </div>
      </div>
      <div className="h-64 w-full">
        {loading || !data ? (
          <Skeleton className="h-full w-full" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="vendor-sales-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#eef2f5" vertical={false} />
              <XAxis
                dataKey="day"
                tickFormatter={(v: string) => (days === '7' ? dayjs(v).format('ddd') : shortDate(v))}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tickFormatter={(v: number) => fmt(v)}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={56}
                allowDecimals={metric !== 'orders'}
              />
              <Tooltip content={<ChartTip metric={metric} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '4 4' }} />
              <Area
                type="monotone"
                dataKey={metric}
                stroke="#059669"
                strokeWidth={2}
                fill="url(#vendor-sales-fill)"
                activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff', fill: '#059669' }}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}

const STATUS_ROWS: Array<{ key: keyof DashboardData['counts']; group: string; label: string; bar: string }> = [
  { key: 'pending', group: 'pending', label: 'New', bar: 'bg-amber-500' },
  { key: 'confirmed', group: 'confirmed', label: 'Confirmed', bar: 'bg-blue-500' },
  { key: 'processing', group: 'processing', label: 'Preparing', bar: 'bg-violet-500' },
  { key: 'handover', group: 'handover', label: 'Ready for pickup', bar: 'bg-sky-500' },
  { key: 'picked_up', group: 'picked_up', label: 'On the way', bar: 'bg-orange-500' },
  { key: 'delivered', group: 'delivered', label: 'Delivered', bar: 'bg-emerald-500' },
  { key: 'canceled', group: 'canceled', label: 'Canceled', bar: 'bg-rose-500' },
  { key: 'refunded', group: 'refund', label: 'Refunds', bar: 'bg-slate-400' },
];

function StatusBreakdown({ data }: { data?: DashboardData }) {
  const navigate = useNavigate();
  const total = data?.counts.total || 0;
  return (
    <Card>
      <CardHeader title="Orders by status" subtitle={data ? `${plural(total, 'order')} all-time` : ' '} />
      {!data ? (
        <div className="space-y-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-1">
          {STATUS_ROWS.map((r) => {
            const v = data.counts[r.key];
            const pct = total ? (v / total) * 100 : 0;
            return (
              <button
                key={r.key}
                onClick={() => navigate(`/vendor/orders?status=${r.group}`)}
                className="block w-full rounded-xl px-2 py-1.5 text-left transition hover:bg-slate-50"
              >
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span className={cn('h-2 w-2 rounded-full', r.bar)} />
                    {r.label}
                  </span>
                  <span className="font-bold tabular-nums text-ink">{num(v)}</span>
                </span>
                <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <span className={cn('block h-full rounded-full', r.bar)} style={{ width: `${v ? Math.max(pct, 2) : 0}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function RecentOrders({ data }: { data?: DashboardData }) {
  return (
    <Card className="lg:col-span-2" padded={false}>
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <h3 className="text-base font-bold text-ink">Recent orders</h3>
          <p className="mt-0.5 text-sm text-muted">The latest orders placed at your store</p>
        </div>
        <LinkButton to="/vendor/orders" variant="link" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
          View all
        </LinkButton>
      </div>
      {!data ? (
        <div className="space-y-3 px-5 pb-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : data.recentOrders.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title="No orders yet" description="New orders will show up here the moment customers place them." className="py-10" />
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {data.recentOrders.map((o) => (
            <li key={o.id}>
              <Link to={`/vendor/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                <Avatar src={o.customer?.avatar} name={o.customer?.name} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-bold text-ink">#{o.code}</span>
                    <span className="truncate text-muted">{o.customer?.name}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span>{timeAgo(o.createdAt)}</span>
                    <span>·</span>
                    <span>{plural(itemCount(o), 'item')}</span>
                    <OrderTypeBadge order={o} className="hidden sm:inline-flex" />
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-bold text-ink">{money(o.total)}</span>
                  <StatusBadge status={o.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TopItems({ data }: { data?: DashboardData }) {
  const items = (data?.topItems || []).filter((i) => i.orderCount > 0);
  return (
    <Card>
      <CardHeader
        title="Top selling items"
        subtitle="By units sold"
        action={
          <LinkButton to="/vendor/items" variant="link" size="sm">
            All items
          </LinkButton>
        }
      />
      {!data ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Package />} title="No sales yet" description="Your best sellers will appear here after your first deliveries." className="py-8" />
      ) : (
        <ol className="space-y-3">
          {items.map((it, i) => (
            <li key={it.id}>
              <Link to={`/vendor/items/${it.id}`} className="group flex items-center gap-3">
                <span className="w-4 shrink-0 text-center text-xs font-bold text-slate-400">{i + 1}</span>
                <Img src={it.image} alt={it.name} className="h-11 w-11 shrink-0 rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink group-hover:text-brand-700">{it.name}</span>
                  <span className="block text-xs text-muted">{money(it.finalPrice)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-bold tabular-nums text-ink">{num(it.orderCount)}</span>
                  <span className="block text-[11px] text-muted">sold</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
