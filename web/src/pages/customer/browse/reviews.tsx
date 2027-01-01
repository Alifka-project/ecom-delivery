import { useInfiniteQuery } from '@tanstack/react-query';
import { MessageSquareText, Store as StoreIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { Paged, Review } from '@/lib/types';
import { Avatar, Button, EmptyState, ErrorState, ProgressBar, Skeleton, Stars } from '@/components/ui';

type ReviewPage = Paged<Review> & { breakdown?: Array<{ star: number; count: number }> };

export function RatingSummary({ rating, count, breakdown }: { rating: number; count: number; breakdown?: Array<{ star: number; count: number }> }) {
  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-5 shadow-soft sm:flex-row sm:items-center">
      <div className="text-center sm:w-36">
        <p className="text-4xl font-extrabold tracking-tight text-ink">{rating ? rating.toFixed(1) : '–'}</p>
        <Stars value={rating} size={16} className="mt-1 justify-center" />
        <p className="mt-1 text-xs text-muted">
          {count} {count === 1 ? 'rating' : 'ratings'}
        </p>
      </div>
      {breakdown && (
        <div className="flex-1 space-y-1.5">
          {breakdown.map((b) => (
            <div key={b.star} className="flex items-center gap-3 text-xs">
              <span className="w-3 font-semibold text-slate-600">{b.star}</span>
              <ProgressBar value={count ? (b.count / count) * 100 : 0} tone="amber" className="h-2" />
              <span className="w-8 text-right text-muted">{b.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewCard({ review, replyLabel = 'Store reply' }: { review: Review; replyLabel?: string }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-soft">
      <header className="flex items-center gap-3">
        <Avatar src={review.user.avatar} name={review.user.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{review.user.name}</p>
          <p className="text-xs text-muted">{timeAgo(review.createdAt)}</p>
        </div>
        <Stars value={review.rating} />
      </header>
      {review.comment && <p className="mt-3 text-sm leading-relaxed text-slate-700">{review.comment}</p>}
      {review.reply && (
        <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <StoreIcon className="h-3.5 w-3.5" /> {replyLabel}
          </p>
          <p className="mt-1 text-slate-700">{review.reply}</p>
        </div>
      )}
    </article>
  );
}

/** Paged reviews for a store (`/stores/:id/reviews`) or an item (`/items/:id/reviews`). */
export function ReviewList({ path, rating, count, showSummary = true }: { path: string; rating: number; count: number; showSummary?: boolean }) {
  const q = useInfiniteQuery({
    queryKey: ['reviews', path],
    queryFn: ({ pageParam }) => api.get<ReviewPage>(path, { page: pageParam, limit: 10 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <div className="space-y-4">
      {showSummary && <RatingSummary rating={rating} count={count} breakdown={q.data?.pages[0]?.breakdown} />}
      {q.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !rows.length ? (
        <EmptyState icon={<MessageSquareText />} title="No reviews yet" description="Be the first to share your experience after your order arrives." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {rows.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
          {q.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
                Show more reviews
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
