import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Bike, Check, CheckCircle2, Landmark, Phone, Store as StoreIcon, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money, num, timeAgo } from '@/lib/format';
import { useSocketEvent } from '@/lib/socket';
import type { AppNotification, Paged } from '@/lib/types';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, prompt, SegmentedControl, Tabs } from '@/components/ui';
import { BankDetails, CardGridSkeleton, useQueryState } from './ops/shared';
import type { WithdrawalRow } from './ops/types';

const STATUSES = ['pending', 'approved', 'rejected'] as const;
type WStatus = (typeof STATUSES)[number];
const LABEL: Record<WStatus, string> = { pending: 'Pending', approved: 'Paid out', rejected: 'Rejected' };
const TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const;
const TYPES = ['all', 'store', 'driver'] as const;
const LIMIT = 12;

const REJECT_REASONS = ['Bank details are incomplete or wrong', 'Balance does not match our records', 'Account is under review', 'Other'];

export default function WithdrawalsPage() {
  const qc = useQueryClient();
  const { get, set } = useQueryState();
  const status = STATUSES.find((s) => s === get('status')) || 'pending';
  const type = TYPES.find((t) => t === get('type')) || 'all';
  const page = Math.max(1, Number(get('page')) || 1);
  const typeParam = type === 'all' ? undefined : type;

  const q = useQuery({
    queryKey: ['admin', 'withdrawals', status, type, page],
    queryFn: () => api.get<Paged<WithdrawalRow>>('/admin/withdrawals', { status, type: typeParam, page, limit: LIMIT }),
    placeholderData: keepPreviousData,
  });
  const counts = useQueries({
    queries: STATUSES.map((s) => ({
      queryKey: ['admin', 'withdrawals', 'count', s, type],
      queryFn: () => api.get<Paged<WithdrawalRow>>('/admin/withdrawals', { status: s, type: typeParam, limit: 1 }),
      staleTime: 30_000,
    })),
  });

  // New requests arrive as admin notifications carrying a withdrawId.
  useSocketEvent<AppNotification>('notification', (n) => {
    if (n.data && 'withdrawId' in n.data) qc.invalidateQueries({ queryKey: ['admin', 'withdrawals'] });
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'withdrawals'] });
    qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
  };

  const decide = useMutation({
    mutationFn: (v: { id: number; action: 'approve' | 'reject'; adminNote?: string }) => api.post(`/admin/withdrawals/${v.id}/${v.action}`, { adminNote: v.adminNote }),
    onSuccess: (_r, v) => {
      toast.success(v.action === 'approve' ? 'Withdrawal approved and the balance updated' : 'Withdrawal rejected');
      refresh();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      refresh();
    },
  });

  const approve = async (w: WithdrawalRow) => {
    const note = await prompt({
      title: `Approve ${money(w.amount)} for ${payeeName(w)}?`,
      message: 'Transfer the money to the bank account first. Approving deducts it from their balance and notifies them.',
      inputLabel: 'Note (optional)',
      defaultValue: 'Paid via bank transfer',
      confirmText: 'Approve payout',
    });
    if (note === null) return;
    decide.mutate({ id: w.id, action: 'approve', adminNote: note.slice(0, 300) || undefined });
  };

  const reject = async (w: WithdrawalRow) => {
    const reason = await prompt({
      title: `Reject the request from ${payeeName(w)}?`,
      message: 'Their balance stays as it is. They see your reason in the notification.',
      inputLabel: 'Reason',
      options: REJECT_REASONS,
      required: true,
      tone: 'danger',
      confirmText: 'Reject request',
    });
    if (reason) decide.mutate({ id: w.id, action: 'reject', adminNote: reason.slice(0, 300) });
  };

  return (
    <>
      <PageHeader
        title="Withdrawals"
        subtitle="Payout requests from stores and riders. Pay them by bank transfer, then approve."
        actions={
          <SegmentedControl
            value={type}
            onChange={(v) => set({ type: v === 'all' ? null : v })}
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'store', label: 'Stores' },
              { value: 'driver', label: 'Riders' },
            ]}
          />
        }
      />
      <Tabs
        className="mb-5"
        value={status}
        onChange={(v) => set({ status: v === 'pending' ? null : v })}
        items={STATUSES.map((s, i) => ({ value: s, label: LABEL[s], count: counts[i].data?.total }))}
      />

      {q.isLoading ? (
        <CardGridSkeleton itemClassName="h-64" />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !q.data?.data.length ? (
        <Card>
          <EmptyState
            icon={status === 'pending' ? <CheckCircle2 /> : <Wallet />}
            title={status === 'pending' ? 'No payouts waiting' : `No ${LABEL[status].toLowerCase()} requests`}
            description={status === 'pending' ? 'Stores and riders request withdrawals from their wallet; requests show up here.' : 'Processed requests are kept here for your records.'}
          />
        </Card>
      ) : (
        <div className={cn('transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {q.data.data.map((w) => (
              <WithdrawalCard
                key={w.id}
                w={w}
                busy={decide.isPending && decide.variables?.id === w.id}
                onApprove={() => approve(w)}
                onReject={() => reject(w)}
              />
            ))}
          </div>
          <div className="mt-5 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-muted">
              {num(q.data.total)} {q.data.total === 1 ? 'request' : 'requests'}
            </p>
            <Pagination page={q.data.page} pages={q.data.pages} onChange={(p) => set({ page: p === 1 ? null : p })} />
          </div>
        </div>
      )}
    </>
  );
}

