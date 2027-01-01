import { Link } from 'react-router-dom';
import { Star, Wallet } from 'lucide-react';
import { dateOnly, dateTime, money, plural, timeAgo, type Tone } from '@/lib/format';
import { Avatar, Badge, Card, DataTable, EmptyState, Stars } from '@/components/ui';
import type { AdminReview, AdminWithdrawal } from './types';

export function ReviewsList({ reviews, rating, count }: { reviews: AdminReview[]; rating: number; count: number }) {
  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-4">
        <p className="text-3xl font-bold text-ink">{rating ? rating.toFixed(1) : '—'}</p>
        <div>
          <Stars value={rating} size={16} />
          <p className="mt-0.5 text-xs text-muted">{plural(count, 'rating')} · latest {Math.min(10, reviews.length)} shown</p>
        </div>
      </div>
      {reviews.length === 0 ? (
        <EmptyState icon={<Star />} title="No reviews yet" description="Customer reviews appear here after delivered orders." />
      ) : (
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="flex gap-3 px-5 py-4">
              <Avatar name={r.user.name} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{r.user.name}</p>
                  <span className="text-xs text-muted">{timeAgo(r.createdAt)}</span>
                </div>
                <Stars value={r.rating} size={13} className="mt-0.5" />
                {r.comment && <p className="mt-1.5 text-sm text-slate-700">{r.comment}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const PAYOUT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'amber' },
  approved: { label: 'Paid', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

export function PayoutsList({ withdrawals }: { withdrawals: AdminWithdrawal[] }) {
  return (
    <div className="space-y-3">
      <DataTable
        columns={[
          { key: 'amount', header: 'Amount', render: (w) => <span className="font-semibold text-ink">{money(w.amount)}</span> },
          {
            key: 'method',
            header: 'To',
            render: (w) =>
              typeof w.method === 'object' && w.method ? (
                <span className="text-slate-700">
                  {w.method.bankName} <span className="font-mono text-xs text-muted">{w.method.accountNumber}</span>
                </span>
              ) : (
                <span className="text-slate-700">{String(w.method || '—')}</span>
              ),
          },
          { key: 'requested', header: 'Requested', render: (w) => <span className="whitespace-nowrap text-slate-600">{dateTime(w.createdAt)}</span> },
          {
            key: 'status',
            header: 'Status',
            align: 'right',
            render: (w) => (
              <div className="flex flex-col items-end gap-0.5">
                <Badge tone={PAYOUT_STATUS[w.status]?.tone || 'gray'} dot>
                  {PAYOUT_STATUS[w.status]?.label || w.status}
                </Badge>
                {w.processedAt && <span className="text-[11px] text-muted">{dateOnly(w.processedAt)}</span>}
                {w.adminNote && <span className="max-w-[220px] truncate text-[11px] text-muted">{w.adminNote}</span>}
              </div>
            ),
          },
        ]}
        rows={withdrawals}
        rowKey={(w) => w.id}
        empty={<EmptyState icon={<Wallet />} title="No payout requests" description="Withdrawal requests from this account show up here." className="py-10" />}
      />
      <p className="text-right text-sm">
        <Link to="/admin/withdrawals" className="font-semibold text-brand-700 hover:underline">
          Review all withdrawals →
        </Link>
      </p>
    </div>
  );
}
