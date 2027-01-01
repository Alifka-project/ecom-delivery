import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { BarChart3, CircleDollarSign, ClipboardList, Download, Landmark, Receipt, Store as StoreIcon } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, moneyCompact, num, paymentLabel } from '@/lib/format';
import { useAppConfig } from '@/hooks/useConfig';
import { Avatar, Button, Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, KeyValue, PageHeader, Pagination, SegmentedControl, Skeleton, StatCard, type Column } from '@/components/ui';
import { CHART, ChartLegend, ColumnsChart, seriesRows, ShareList, TrendChart } from './ops/charts';
import { DateRangeInputs, dayParam, daysAgoStr, downloadWithAuth, isDay, ModuleSelect, todayStr, useQueryState } from './ops/shared';
import type { ReportData } from './ops/types';

type StoreRow = ReportData['byStore'][number];

const PRESETS = [
  { key: '7', label: '7 days', range: () => ({ from: daysAgoStr(6), to: todayStr() }) },
  { key: '30', label: '30 days', range: () => ({ from: daysAgoStr(29), to: todayStr() }) },
  { key: '90', label: '90 days', range: () => ({ from: daysAgoStr(89), to: todayStr() }) },
  { key: 'month', label: 'This month', range: () => ({ from: dayjs().startOf('month').format('YYYY-MM-DD'), to: todayStr() }) },
  {
    key: 'last-month',
    label: 'Last month',
    range: () => ({ from: dayjs().subtract(1, 'month').startOf('month').format('YYYY-MM-DD'), to: dayjs().subtract(1, 'month').endOf('month').format('YYYY-MM-DD') }),
  },
];

const PAYMENT_COLOR: Record<string, string> = { cod: CHART.emerald, wallet: CHART.blue, digital: CHART.orange };
const STORE_PAGE = 10;

