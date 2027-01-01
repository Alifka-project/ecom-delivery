import { useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  ArrowRight, Bike, Boxes, CheckCircle2, ChevronRight, CircleDollarSign, ClipboardList, Landmark, RotateCcw, Store as StoreIcon, Truck, UserX, Users, Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, moneyCompact, num, timeAgo, type Tone } from '@/lib/format';
import { useAppConfig } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import {
  Avatar, Card, CardHeader, DataTable, EmptyState, ErrorState, Img, PageHeader, RatingPill, SegmentedControl, Skeleton, StatCard, StatusBadge, type Column,
} from '@/components/ui';
import type { Order } from '@/lib/types';
import { CHART, ChartLegend, ColumnsChart, seriesRows, ShareList, TrendChart } from './ops/charts';
import { ModuleSelect, TONE_DOT, TONE_SOFT, useQueryState } from './ops/shared';
import type { DashboardData } from './ops/types';

const PERIODS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const;

const STATUS_TILES: Array<{ key: keyof DashboardData['statusCounts']; label: string; tone: Tone }> = [
  { key: 'pending', label: 'Pending', tone: 'amber' },
  { key: 'confirmed', label: 'Confirmed', tone: 'blue' },
  { key: 'processing', label: 'Preparing', tone: 'violet' },
  { key: 'handover', label: 'Ready for pickup', tone: 'sky' },
  { key: 'picked_up', label: 'On the way', tone: 'orange' },
  { key: 'delivered', label: 'Delivered', tone: 'green' },
  { key: 'canceled', label: 'Canceled', tone: 'red' },
  { key: 'refund', label: 'Refunds', tone: 'gray' },
  { key: 'unassigned', label: 'Unassigned', tone: 'red' },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const { modules } = useAppConfig();
  const { get, set } = useQueryState();
  const moduleId = Number(get('module')) || undefined;
  const days = (['7', '30', '90'] as const).find((d) => d === get('days')) || '30';
  const [chartMode, setChartMode] = useState<'revenue' | 'orders'>('revenue');

  const q = useQuery({
    queryKey: ['admin', 'dashboard', moduleId ?? 'all', days],
    queryFn: () => api.get<DashboardData>('/admin/dashboard', { moduleId, days }),
    placeholderData: keepPreviousData,
    refetchInterval: 120_000,
  });
  const d = q.data;
  const moduleName = modules.find((m) => m.id === moduleId)?.name;
  const qs = (extra: Record<string, string>) => new URLSearchParams({ ...(moduleId ? { module: String(moduleId) } : {}), ...extra }).toString();

  const rows = useMemo(() => {
    if (!d) return [];
    return seriesRows(d.series, dayjs().subtract(d.series.length - 1, 'day').format('YYYY-MM-DD'));
  }, [d]);

  const recentColumns: Column<Order>[] = [
    {
      key: 'code',
      header: 'Order',
      render: (o) => (
        <div>
          <p className="font-semibold text-ink">#{o.code}</p>
          <p className="text-xs text-muted">{timeAgo(o.createdAt)}</p>
        </div>
      ),
    },
    { key: 'customer', header: 'Customer', render: (o) => <span className="block max-w-[160px] truncate">{o.customer?.name || '—'}</span> },
    { key: 'store', header: 'Store', render: (o) => <span className="block max-w-[180px] truncate">{o.store?.name || (o.orderType === 'parcel' ? 'Parcel delivery' : '—')}</span> },
    { key: 'total', header: 'Total', align: 'right', render: (o) => <span className="font-semibold tabular-nums">{money(o.total)}</span> },
    { key: 'status', header: 'Status', align: 'right', render: (o) => <StatusBadge status={o.status} /> },
  ];

  const header = (
    <PageHeader
      title="Dashboard"
      subtitle={`Welcome back${user?.name ? `, ${user.name.split(' ')[0]}` : ''}. Here's how ${moduleName ? `the ${moduleName} module` : 'your marketplace'} is doing.`}
      actions={
        <>
          <ModuleSelect value={moduleId} onChange={(id) => set({ module: id })} className="w-44" />
          <SegmentedControl value={days} onChange={(v) => set({ days: v === '30' ? null : v })} options={PERIODS.map((p) => ({ value: p.value, label: p.label }))} />
        </>
      }
    />
  );

  if (q.isLoading) {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }
  if (q.isError || !d) {
    return (
      <>
        {header}
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      </>
    );
  }

  const periodLabel = `last ${days} days`;
  const attention: Array<{ label: string; count: number; to: string; icon: ReactNode; tone: Tone }> = [
    { label: 'Unassigned orders', count: d.statusCounts.unassigned, to: `/admin/orders?${qs({ status: 'unassigned' })}`, icon: <UserX />, tone: 'red' },
    { label: 'Orders awaiting confirmation', count: d.statusCounts.pending, to: `/admin/orders?${qs({ status: 'pending' })}`, icon: <ClipboardList />, tone: 'amber' },
    { label: 'Refund requests', count: d.pending.refunds, to: '/admin/refunds', icon: <RotateCcw />, tone: 'orange' },
    { label: 'Withdrawal requests', count: d.pending.withdrawals, to: '/admin/withdrawals', icon: <Wallet />, tone: 'blue' },
    { label: 'Store applications', count: d.pending.stores, to: '/admin/stores?status=pending', icon: <StoreIcon />, tone: 'violet' },
    { label: 'Rider applications', count: d.pending.drivers, to: '/admin/drivers?status=pending', icon: <Bike />, tone: 'sky' },
  ];
  const attentionTotal = attention.reduce((s, a) => s + a.count, 0);
  const moduleRows = d.byModule.filter((m) => !moduleId || m.id === moduleId);

  return (
    <div className={cn('transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
      {header}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Orders" value={num(d.period.orders)} icon={<ClipboardList />} tone="blue" hint={`${periodLabel} · ${num(d.totals.orders)} all time`} />
        <StatCard label="Gross sales" value={moneyCompact(d.period.sales)} icon={<CircleDollarSign />} tone="green" hint={`Delivered, ${periodLabel} · ${moneyCompact(d.totals.revenue)} all time`} />
        <StatCard label="Admin earnings" value={moneyCompact(d.period.earning)} icon={<Landmark />} tone="violet" hint={`${periodLabel} · ${moneyCompact(d.totals.adminEarning)} all time`} />
        <StatCard
          label="Delivery margin"
          value={moneyCompact(d.totals.deliveryCommission)}
          icon={<Truck />}
          tone="orange"
          hint="All time · after rider pay & free delivery"
        />
        <StatCard label="Customers" value={num(d.totals.customers)} icon={<Users />} tone="sky" hint="Registered accounts" />
        <StatCard label="Stores" value={num(d.totals.stores)} icon={<StoreIcon />} tone="amber" hint={moduleName ? `Approved in ${moduleName}` : 'Approved and live'} />
        <StatCard label="Riders online" value={`${num(d.totals.onlineDrivers)} / ${num(d.totals.drivers)}`} icon={<Bike />} tone="green" hint={<Link to="/admin/drivers/live" className="font-semibold text-brand-700 hover:underline">Open live map</Link>} />
        <StatCard label="Items" value={num(d.totals.items)} icon={<Boxes />} tone="gray" hint={moduleName ? `Listed in ${moduleName}` : 'Listed across all stores'} />
      </div>

      {/* Chart + attention */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader
            title={chartMode === 'revenue' ? 'Sales & earnings' : 'Orders'}
            subtitle={chartMode === 'revenue' ? `Delivered orders, ${periodLabel}` : `Placed vs delivered, ${periodLabel}`}
            action={
              <SegmentedControl
                size="sm"
                value={chartMode}
                onChange={setChartMode}
                options={[
                  { value: 'revenue', label: 'Revenue' },
                  { value: 'orders', label: 'Orders' },
                ]}
              />
            }
          />
          {chartMode === 'revenue' ? (
            <>
              <ChartLegend
                className="mb-3"
                series={[
                  { key: 'sales', label: `Gross sales · ${money(d.period.sales)}`, color: CHART.emerald },
                  { key: 'earning', label: `Admin earnings · ${money(d.period.earning)}`, color: CHART.blue },
                ]}
              />
              <TrendChart
                data={rows}
                series={[
                  { key: 'sales', label: 'Gross sales', color: CHART.emerald },
                  { key: 'earning', label: 'Admin earnings', color: CHART.blue },
                ]}
              />
            </>
          ) : (
            <>
              <ChartLegend
                className="mb-3"
                series={[
                  { key: 'orders', label: 'Placed', color: CHART.blue },
                  { key: 'delivered', label: 'Delivered', color: CHART.emerald },
                ]}
              />
              <ColumnsChart
                data={rows}
                series={[
                  { key: 'orders', label: 'Placed', color: CHART.blue },
                  { key: 'delivered', label: 'Delivered', color: CHART.emerald },
                ]}
              />
            </>
          )}
        </Card>

        <Card>
          <CardHeader title="Needs attention" subtitle={attentionTotal ? `${num(attentionTotal)} items waiting for you` : 'Nothing is waiting on you'} />
          {attentionTotal === 0 ? (
            <EmptyState icon={<CheckCircle2 />} title="All caught up" description="New applications, refunds and payouts will show up here." className="py-8" />
          ) : (
            <ul className="-mx-2 space-y-0.5">
              {attention.map((a) => (
                <li key={a.label}>
                  <Link
                    to={a.to}
                    className={cn('group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-slate-50', a.count === 0 && 'opacity-55')}
                  >
                    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl [&_svg]:h-4 [&_svg]:w-4', a.count ? TONE_SOFT[a.tone] : 'bg-slate-100 text-slate-400')}>{a.icon}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{a.label}</span>
                    {a.count > 0 ? (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold tabular-nums text-white">{num(a.count)}</span>
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    )}
                    <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Orders by status */}
      <Card className="mt-6">
        <CardHeader
          title="Orders by status"
          subtitle={moduleName ? `All ${moduleName} orders` : 'All orders on the platform'}
          action={
            <Link to={`/admin/orders${moduleId ? `?${qs({})}` : ''}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
              All orders <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-9">
          {STATUS_TILES.map((t) => (
            <Link
              key={t.key}
              to={`/admin/orders?${qs({ status: t.key })}`}
              className="group rounded-2xl border border-line bg-white px-3.5 py-3 transition hover:border-slate-300 hover:shadow-soft"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', TONE_DOT[t.tone])} />
                <span className="truncate">{t.label}</span>
              </span>
              <span className="mt-1.5 block text-2xl font-bold tracking-tight text-ink">{num(d.statusCounts[t.key])}</span>
            </Link>
          ))}
        </div>
      </Card>

      {/* Breakdowns */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Sales by module" subtitle={`Delivered, ${periodLabel}`} />
          <ShareList
            rows={moduleRows
              .slice()
              .sort((a, b) => b.sales - a.sales)
              .map((m) => ({ key: m.id, label: m.name, color: m.color, value: m.sales, sub: `${num(m.orders)} ${m.orders === 1 ? 'order' : 'orders'}` }))}
          />
        </Card>

        <Card>
          <CardHeader
            title="Top stores"
            subtitle="By completed orders"
            action={
              <Link to="/admin/stores" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                View all
              </Link>
            }
          />
          {d.topStores.length === 0 ? (
            <EmptyState icon={<StoreIcon />} title="No stores yet" className="py-8" />
          ) : (
            <ul className="-mx-2">
              {d.topStores.map((s, i) => (
                <li key={s.id}>
                  <Link to={`/admin/stores/${s.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50">
                    <span className="w-4 shrink-0 text-center text-xs font-bold text-slate-400">{i + 1}</span>
                    <Avatar src={s.logo} name={s.name} size={38} rounded="xl" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{s.name}</span>
                      <span className="flex items-center gap-2 text-xs text-muted">
                        <span className="truncate">{s.module?.name}</span>
                        <RatingPill value={s.rating} />
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-bold tabular-nums text-ink">{num(s.orderCount)}</span>
                      <span className="block text-[11px] text-muted">orders</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Top items" subtitle="Most ordered" />
          {d.topItems.length === 0 ? (
            <EmptyState icon={<Boxes />} title="No items yet" className="py-8" />
          ) : (
            <ul className="space-y-1">
              {d.topItems.map((it) => (
                <li key={it.id} className="flex items-center gap-3 py-1.5">
                  <Img src={it.image} alt={it.name} className="h-10 w-10 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{it.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {it.store?.name} · {money(it.finalPrice)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold tabular-nums text-ink">{num(it.orderCount)}</span>
                    <span className="block text-[11px] text-muted">sold</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent orders + top customers */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-ink">Recent orders</h3>
            <Link to={`/admin/orders${moduleId ? `?${qs({})}` : ''}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <DataTable
            columns={recentColumns}
            rows={d.recentOrders}
            rowKey={(o) => o.id}
            onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
            empty={<EmptyState icon={<ClipboardList />} title="No orders yet" description="New orders will appear here as they come in." className="py-10" />}
          />
        </div>
        <Card>
          <CardHeader title="Top customers" subtitle={`By spend, ${periodLabel}`} />
          {d.topCustomers.length === 0 ? (
            <EmptyState icon={<Users />} title="No delivered orders yet" description="Customers who complete orders in this period appear here." className="py-8" />
          ) : (
            <ul className="-mx-2">
              {d.topCustomers.map((c) => (
                <li key={c.id}>
                  <Link to={`/admin/customers/${c.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50">
                    <Avatar src={c.avatar} name={c.name} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{c.name || `Customer #${c.id}`}</span>
                      <span className="block truncate text-xs text-muted">{c.phone || `${num(c.orders)} orders`}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-bold tabular-nums text-ink">{money(c.spent)}</span>
                      <span className="block text-[11px] text-muted">
                        {num(c.orders)} {c.orders === 1 ? 'order' : 'orders'}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Skeleton className="h-[380px] rounded-2xl lg:col-span-2" />
        <Skeleton className="h-[380px] rounded-2xl" />
      </div>
      <Skeleton className="h-40 rounded-2xl" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-72 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