const payeeName = (w: WithdrawalRow) => (w.type === 'store' ? w.store?.name : w.requester.name) || w.requester.name;

function WithdrawalCard({ w, busy, onApprove, onReject }: { w: WithdrawalRow; busy: boolean; onApprove: () => void; onReject: () => void }) {
  const isStore = w.type === 'store';
  const balance = isStore ? w.store?.balance : w.deliveryMan?.balance;
  const short = w.status === 'pending' && balance !== undefined && balance + 1e-9 < w.amount;
  const profile = isStore ? (w.store ? `/admin/stores/${w.store.id}` : undefined) : w.deliveryMan ? `/admin/drivers/${w.deliveryMan.id}` : undefined;
  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3">
        {isStore ? (
          <Avatar src={w.store?.logo} name={w.store?.name || w.requester.name} size={44} rounded="xl" />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
            <Bike className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {profile ? (
            <Link to={profile} className="inline-flex max-w-full items-center gap-1 text-sm font-bold text-ink hover:text-brand-700">
              <span className="truncate">{payeeName(w)}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </Link>
          ) : (
            <p className="truncate text-sm font-bold text-ink">{payeeName(w)}</p>
          )}
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            {isStore ? <StoreIcon className="h-3.5 w-3.5" /> : <Bike className="h-3.5 w-3.5" />}
            {isStore ? `Store · ${w.requester.name}` : 'Rider'}
          </p>
        </div>
        <Badge tone={TONE[w.status]} className="shrink-0">
          {LABEL[w.status]}
        </Badge>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Requested</p>
          <p className="text-2xl font-bold tracking-tight text-ink">{money(w.amount)}</p>
        </div>
        {balance !== undefined && (
          <div className="text-right">
            <p className="text-xs text-muted">Current balance</p>
            <p className={cn('text-sm font-semibold tabular-nums', short ? 'text-rose-600' : 'text-ink')}>{money(balance)}</p>
          </div>
        )}
      </div>
      {short && (
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
          The balance is lower than the requested amount, so this can't be approved.
        </p>
      )}

      <div className="mt-4 rounded-xl border border-line px-3.5 py-3">
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <Landmark className="h-3.5 w-3.5" /> Bank details
        </p>
        <BankDetails info={w.method} />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted">
        <span title={dateTime(w.createdAt)}>Requested {timeAgo(w.createdAt)}</span>
        {w.requester.phone && (
          <a href={`tel:${w.requester.phone}`} className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-ink">
            <Phone className="h-3.5 w-3.5" /> {w.requester.phone}
          </a>
        )}
      </div>
      {w.processedAt && <p className="mt-1 text-xs text-muted">Processed {dateTime(w.processedAt)}</p>}
      {w.adminNote && w.status !== 'pending' && (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <span className="font-semibold text-ink">Note: </span>
          {w.adminNote}
        </p>
      )}

      {w.status === 'pending' && (
        <div className="mt-auto pt-4">
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
            <Button size="sm" full leftIcon={<Check className="h-4 w-4" />} onClick={onApprove} loading={busy} disabled={short}>
              Approve
            </Button>
            <Button size="sm" full variant="danger-soft" leftIcon={<X className="h-4 w-4" />} onClick={onReject} disabled={busy}>
              Reject
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