export default function ReportsPage() {
  const { modules } = useAppConfig();
  const { get, set } = useQueryState();
  const defaultRange = PRESETS[1].range();
  const from = isDay(get('from')) ? get('from') : defaultRange.from;
  const to = isDay(get('to')) ? get('to') : defaultRange.to;
  const moduleId = Number(get('module')) || undefined;
  const [chart, setChart] = useState<'revenue' | 'orders'>('revenue');
  const [storePage, setStorePage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const invalidRange = dayjs(from).isAfter(dayjs(to));
  const days = dayjs(to).diff(dayjs(from), 'day') + 1;
  const activePreset = PRESETS.find((p) => {
    const r = p.range();
    return r.from === from && r.to === to;
  })?.key;

  const q = useQuery({
    queryKey: ['admin', 'reports', from, to, moduleId ?? 'all'],
    queryFn: () => api.get<ReportData>('/admin/reports', { from: dayParam(from), to: dayParam(to), moduleId }),
    enabled: !invalidRange,
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const rows = useMemo(() => (d ? seriesRows(d.series, from) : []), [d, from]);
  const moduleName = modules.find((m) => m.id === moduleId)?.name;

  const setRange = (r: { from: string; to: string }) => {
    setStorePage(1);
    set({ from: r.from, to: r.to });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadWithAuth('/admin/reports/orders.csv', { from: dayParam(from), to: dayParam(to), moduleId }, `orders-${from}-to-${to}${moduleName ? `-${moduleName.toLowerCase()}` : ''}.csv`);
      toast.success('Export ready — check your downloads');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const storeColumns: Column<StoreRow>[] = [
    {
      key: 'store',
      header: 'Store',
      render: (s) => (
        <Link to={`/admin/stores/${s.id}`} className="flex items-center gap-3 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
          <Avatar src={s.logo} name={s.name} size={34} rounded="xl" />
          <span className="max-w-[220px] truncate font-semibold">{s.name}</span>
        </Link>
      ),
    },
    { key: 'orders', header: 'Orders', align: 'right', render: (s) => <span className="tabular-nums">{num(s.orders)}</span> },
    { key: 'sales', header: 'Sales', align: 'right', render: (s) => <span className="font-semibold tabular-nums text-ink">{money(s.sales)}</span> },
    { key: 'commission', header: 'Commission', align: 'right', render: (s) => <span className="tabular-nums">{money(s.commission)}</span> },
    { key: 'earning', header: 'Store earning', align: 'right', render: (s) => <span className="tabular-nums">{money(s.storeEarning)}</span> },
    {
      key: 'share',
      header: 'Share of sales',
      render: (s) => {
        const pct = d && d.summary.sales > 0 ? (s.sales / d.summary.sales) * 100 : 0;
        return (
          <div className="flex min-w-[120px] items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(pct, s.sales > 0 ? 2 : 0)}%` }} />
            </div>
            <span className="w-10 text-right text-xs tabular-nums text-muted">{pct.toFixed(pct < 10 ? 1 : 0)}%</span>
          </div>
        );
      },
    },
  ];
  const storePages = d ? Math.max(1, Math.ceil(d.byStore.length / STORE_PAGE)) : 1;
  const storeRows = d?.byStore.slice((storePage - 1) * STORE_PAGE, storePage * STORE_PAGE);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`${dayjs(from).format('MMM D, YYYY')} – ${dayjs(to).format('MMM D, YYYY')} · ${moduleName || 'All modules'}`}
        actions={
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} loading={exporting} disabled={invalidRange} onClick={exportCsv}>
            Export orders CSV
          </Button>
        }
      />

      <Card className="mb-6" padded={false}>
        <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            {PRESETS.map((p) => (
              <Chip key={p.key} active={activePreset === p.key} onClick={() => setRange(p.range())}>
                {p.label}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px] xl:ml-auto xl:w-[560px]">
            <DateRangeInputs from={from} to={to} onChange={(r) => isDay(r.from) && isDay(r.to) && setRange(r)} />
            <ModuleSelect
              value={moduleId}
              onChange={(id) => {
                setStorePage(1);
                set({ module: id });
              }}
            />
          </div>
        </div>
        {invalidRange && <p className="border-t border-line px-4 py-2.5 text-sm font-medium text-rose-600">The start date must be on or before the end date.</p>}
      </Card>

      {invalidRange ? null : q.isLoading ? (
        <ReportSkeleton />
      ) : q.isError || !d ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <div className={cn('space-y-6 transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Gross sales" value={moneyCompact(d.summary.sales)} icon={<CircleDollarSign />} tone="green" hint={`${num(d.summary.delivered)} completed orders`} />
            <StatCard label="Admin earnings" value={moneyCompact(d.summary.adminEarning)} icon={<Landmark />} tone="violet" hint="Commissions + fees − platform coupons" />
            <StatCard
              label="Orders placed"
              value={num(d.summary.orders)}
              icon={<ClipboardList />}
              tone="blue"
              hint={`${num(d.summary.canceled)} canceled · ${num(d.summary.refunded)} refunded`}
            />
            <StatCard label="Average order" value={money(d.summary.averageOrder)} icon={<Receipt />} tone="amber" hint={`Over ${num(days)} ${days === 1 ? 'day' : 'days'}`} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-2">
              <CardHeader
                title={chart === 'revenue' ? 'Sales & earnings by day' : 'Orders by day'}
                subtitle={chart === 'revenue' ? 'Completed orders' : 'Placed vs delivered'}
                action={
                  <SegmentedControl
                    size="sm"
                    value={chart}
                    onChange={setChart}
                    options={[
                      { value: 'revenue', label: 'Revenue' },
                      { value: 'orders', label: 'Orders' },
                    ]}
                  />
                }
              />
              {chart === 'revenue' ? (
                <>
                  <ChartLegend
                    className="mb-3"
                    series={[
                      { key: 'sales', label: 'Gross sales', color: CHART.emerald },
                      { key: 'earning', label: 'Admin earnings', color: CHART.blue },
                    ]}
                  />
                  <TrendChart
                    data={rows}
                    height={300}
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
                    height={300}
                    series={[
                      { key: 'orders', label: 'Placed', color: CHART.blue },
                      { key: 'delivered', label: 'Delivered', color: CHART.emerald },
                    ]}
                  />
                </>
              )}
            </Card>

            <Card>
              <CardHeader title="Where the money goes" subtitle="Completed orders in this period" />
              <KeyValue
                rows={[
                  ['Item sales', money(d.summary.itemSales)],
                  ['Discounts (items + coupons)', money(-d.summary.discounts)],
                  ['Tax collected', money(d.summary.tax)],
                  ['Delivery fees', money(d.summary.deliveryFees)],
                  d.summary.serviceFees > 0 && ['Service fees', money(d.summary.serviceFees)],
                  ['Rider tips', money(d.summary.tips)],
                  [<span className="font-semibold text-ink">Gross sales</span>, <span className="font-bold">{money(d.summary.sales)}</span>],
                ]}
              />
              <div className="my-2 border-t border-dashed border-line" />
              <KeyValue
                rows={[
                  ['Store commission', money(d.summary.commission)],
                  ['Delivery margin (after free delivery)', money(d.summary.deliveryCommission)],
                  ['Paid to stores', money(d.summary.storeEarning)],
                  ['Paid to riders', money(d.summary.driverEarning)],
                ]}
              />
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader title="Payment methods" subtitle="Completed orders by how customers paid" />
              <ShareList
                rows={d.byPayment.map((p) => ({
                  key: p.method,
                  label: paymentLabel(p.method),
                  color: PAYMENT_COLOR[p.method] || CHART.blue,
                  value: p.amount,
                  sub: `${num(p.orders)} ${p.orders === 1 ? 'order' : 'orders'}`,
                }))}
              />
            </Card>
            <Card>
              <CardHeader title="Modules" subtitle="Sales by business module" />
              <ShareList
                rows={d.byModule
                  .slice()
                  .sort((a, b) => b.sales - a.sales)
                  .map((m) => ({ key: m.id, label: m.name, color: m.color, value: m.sales, sub: `${num(m.orders)} ${m.orders === 1 ? 'order' : 'orders'}` }))}
              />
            </Card>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-ink">Store performance</h3>
                <p className="text-sm text-muted">
                  {num(d.byStore.length)} {d.byStore.length === 1 ? 'store' : 'stores'} with completed orders, by sales
                </p>
              </div>
            </div>
            <DataTable
              columns={storeColumns}
              rows={storeRows}
              rowKey={(s) => s.id}
              empty={<EmptyState icon={<StoreIcon />} title="No completed store orders" description="Pick a longer date range or another module." className="py-10" />}
            />
            <Pagination className="mt-4" page={storePage} pages={storePages} onChange={setStorePage} />
          </div>
        </div>
      )}
    </>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Skeleton className="h-[400px] rounded-2xl lg:col-span-2" />
        <Skeleton className="h-[400px] rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
      <div className="flex items-center gap-2 text-sm text-muted">
        <BarChart3 className="h-4 w-4" /> Crunching the numbers…
      </div>
    </div>
  );
}
