import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, ClipboardList, CreditCard, MapPin, RotateCcw, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { dateTime, money, ORDER_STATUS, paymentLabel } from '@/lib/format';
import type { Order } from '@/lib/types';
import { Button, EmptyState, ErrorState, LinkButton, Skeleton, StatusBadge, Tabs } from '@/components/ui';
import { BackButton, LoadMore, usePagedList } from '../shared';
import { useRetryOrderPayment } from '../checkout/paymentShared';
import { isDeliveredLike, isRunning, itemsSummary, OrderThumb, orderTitle, statusHeadline, useReorder } from './orderShared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function OrderCard({ order: o }: { order: Order }) {
  const navigate = useNavigate();
  const { retry, busy } = useRetryOrderPayment();
  const { reorder, busyId: reorderBusy } = useReorder();
  const running = isRunning(o);
  const unpaid = o.status === 'awaiting_payment';
  const canRate = isDeliveredLike(o) && o.reviewed === false;
  const to = `/orders/${o.id}`;

  return (
    <article className={cn('group rounded-2xl border bg-white shadow-soft transition hover:shadow-lift', unpaid ? 'border-amber-200' : 'border-line')}>
      <Link to={to} className="flex gap-3.5 p-4 sm:p-5">
        <OrderThumb order={o} className="h-12 w-12 sm:h-14 sm:w-14" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-bold text-ink group-hover:text-brand-700">{orderTitle(o)}</h3>
              <p className="text-xs text-muted">
                #{o.code} · {dateTime(o.createdAt)}
                {o.module && (
                  <span className="hidden sm:inline">
                    {' '}
                    · {o.module.icon} {o.module.name}
                  </span>
                )}
              </p>
            </div>
            <StatusBadge status={o.status} className="shrink-0" />
          </div>
          <p className="mt-2 line-clamp-1 text-sm text-slate-600">{itemsSummary(o)}</p>
          {running && <p className={cn('mt-1.5 text-xs font-semibold', unpaid ? 'text-amber-700' : 'text-brand-700')}>{statusHeadline(o)}</p>}
          {o.scheduledAt && running && <p className="mt-0.5 text-xs text-muted">Scheduled for {dateTime(o.scheduledAt)}</p>}
        </div>
        <ChevronRight className="mt-1 hidden h-5 w-5 shrink-0 text-slate-300 sm:block" />
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <p className="text-sm">
          <span className="font-extrabold text-ink">{money(o.total)}</span>
          <span className="text-muted">
            {' '}
            · {paymentLabel(o.paymentMethod)}
            {o.paymentStatus === 'paid' ? ' · Paid' : o.paymentStatus === 'refunded' ? ' · Refunded' : ''}
          </span>
        </p>
        <div className="flex gap-2">
          {unpaid ? (
            <Button size="sm" leftIcon={<CreditCard className="h-4 w-4" />} loading={busy} onClick={() => retry(o.id)}>
              Pay now
            </Button>
          ) : running ? (
            <LinkButton size="sm" to={to} leftIcon={<MapPin className="h-4 w-4" />}>
              Track order
            </LinkButton>
          ) : (
            <>
              {canRate && (
                <Button size="sm" variant="soft" leftIcon={<Star className="h-4 w-4" />} onClick={() => navigate(`${to}?review=1`)}>
                  Rate
                </Button>
              )}
              {o.store && o.orderType !== 'parcel' && (
                <Button size="sm" variant="outline" loading={reorderBusy === o.id} onClick={() => reorder(o)} leftIcon={<RotateCcw className="h-4 w-4" />}>
                  Order again
                </Button>
              )}
              {o.orderType === 'parcel' && (
                <LinkButton size="sm" variant="outline" to="/parcel" leftIcon={<RotateCcw className="h-4 w-4" />}>
                  Send another
                </LinkButton>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default function OrdersPage() {
  const [sp, setSp] = useSearchParams();
  useDocumentTitle('My orders');
  const tab = sp.get('tab') === 'history' ? 'history' : 'running';
  const running = usePagedList<Order>(['orders', 'running'], '/orders', { scope: 'running' }, { limit: 10 });
  const history = usePagedList<Order>(['orders', 'history'], '/orders', { scope: 'history' }, { limit: 10, enabled: tab === 'history' });
  const list = tab === 'running' ? running : history;

  return (
    <div className="page-container max-w-4xl py-5 sm:py-8">
      <div className="mb-5 flex items-center gap-3">
        <BackButton className="lg:hidden" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">My orders</h1>
          <p className="text-sm text-muted">Track deliveries, pay for pending orders and rate past ones.</p>
        </div>
      </div>
      <Tabs
        value={tab}
        onChange={(v) => setSp(v === 'running' ? {} : { tab: v }, { replace: true })}
        items={[
          { value: 'running', label: 'Active', count: running.total || undefined },
          { value: 'history', label: 'Past orders', count: history.data ? history.total : undefined },
        ]}
        className="mb-5"
      />
      {list.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState
          icon={<ClipboardList />}
          title={tab === 'running' ? 'No active orders' : 'No past orders yet'}
          description={tab === 'running' ? 'Orders you place will show up here so you can follow them live.' : 'Delivered and canceled orders will appear here.'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <LinkButton to="/">Start shopping</LinkButton>
              {tab === 'running' && history.total === 0 && !history.data && (
                <Button variant="outline" onClick={() => setSp({ tab: 'history' }, { replace: true })}>
                  See past orders
                </Button>
              )}
            </div>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {list.rows.map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
          </div>
          <LoadMore hasNext={list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} shown={list.rows.length} total={list.total} />
        </>
      )}
      {tab === 'running' && running.rows.some((o) => o.status === 'awaiting_payment') && (
        <p className="mt-4 text-center text-xs text-muted">Unpaid orders are canceled automatically if payment isn't completed in time. {ORDER_STATUS.awaiting_payment.customer}.</p>
      )}
    </div>
  );
}
