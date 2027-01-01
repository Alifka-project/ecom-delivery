import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ClipboardList, FilterX, Package, ShoppingBag, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money, num, PAYMENT_STATUS_TONE, paymentLabel, timeAgo } from '@/lib/format';
import type { Order } from '@/lib/types';
import { useDebounce } from '@/hooks/useUtils';
import { Badge, Button, Card, Chip, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, StatusBadge, Tabs, type Column } from '@/components/ui';
import { DateRangeInputs, dayParam, isDay, ModuleSelect, ModuleTag, useQueryState, ZoneSelect } from './ops/shared';
import type { AdminOrderList } from './ops/types';

const TABS: Array<{ value: string; label: string; countKey?: string }> = [
  { value: 'all', label: 'All', countKey: 'all' },
  { value: 'running', label: 'Running', countKey: 'running' },
  { value: 'unassigned', label: 'Unassigned', countKey: 'unassigned' },
  { value: 'pending', label: 'Pending', countKey: 'pending' },
  { value: 'confirmed', label: 'Confirmed', countKey: 'confirmed' },
  { value: 'processing', label: 'Preparing', countKey: 'processing' },
  { value: 'handover', label: 'Ready for pickup', countKey: 'handover' },
  { value: 'picked_up', label: 'On the way', countKey: 'picked_up' },
  { value: 'delivered', label: 'Delivered', countKey: 'delivered' },
  { value: 'canceled', label: 'Canceled', countKey: 'canceled' },
  { value: 'refund', label: 'Refunds', countKey: 'refund' },
  // The API's "scheduled" count ignores the scheduled date, so no count bubble for it.
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'awaiting_payment', label: 'Awaiting payment', countKey: 'awaiting_payment' },
];

const LIMIT = 20;

