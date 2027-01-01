import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ClipboardList, SearchX } from 'lucide-react';
import {
  Avatar, Card, Chip, DataTable, EmptyState, ErrorState, Pagination, PageHeader, SearchInput, Skeleton, StatusBadge, Tabs, type Column,
} from '@/components/ui';
import { useDebounce, useNow } from '@/hooks/useUtils';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, plural, timeAgo } from '@/lib/format';
import { useSocketConnected } from '@/lib/socket';
import type { Order } from '@/lib/types';
import { itemCount, OrderTypeBadge, PaymentInfo } from './helpers';
import { OrderQuickActions, useOrderFlow, type OrderFlow } from './components/OrderFlow';
import type { OrderGroup, VendorOrdersPage } from './types';

type Tab = OrderGroup | 'all';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'New' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Preparing' },
  { value: 'handover', label: 'Ready' },
  { value: 'picked_up', label: 'On the way' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'refund', label: 'Refunds' },
];

const EMPTY: Partial<Record<Tab, { title: string; description: string }>> = {
  all: { title: 'No orders yet', description: 'Orders placed at your store will appear here in real time.' },
  pending: { title: 'No new orders', description: 'New orders show up here instantly — you’ll hear a chime when one arrives.' },
  confirmed: { title: 'Nothing confirmed', description: 'Orders you accept move here until you start preparing them.' },
  processing: { title: 'Nothing in the kitchen', description: 'Orders you are preparing appear here.' },
  handover: { title: 'Nothing waiting for pickup', description: 'Orders marked ready wait here for the rider or customer.' },
  picked_up: { title: 'No orders on the way', description: 'Orders picked up by a rider appear here until delivered.' },
  delivered: { title: 'No delivered orders', description: 'Completed orders will be listed here.' },
  canceled: { title: 'No canceled orders', description: 'Great — nothing has been canceled.' },
  refund: { title: 'No refund requests', description: 'Refund requests and refunded orders appear here.' },
};

const LIMIT = 15;

export default function OrdersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('status')) ? params.get('status') : 'all') as Tab;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') || '';
  const scheduled = params.get('scheduled') === '1';
  const [search, setSearch] = useState(q);
  const debounced = useDebounce(search, 350);
  const live = useSocketConnected();
  const flow = useOrderFlow();
  useNow(30_000); // re-render so "x min ago" stays current

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (debounced.trim() !== q) update({ q: debounced.trim() || null, page: null });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the box in sync when the URL changes from outside (back/forward, links)
  useEffect(() => {
    if (q !== search.trim()) setSearch(q);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useQuery({
    queryKey: ['vendor', 'orders', tab, q, scheduled, page],
    queryFn: () =>
      api.get<VendorOrdersPage>('/vendor/orders', { status: tab === 'all' ? undefined : tab, q: q || undefined, scheduled: scheduled ? 1 : undefined, page, limit: LIMIT }),
  });
  const data = query.data;
  const counts = data?.counts;
  const allCount = counts ? TABS.filter((t) => t.value !== 'all').reduce((s, t) => s + (counts[t.value as OrderGroup] || 0), 0) : undefined;
  const rows = data?.data;
  const empty = EMPTY[tab] || EMPTY.all!;
  const open = (o: Order) => navigate(`/vendor/orders/${o.id}`);

  const columns: Column<Order>[] = [
    {
      key: 'order',
      header: 'Order',
      render: (o) => (
        <div className="min-w-0">
          <Link to={`/vendor/orders/${o.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-ink hover:text-brand-700">
            #{o.code}
          </Link>
          <p className="text-xs text-muted">{timeAgo(o.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (o) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar src={o.customer?.avatar} name={o.customer?.name} size={32} />
          <div className="min-w-0">
            <p className="max-w-[160px] truncate font-medium text-ink">{o.customer?.name || 'Customer'}</p>
            <p className="text-xs text-muted">{plural(itemCount(o), 'item')}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      render: (o) => (
        <div>
          <p className="font-bold text-ink">{money(o.total)}</p>
          <PaymentInfo order={o} compact className="mt-1" />
        </div>
      ),
    },
    { key: 'type', header: 'Type', render: (o) => <OrderTypeBadge order={o} className="max-w-[180px]" /> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (o) => <OrderQuickActions order={o} flow={flow} compact className="justify-end" />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle={
          <span className="inline-flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full', live ? 'bg-emerald-500' : 'bg-slate-300')} />
            {live ? 'Live — new orders appear automatically' : 'Connecting to live updates…'}
          </span>
        }
      />

      <Tabs
        value={tab}
        onChange={(v) => update({ status: v === 'all' ? null : v, page: null })}
        items={TABS.map((t) => ({ value: t.value, label: t.label, count: t.value === 'all' ? allCount : counts?.[t.value as OrderGroup] }))}
        className="mb-4"
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Search order #, customer name or phone" className="min-w-0 flex-1 sm:max-w-sm" />
        <Chip active={scheduled} onClick={() => update({ scheduled: scheduled ? null : '1', page: null })} icon={<CalendarClock className="h-4 w-4" />}>
          Scheduled
        </Chip>
        {data && <span className="ml-auto hidden text-sm text-muted sm:block">{plural(data.total, 'order')}</span>}
      </div>

      {query.isError && !data ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (
        <>
          {/* desktop */}
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              rows={rows}
              loading={query.isLoading}
              rowKey={(o) => o.id}
              onRowClick={open}
              empty={<ListEmpty q={q} scheduled={scheduled} empty={empty} />}
            />
          </div>
          {/* phones */}
          <div className="space-y-3 md:hidden">
            {query.isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}
            {rows?.map((o) => <OrderCard key={o.id} order={o} flow={flow} onOpen={() => open(o)} />)}
            {rows && rows.length === 0 && (
              <Card padded={false}>
                <ListEmpty q={q} scheduled={scheduled} empty={empty} />
              </Card>
            )}
          </div>
          {data && <Pagination page={data.page} pages={data.pages} onChange={(p) => update({ page: p > 1 ? String(p) : null })} className="mt-5" />}
        </>
      )}
      {flow.element}
    </div>
  );
}

function ListEmpty({ q, scheduled, empty }: { q: string; scheduled: boolean; empty: { title: string; description: string } }) {
  if (q || scheduled) {
    return (
      <EmptyState
        icon={<SearchX />}
        title="No matching orders"
        description={q ? `Nothing matches “${q}”. Try an order number, customer name or phone.` : 'No scheduled orders in this list.'}
        className="py-10"
      />
    );
  }
  return <EmptyState icon={<ClipboardList />} title={empty.title} description={empty.description} className="py-10" />;
}

function OrderCard({ order: o, flow, onOpen }: { order: Order; flow: OrderFlow; onOpen: () => void }) {
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className={cn(
        'cursor-pointer rounded-2xl border bg-white p-4 shadow-soft transition active:scale-[0.995]',
        o.status === 'pending' ? 'border-amber-300 ring-4 ring-amber-100' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-ink">#{o.code}</span>
            <StatusBadge status={o.status} />
          </p>
          <p className="mt-1 truncate text-sm text-muted">
            {o.customer?.name || 'Customer'} · {plural(itemCount(o), 'item')} · {timeAgo(o.createdAt)}
          </p>
        </div>
        <p className="shrink-0 text-base font-bold text-ink">{money(o.total)}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <OrderTypeBadge order={o} />
        <PaymentInfo order={o} compact />
      </div>
      <OrderQuickActions order={o} flow={flow} compact full className="mt-3 [&:empty]:hidden" />
    </div>
  );
}
