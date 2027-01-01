import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareReply, MessagesSquare, Pencil, Star } from 'lucide-react';
import { toast } from 'sonner';
import {
  Avatar, Button, Card, Chip, EmptyState, ErrorState, Img, Pagination, PageHeader, Skeleton, Stars, Textarea,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { num, plural, timeAgo } from '@/lib/format';
import type { Paged } from '@/lib/types';
import { useVendorStore } from './helpers';
import type { VendorReview } from './types';

const LIMIT = 10;
const SAMPLE = 100;
const TEMPLATES = [
  'Thank you so much for the kind words! We hope to see you again soon.',
  'Thanks for the feedback — we’ll use it to do even better next time.',
  'We’re sorry your order wasn’t perfect. Please message us so we can make it right.',
];

type Filter = 'all' | 'unanswered';

export default function ReviewsPage() {
  const store = useVendorStore();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Filter>('all');
  const list = useQuery({
    queryKey: ['vendor', 'reviews', 'list', page],
    queryFn: () => api.get<Paged<VendorReview>>('/vendor/reviews', { page, limit: LIMIT }),
    enabled: filter === 'all',
  });
  // The API has no rating breakdown or filters, so summarise the latest reviews client-side.
  const sample = useQuery({
    queryKey: ['vendor', 'reviews', 'sample'],
    queryFn: () => api.get<Paged<VendorReview>>('/vendor/reviews', { page: 1, limit: SAMPLE }),
  });

  const stats = useMemo(() => {
    const rows = sample.data?.data || [];
    const dist = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: rows.filter((r) => Math.round(r.rating) === s).length }));
    const avg = rows.length ? rows.reduce((a, r) => a + r.rating, 0) / rows.length : 0;
    return { dist, avg, n: rows.length, unanswered: rows.filter((r) => !r.reply).length, truncated: (sample.data?.total || 0) > rows.length };
  }, [sample.data]);

  const unansweredRows = useMemo(() => (sample.data?.data || []).filter((r) => !r.reply), [sample.data]);
  const unansweredPages = Math.max(1, Math.ceil(unansweredRows.length / LIMIT));

  const active = filter === 'all' ? list : sample;
  const rows = filter === 'all' ? list.data?.data : unansweredRows.slice((page - 1) * LIMIT, page * LIMIT);
  const pages = filter === 'all' ? list.data?.pages || 1 : unansweredPages;

  return (
    <div>
      <PageHeader title="Reviews" subtitle="See what customers say and reply publicly." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="h-fit lg:sticky lg:top-24">
          {sample.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-32" />
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : (
            <>
              <div className="flex items-end gap-3">
                <p className="text-5xl font-extrabold tracking-tight text-ink">{store?.ratingCount ? store.rating.toFixed(1) : '–'}</p>
                <div className="pb-1.5">
                  <Stars value={store?.rating || 0} size={16} />
                  <p className="mt-1 text-xs text-muted">{plural(store?.ratingCount || 0, 'store rating')}</p>
                </div>
              </div>
              <div className="mt-5 space-y-2">
                {stats.dist.map((d) => {
                  const pct = stats.n ? (d.count / stats.n) * 100 : 0;
                  return (
                    <div key={d.stars} className="flex items-center gap-3 text-sm">
                      <span className="flex w-8 shrink-0 items-center gap-1 font-semibold text-slate-700">
                        {d.stars} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted">{num(d.count)}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-muted">
                Breakdown of {stats.truncated ? `your latest ${num(stats.n)}` : num(stats.n)} store and item {stats.n === 1 ? 'review' : 'reviews'}.
              </p>
              <div className="mt-5 flex items-center gap-3 rounded-2xl bg-slate-50 p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <MessageSquareReply className="h-4 w-4" />
                </span>
                <p className="text-sm text-slate-700">
                  <span className="font-bold text-ink">{num(stats.unanswered)}</span> waiting for your reply
                </p>
              </div>
            </>
          )}
        </Card>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Chip
              active={filter === 'all'}
              onClick={() => {
                setFilter('all');
                setPage(1);
              }}
            >
              All reviews{list.data ? ` · ${num(list.data.total)}` : ''}
            </Chip>
            <Chip
              active={filter === 'unanswered'}
              onClick={() => {
                setFilter('unanswered');
                setPage(1);
              }}
            >
              Needs reply · {num(stats.unanswered)}
            </Chip>
          </div>
          {filter === 'unanswered' && stats.truncated && <p className="text-xs text-muted">Showing unanswered reviews among your latest {num(stats.n)}.</p>}

          {active.isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)
          ) : active.isError && !active.data ? (
            <Card>
              <ErrorState error={active.error} onRetry={() => active.refetch()} />
            </Card>
          ) : !rows?.length ? (
            <Card>
              <EmptyState
                icon={<MessagesSquare />}
                title={filter === 'unanswered' ? 'All caught up' : 'No reviews yet'}
                description={filter === 'unanswered' ? 'You’ve replied to every review. Nice work!' : 'Reviews appear here after customers rate their delivered orders.'}
              />
            </Card>
          ) : (
            <>
              {rows.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
              <Pagination page={page} pages={pages} onChange={setPage} className="pt-1" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewCard({ review: r }: { review: VendorReview }) {
  const qc = useQueryClient();
  const store = useVendorStore();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply || '');
  const [saving, setSaving] = useState(false);
  const open = editing;

  const submit = async () => {
    const reply = text.trim();
    if (!reply) return;
    setSaving(true);
    try {
      await api.post(`/vendor/reviews/${r.id}/reply`, { reply });
      qc.setQueriesData<Paged<VendorReview>>({ queryKey: ['vendor', 'reviews'] }, (old) =>
        old?.data ? { ...old, data: old.data.map((x) => (x.id === r.id ? { ...x, reply } : x)) } : old,
      );
      qc.invalidateQueries({ queryKey: ['vendor', 'reviews'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'dashboard'] });
      toast.success(r.reply ? 'Reply updated' : 'Reply posted');
      setEditing(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-start gap-3">
        <Avatar src={r.user.avatar} name={r.user.name} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="truncate text-sm font-bold text-ink">{r.user.name}</p>
            <Stars value={r.rating} />
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {timeAgo(r.createdAt)} · Order #{r.orderCode}
          </p>
        </div>
      </div>
      <div className="mt-3">
        {r.item ? (
          <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-slate-50 py-1 pl-1 pr-2.5 text-xs font-medium text-slate-700">
            <Img src={r.item.image} alt="" className="h-6 w-6 shrink-0 rounded-lg" />
            <span className="truncate">{r.item.name}</span>
          </span>
        ) : (
          <span className="inline-flex items-center rounded-xl bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">Store review</span>
        )}
        {r.comment ? <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{r.comment}</p> : <p className="mt-2 text-sm italic text-muted">Rated without a comment</p>}
      </div>

      {!open && r.reply && (
        <div className="mt-4 flex gap-3 rounded-2xl border border-line bg-slate-50/70 p-3.5">
          <Avatar src={store?.logo} name={store?.name} size={30} rounded="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">Your reply</p>
              <Button
                variant="ghost"
                size="xs"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => {
                  setText(r.reply || '');
                  setEditing(true);
                }}
              >
                Edit
              </Button>
            </div>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-700">{r.reply}</p>
          </div>
        </div>
      )}

      {!open && !r.reply && (
        <Button
          variant="soft"
          size="sm"
          className="mt-4"
          leftIcon={<MessageSquareReply className="h-4 w-4" />}
          onClick={() => {
            setText('');
            setEditing(true);
          }}
        >
          Reply
        </Button>
      )}

      {open && (
        <div className="mt-4 space-y-2">
          {!r.reply && (
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              {TEMPLATES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setText(t)}
                  className={cn('shrink-0 rounded-full border px-3 py-1 text-xs transition', text === t ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-slate-600 hover:bg-slate-50')}
                >
                  {t.split(' ').slice(0, 4).join(' ')}…
                </button>
              ))}
            </div>
          )}
          <Textarea autoFocus value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} rows={3} placeholder="Write a public reply…" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted">{text.length}/500</span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={submit} loading={saving} disabled={!text.trim()} leftIcon={<MessageSquareReply className="h-4 w-4" />}>
                {r.reply ? 'Update reply' : 'Reply'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