export default function OrdersPage() {
  const navigate = useNavigate();
  const { get, set } = useQueryState();
  const status = TABS.some((t) => t.value === get('status')) ? get('status') : 'all';
  const moduleId = Number(get('module')) || undefined;
  const zoneId = Number(get('zone')) || undefined;
  // Deep-link filters (e.g. from a rider or store page): ?rider=ID, ?store=ID
  const riderId = Number(get('rider')) || undefined;
  const storeId = Number(get('store')) || undefined;
  const qParam = get('q');
  const from = isDay(get('from')) ? get('from') : '';
  const to = isDay(get('to')) ? get('to') : '';
  const page = Math.max(1, Number(get('page')) || 1);

  // Search box: local state, pushed to the URL after a short pause.
  const [search, setSearch] = useState(qParam);
  const debounced = useDebounce(search.trim(), 350);
  const pushed = useRef(qParam);
  useEffect(() => {
    if (debounced === pushed.current) return;
    pushed.current = debounced;
    set({ q: debounced });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (qParam !== pushed.current) {
      pushed.current = qParam;
      setSearch(qParam);
    }
  }, [qParam]);

  const q = useQuery({
    queryKey: ['admin', 'orders', 'list', { status, moduleId, zoneId, riderId, storeId, q: qParam, from, to, page }],
    queryFn: () =>
      api.get<AdminOrderList>('/admin/orders', {
        status: status === 'all' ? undefined : status,
        moduleId,
        zoneId,
        deliveryManId: riderId,
        storeId,
        q: qParam,
        from: dayParam(from),
        to: dayParam(to),
        page,
        limit: LIMIT,
      }),
    placeholderData: keepPreviousData,
  });

  const filtered = !!(moduleId || zoneId || riderId || storeId || qParam || from || to);
  const clearFilters = () => {
    pushed.current = '';
    setSearch('');
    set({ module: null, zone: null, rider: null, store: null, q: null, from: null, to: null });
  };
  const sample = q.data?.data[0];
  const riderName = riderId && sample?.deliveryMan?.id === riderId ? sample.deliveryMan.name : undefined;
  const storeName = storeId && sample?.store?.id === storeId ? sample.store.name : undefined;

  const columns: Column<Order>[] = [
    {
      key: 'code',
      header: 'Order',
      render: (o) => (
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            #{o.code}
            {o.orderType === 'parcel' && <Package className="h-3.5 w-3.5 text-slate-400" aria-label="Parcel" />}
            {o.orderType === 'takeaway' && <ShoppingBag className="h-3.5 w-3.5 text-slate-400" aria-label="Takeaway" />}
            {o.scheduledAt && <CalendarClock className="h-3.5 w-3.5 text-violet-500" aria-label="Scheduled" />}
          </p>
          <p className="text-xs capitalize text-muted">{o.orderType}</p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (o) => (
        <div className="whitespace-nowrap">
          <p className="text-slate-700">{dateTime(o.createdAt)}</p>
          <p className="text-xs text-muted">{o.scheduledAt ? `For ${dateTime(o.scheduledAt)}` : timeAgo(o.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (o) => (
        <div className="max-w-[170px]">
          <p className="truncate font-medium text-ink">{o.customer?.name || '—'}</p>
          <p className="truncate text-xs text-muted">{o.customer?.phone}</p>
        </div>
      ),
    },
    {
      key: 'store',
      header: 'Store',
      render: (o) => <span className="block max-w-[180px] truncate text-slate-700">{o.store?.name || (o.orderType === 'parcel' ? 'Parcel delivery' : '—')}</span>,
    },
    { key: 'module', header: 'Module', render: (o) => <ModuleTag module={o.module} /> },
    {
      key: 'rider',
      header: 'Rider',
      render: (o) =>
        o.orderType === 'takeaway' ? (
          <span className="text-xs text-muted">Pickup</span>
        ) : o.deliveryMan ? (
          <span className="block max-w-[140px] truncate text-slate-700">{o.deliveryMan.name}</span>
        ) : ['canceled', 'failed', 'awaiting_payment'].includes(o.status) ? (
          <span className="text-muted">—</span>
        ) : (
          <Badge tone="red">Unassigned</Badge>
        ),
    },
    { key: 'total', header: 'Total', align: 'right', render: (o) => <span className="font-semibold tabular-nums text-ink">{money(o.total)}</span> },
    {
      key: 'payment',
      header: 'Payment',
      render: (o) => (
        <div className="whitespace-nowrap">
          <p className="text-slate-700">{paymentLabel(o.paymentMethod)}</p>
          <Badge tone={PAYMENT_STATUS_TONE[o.paymentStatus] || 'gray'} className="mt-0.5 capitalize">
            {o.paymentStatus}
          </Badge>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
  ];

  const data = q.data;
  const counts = data?.counts;
  const start = data && data.total ? (data.page - 1) * data.limit + 1 : 0;
  const end = data ? Math.min(data.total, data.page * data.limit) : 0;

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Every order across stores, modules and zones — updates live."
        actions={
          filtered && (
            <Button variant="ghost" size="sm" leftIcon={<FilterX className="h-4 w-4" />} onClick={clearFilters}>
              Clear filters
            </Button>
          )
        }
      />

      <Card className="mb-4" padded={false}>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.8fr)]">
          <SearchInput value={search} onChange={setSearch} placeholder="Order code, customer, phone or store" className="sm:col-span-2 xl:col-span-1" />
          <ModuleSelect value={moduleId} onChange={(id) => set({ module: id })} />
          <ZoneSelect value={zoneId} onChange={(id) => set({ zone: id })} />
          <DateRangeInputs from={from} to={to} onChange={(r) => set({ from: r.from, to: r.to })} className="sm:col-span-2 xl:col-span-1" />
        </div>
        {(riderId || storeId) && (
          <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
            {riderId && (
              <Chip active onClick={() => set({ rider: null })} icon={<X className="h-3.5 w-3.5" />}>
                Rider: {riderName || `#${riderId}`}
              </Chip>
            )}
            {storeId && (
              <Chip active onClick={() => set({ store: null })} icon={<X className="h-3.5 w-3.5" />}>
                Store: {storeName || `#${storeId}`}
              </Chip>
            )}
          </div>
        )}
      </Card>

      <Tabs
        className="mb-4"
        value={status}
        onChange={(v) => set({ status: v === 'all' ? null : v })}
        items={TABS.map((t) => ({ value: t.value, label: t.label, count: t.countKey && counts ? counts[t.countKey] ?? 0 : undefined }))}
      />

      {q.isError && !data ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <div className={cn('transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
          <DataTable
            columns={columns}
            rows={data?.data}
            loading={q.isLoading}
            rowKey={(o) => o.id}
            onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
            empty={
              filtered ? (
                <EmptyState
                  icon={<FilterX />}
                  title="No orders match these filters"
                  description="Try a different search, date range or zone."
                  action={
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon={<ClipboardList />} title={status === 'all' ? 'No orders yet' : 'No orders in this status'} description="Orders appear here the moment they're placed." />
              )
            }
          />
          {data && data.total > 0 && (
            <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
              <p className="text-sm text-muted">
                Showing {num(start)}–{num(end)} of {num(data.total)}
              </p>
              <Pagination
                page={data.page}
                pages={data.pages}
                onChange={(p) => {
                  set({ page: p === 1 ? null : p });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
