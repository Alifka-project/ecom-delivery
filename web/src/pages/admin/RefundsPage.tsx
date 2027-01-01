import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Phone, RotateCcw, Store as StoreIcon } from 'lucide-react';
import { api, assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, dateTime, money, num, paymentLabel, timeAgo } from '@/lib/format';
import { useSocketEvent } from '@/lib/socket';
import type { AppNotification, Paged } from '@/lib/types';
import { Badge, Card, EmptyState, ErrorState, Img, PageHeader, Pagination, Tabs } from '@/components/ui';
import { RefundDecision } from './ops/RefundDecision';
import { CardGridSkeleton, useQueryState } from './ops/shared';
import type { RefundRow } from './ops/types';

const STATUSES = ['pending', 'approved', 'rejected'] as const;
type RefundStatus = (typeof STATUSES)[number];
const LABEL: Record<RefundStatus, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const;
const LIMIT = 12;

export default function RefundsPage() {
  const qc = useQueryClient();
  const { get, set } = useQueryState();
  const status = STATUSES.find((s) => s === get('status')) || 'pending';
  const page = Math.max(1, Number(get('page')) || 1);

  // Keys contain 'orders' so refund requests refresh live with order events.
  const q = useQuery({
    queryKey: ['admin', 'orders', 'refunds', status, page],
    queryFn: () => api.get<Paged<RefundRow>>('/admin/refunds', { status, page, limit: LIMIT }),
    placeholderData: keepPreviousData,
  });
  const counts = useQueries({
    queries: STATUSES.map((s) => ({
      queryKey: ['admin', 'orders', 'refunds', 'count', s],
      queryFn: () => api.get<Paged<RefundRow>>('/admin/refunds', { status: s, limit: 1 }),
      staleTime: 30_000,
    })),
  });

  useSocketEvent<AppNotification>('notification', (n) => {
    if (n.data && 'refundId' in n.data) qc.invalidateQueries({ queryKey: ['admin', 'orders', 'refunds'] });
  });

  return (
    <>
      <PageHeader title="Refunds" subtitle="Review refund requests from customers. Approved refunds go to the customer's wallet instantly." />
      <Tabs
        className="mb-5"
        value={status}
        onChange={(v) => set({ status: v === 'pending' ? null : v })}
        items={STATUSES.map((s, i) => ({ value: s, label: LABEL[s], count: counts[i].data?.total }))}
      />

      {q.isLoading ? (
        <CardGridSkeleton />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !q.data?.data.length ? (
        <Card>
          <EmptyState
            icon={status === 'pending' ? <CheckCircle2 /> : <RotateCcw />}
            title={status === 'pending' ? 'No refunds waiting' : `No ${LABEL[status].toLowerCase()} refunds`}
            description={status === 'pending' ? 'New refund requests from customers will appear here.' : 'Refunds you review show up here for reference.'}
          />
        </Card>
      ) : (
        <div className={cn('transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {q.data.data.map((r) => (
              <RefundCard key={r.id} refund={r} />
            ))}
          </div>
          <div className="mt-5 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-muted">{num(q.data.total)} {q.data.total === 1 ? 'request' : 'requests'}</p>
            <Pagination page={q.data.page} pages={q.data.pages} onChange={(p) => set({ page: p === 1 ? null : p })} />
          </div>
        </div>
      )}
    </>
  );
}

function RefundCard({ refund: r }: { refund: RefundRow }) {
  const partial = r.status === 'approved' && r.amount < r.order.total - 0.001;
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/admin/orders/${r.order.id}`} className="inline-flex items-center gap-1 text-base font-bold text-ink hover:text-brand-700">
            #{r.order.code}
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </Link>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
            <StoreIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{r.order.storeName || 'Parcel delivery'}</span>
            {r.order.deliveredAt && <span className="shrink-0">· delivered {dateOnly(r.order.deliveredAt)}</span>}
          </p>
        </div>
        <Badge tone={TONE[r.status]} className="shrink-0">
          {LABEL[r.status]}
        </Badge>
      </div>

      <div className="mt-4 flex gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{r.reason}</p>
          {r.note ? <p className="mt-1 line-clamp-4 text-sm text-slate-600">“{r.note}”</p> : <p className="mt-1 text-sm text-muted">No extra details</p>}
        </div>
        {r.image && (
          <a href={assetUrl(r.image)} target="_blank" rel="noreferrer" className="shrink-0" aria-label="Open photo">
            <Img src={r.image} alt="Customer photo" className="h-20 w-20 rounded-xl border border-line" />
          </a>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        <div>
          <p className="text-xs text-muted">{r.status === 'approved' ? 'Refunded' : 'Requested'}</p>
          <p className="font-bold tabular-nums text-ink">
            {money(r.amount)}
            {partial && <span className="ml-1 text-xs font-medium text-muted">partial</span>}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Order total</p>
          <p className="font-semibold tabular-nums text-ink">{money(r.order.total)}</p>
          <p className="text-[11px] text-muted">{paymentLabel(r.order.paymentMethod)}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-sm">
        <div className="min-w-0">
          <Link to={`/admin/customers/${r.customer.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">
            {r.customer.name}
          </Link>
          <p className="text-xs text-muted" title={dateTime(r.createdAt)}>
            Requested {timeAgo(r.createdAt)}
          </p>
        </div>
        {r.customer.phone && (
          <a href={`tel:${r.customer.phone}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-slate-600 transition hover:bg-slate-50" aria-label="Call customer">
            <Phone className="h-4 w-4" />
          </a>
        )}
      </div>

      {r.adminNote && r.status !== 'pending' && (
        <p className="mt-3 rounded-xl border border-line px-3 py-2 text-sm text-slate-600">
          <span className="font-semibold text-ink">Note: </span>
          {r.adminNote}
        </p>
      )}

      {r.status === 'pending' && (
        <div className="mt-auto pt-4">
          <div className="border-t border-line pt-4">
            <RefundDecision refundId={r.id} amount={r.amount} orderTotal={r.order.total} orderCode={r.order.code} full />
          </div>
        </div>
      )}
    </Card>
  );
}
