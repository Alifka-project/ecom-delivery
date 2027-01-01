import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Bike, ChevronRight, ClipboardList, LoaderCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, plural, timeOnly } from '@/lib/format';
import type { Paged } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { Button, Card, EmptyState, ErrorState, LinkButton, SegmentedControl, Skeleton, StatusBadge } from '@/components/ui';
import { ScreenTitle } from './components';
import { useActiveOrders } from './hooks';
import { driverKeys, finishedAt, isCompleted, orderEmoji, type DriverOrder } from './lib';

type Range = 'today' | 'week' | 'all';

const UNFINISHED: string[] = ['awaiting_payment', 'pending'];

const PAY_SHORT: Record<string, string> = { cod: 'Cash', wallet: 'Wallet', digital: 'Card' };

const EMPTY: Record<Range, { title: string; text: string }> = {
  today: { title: 'No deliveries today yet', text: 'Orders you complete today will show up here.' },
  week: { title: 'No deliveries this week', text: 'Nothing delivered in the last 7 days.' },
  all: { title: 'No deliveries yet', text: 'Go online and accept your first request to get started.' },
};

function dayLabel(d: dayjs.Dayjs) {
  const today = dayjs();
  if (d.isSame(today, 'day')) return 'Today';
  if (d.isSame(today.subtract(1, 'day'), 'day')) return 'Yesterday';
  return d.format(d.isSame(today, 'year') ? 'dddd, MMM D' : 'MMM D, YYYY');
}

export default function OrdersPage() {
  const [range, setRange] = useState<Range>('today');
  const { modules } = useAppConfig();
  const q = useInfiniteQuery({
    queryKey: driverKeys.history,
    queryFn: ({ pageParam }) => api.get<Paged<DriverOrder>>('/driver/orders/history', { page: pageParam, limit: 30 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const active = useActiveOrders();

  const cutoff = range === 'today' ? dayjs().startOf('day').valueOf() : range === 'week' ? dayjs().subtract(6, 'day').startOf('day').valueOf() : 0;
  const all = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  const rows = useMemo(
    () =>
      all
        // History is "everything not active", so accepted-but-unconfirmed orders leak in — those are still in progress.
        .filter((o) => !UNFINISHED.includes(o.status) && new Date(finishedAt(o)).getTime() >= cutoff)
        .sort((a, b) => new Date(finishedAt(b)).getTime() - new Date(finishedAt(a)).getTime()),
    [all, cutoff],
  );

  // The API has no date filter and sorts by last update, so keep loading pages until we're past the range start.
  const last = all[all.length - 1];
  const needsMore = range !== 'all' && !!q.hasNextPage && !!last && new Date(last.updatedAt).getTime() >= cutoff;
  const { fetchNextPage, isFetchingNextPage } = q;
  useEffect(() => {
    if (needsMore && !isFetchingNextPage) fetchNextPage();
  }, [needsMore, isFetchingNextPage, fetchNextPage]);

  const completed = rows.filter(isCompleted);
  const earned = completed.reduce((s, o) => s + (o.driverEarning ?? 0), 0);
  const groups = useMemo(() => {
    const map = new Map<string, DriverOrder[]>();
    for (const o of rows) {
      const k = dayLabel(dayjs(finishedAt(o)));
      const list = map.get(k);
      if (list) list.push(o);
      else map.set(k, [o]);
    }
    return [...map.entries()];
  }, [rows]);
  const loadingRange = q.isLoading || needsMore;
  const activeCount = active.data?.length ?? 0;

  return (
    <div>
      <ScreenTitle title="Orders" subtitle="Your delivery history and earnings per order" />

      {activeCount > 0 && (
        <Link to="/driver" className="mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-brand-600 px-4 py-3 text-white shadow-soft transition active:scale-[0.99]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Bike className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm font-semibold">{plural(activeCount, 'delivery', 'deliveries')} in progress</span>
          <ChevronRight className="h-5 w-5 opacity-80" />
        </Link>
      )}

      <SegmentedControl
        className="w-full [&>button]:h-10"
        value={range}
        onChange={setRange}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'week', label: 'Last 7 days' },
          { value: 'all', label: 'All' },
        ]}
      />

      {!q.isError && (
        <div className="mt-3 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-white py-3 text-center shadow-soft">
          {[
            { label: 'Delivered', value: String(completed.length) },
            { label: 'Earned', value: money(earned), accent: true },
            { label: 'Canceled', value: String(rows.filter((o) => o.status === 'canceled' || o.status === 'failed').length) },
          ].map((s) => (
            <div key={s.label} className="min-w-0 px-2">
              {loadingRange ? (
                <Skeleton className="mx-auto h-6 w-14" />
              ) : (
                <p className={cn('truncate text-lg font-extrabold tracking-tight', s.accent ? 'text-brand-700' : 'text-ink')}>{s.value}</p>
              )}
              <p className="mt-0.5 text-[11px] font-medium text-muted">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5">
        {q.isLoading ? (
          <Card padded={false} className="divide-y divide-line">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-11 w-11 rounded-2xl!" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-16" />
              </div>
            ))}
          </Card>
        ) : q.isError ? (
          <Card padded={false}>
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </Card>
        ) : rows.length === 0 && !needsMore ? (
          <Card padded={false}>
            <EmptyState
              icon={<ClipboardList />}
              title={EMPTY[range].title}
              description={EMPTY[range].text}
              action={
                range === 'all' ? (
                  <LinkButton to="/driver" variant="soft" size="lg">
                    Find orders
                  </LinkButton>
                ) : (
                  <Button variant="outline" size="lg" onClick={() => setRange('all')}>
                    See all deliveries
                  </Button>
                )
              }
            />
          </Card>
        ) : (
          <div className="space-y-5">
            {groups.map(([label, list]) => (
              <section key={label}>
                <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">{label}</h2>
                <Card padded={false} className="divide-y divide-line overflow-hidden">
                  {list.map((o) => (
                    <HistoryRow key={o.id} order={o} emoji={orderEmoji(o, modules)} />
                  ))}
                </Card>
              </section>
            ))}
            {(needsMore || isFetchingNextPage) && (
              <p className="flex items-center justify-center gap-2 py-2 text-sm text-muted">
                <LoaderCircle className="h-4 w-4 animate-spin" /> Loading more…
              </p>
            )}
            {range === 'all' && q.hasNextPage && !isFetchingNextPage && (
              <Button variant="outline" size="lg" full onClick={() => fetchNextPage()}>
                Load more
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function HistoryRow({ order: o, emoji }: { order: DriverOrder; emoji: string }) {
  const done = isCompleted(o);
  const title = o.orderType === 'parcel' ? `Parcel · ${o.parcelCategory?.name || 'Delivery'}` : o.store?.name || 'Order';
  return (
    <Link to={`/driver/orders/${o.id}`} className="flex min-h-[68px] items-center gap-3 px-4 py-3 transition hover:bg-slate-50 active:bg-slate-50">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-xl">{emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          #{o.code} · {timeOnly(finishedAt(o))} · {PAY_SHORT[o.paymentMethod] || o.paymentMethod}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className={cn('text-sm font-bold tabular-nums', done ? 'text-brand-700' : 'text-slate-400 line-through')}>
          {done ? `+${money(o.driverEarning)}` : money(o.driverEarning)}
        </p>
        <StatusBadge status={o.status} />
      </div>
    </Link>
  );
}
