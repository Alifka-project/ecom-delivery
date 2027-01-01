import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, Banknote, CircleDollarSign, Clock, Coins, Landmark, ReceiptText, TrendingUp, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, Pagination, PageHeader, Skeleton, StatCard, StatusBadge, Tabs, type Column,
} from '@/components/ui';
import { reloadSession } from '@/hooks/useSession';
import { api, errorMessage } from '@/lib/api';
import { currencySymbol, dateOnly, dateTime, money, paymentLabel } from '@/lib/format';
import type { BankInfo } from '@/lib/types';
import { useVendorStore } from './helpers';
import type { EarningRow, VendorWithdrawal, WalletData } from './types';

type Tab = 'earnings' | 'withdrawals';

export default function WalletPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<Tab>('earnings');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const q = useQuery({
    queryKey: ['vendor', 'wallet', page],
    queryFn: () => api.get<WalletData>('/vendor/wallet', { page }),
    placeholderData: keepPreviousData,
  });
  const w = q.data;

  const columns: Column<EarningRow>[] = [
    {
      key: 'order',
      header: 'Order',
      render: (r) => (
        <Link to={`/vendor/orders/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-ink hover:text-brand-700">
          #{r.code}
        </Link>
      ),
    },
    { key: 'date', header: 'Completed', render: (r) => <span className="whitespace-nowrap text-slate-700">{dateTime(r.deliveredAt)}</span> },
    { key: 'payment', header: 'Payment', render: (r) => <span className="text-slate-700">{paymentLabel(r.paymentMethod)}</span> },
    { key: 'total', header: 'Order total', align: 'right', render: (r) => money(r.total) },
    { key: 'commission', header: 'Commission', align: 'right', render: (r) => <span className="text-rose-600">−{money(r.adminCommission)}</span> },
    {
      key: 'earning',
      header: 'Your earning',
      align: 'right',
      render: (r) => <span className={r.status === 'delivered' ? 'font-bold text-emerald-700' : 'font-semibold text-muted line-through'}>{money(r.storeEarning)}</span>,
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Wallet"
        subtitle="Your earnings, payouts and cash on hand."
        actions={
          <Button leftIcon={<ArrowDownToLine className="h-4 w-4" />} onClick={() => setWithdrawOpen(true)} disabled={!w || w.withdrawable <= 0}>
            Request withdrawal
          </Button>
        }
      />

      {q.isError && !w ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {w ? (
              <>
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white shadow-soft sm:col-span-2 xl:col-span-1">
                  <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
                  <p className="flex items-center gap-2 text-[13px] font-medium text-white/80">
                    <Wallet className="h-4 w-4" /> Wallet balance
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight">{money(w.balance)}</p>
                  <p className="mt-1 text-xs text-white/80">{money(w.withdrawable)} available to withdraw</p>
                  <Button variant="white" size="sm" className="mt-4" onClick={() => setWithdrawOpen(true)} disabled={w.withdrawable <= 0} leftIcon={<ArrowDownToLine className="h-4 w-4" />}>
                    Withdraw
                  </Button>
                </div>
                <StatCard label="Pending withdrawal" value={money(w.pendingWithdraw)} icon={<Clock />} tone="amber" hint={w.pendingWithdraw > 0 ? 'Being reviewed by the platform' : 'No pending requests'} />
                <StatCard label="Total earnings" value={money(w.totalEarning)} icon={<TrendingUp />} tone="green" hint="All-time, after commission" />
                <StatCard
                  label="Cash in hand"
                  value={money(w.cashInHand)}
                  icon={<Coins />}
                  tone={w.cashInHand > 0 ? 'orange' : 'gray'}
                  hint={w.cashInHand > 0 ? 'Cash from takeaway orders — hand it over to the platform' : 'No cash to remit'}
                />
              </>
            ) : (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[150px] rounded-2xl" />)
            )}
          </div>

          {w && w.cashInHand > 0 && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
              <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
              <p>
                You collected <span className="font-bold">{money(w.cashInHand)}</span> in cash from takeaway customers. This belongs to the platform until it’s collected from you — your
                earnings for those orders are already in your wallet.
              </p>
            </div>
          )}

          <Tabs
            className="mb-4 mt-6"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'earnings', label: 'Earnings', count: w?.earnings.total },
              { value: 'withdrawals', label: 'Withdrawals', count: w?.withdrawals.length },
            ]}
          />

          {tab === 'earnings' ? (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={columns}
                  rows={w?.earnings.data}
                  loading={!w}
                  rowKey={(r) => r.id}
                  onRowClick={(r) => navigate(`/vendor/orders/${r.id}`)}
                  empty={<EmptyState icon={<CircleDollarSign />} title="No earnings yet" description="Completed orders and what you earned from each will be listed here." className="py-10" />}
                />
              </div>
              <div className="space-y-3 md:hidden">
                {!w && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
                {w?.earnings.data.map((r) => (
                  <Link key={r.id} to={`/vendor/orders/${r.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <ReceiptText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-bold text-ink">
                        #{r.code} {r.status !== 'delivered' && <StatusBadge status={r.status} />}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {dateOnly(r.deliveredAt)} · {money(r.total)} − {money(r.adminCommission)} fee
                      </p>
                    </div>
                    <span className={r.status === 'delivered' ? 'shrink-0 font-bold text-emerald-700' : 'shrink-0 font-semibold text-muted line-through'}>
                      {money(r.storeEarning)}
                    </span>
                  </Link>
                ))}
                {w && w.earnings.data.length === 0 && (
                  <Card padded={false}>
                    <EmptyState icon={<CircleDollarSign />} title="No earnings yet" description="Completed orders will be listed here." className="py-10" />
                  </Card>
                )}
              </div>
              {w && <Pagination page={w.earnings.page} pages={w.earnings.pages} onChange={setPage} className="mt-5" />}
            </>
          ) : (
            <WithdrawalList rows={w?.withdrawals} loading={!w} />
          )}
        </>
      )}

      {w && <WithdrawModal open={withdrawOpen} onClose={() => setWithdrawOpen(false)} wallet={w} />}
    </div>
  );
}

const W_TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const;
const maskAccount = (n?: string) => (n ? (n.length > 4 ? `•••• ${n.slice(-4)}` : n) : '');

function WithdrawalList({ rows, loading }: { rows?: VendorWithdrawal[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }
  if (!rows?.length) {
    return (
      <Card>
        <EmptyState icon={<Landmark />} title="No withdrawals yet" description="When you request a payout to your bank account, you can track it here." />
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <Landmark className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                {money(r.amount)}
                <Badge tone={W_TONE[r.status] || 'gray'} className="capitalize" dot>
                  {r.status}
                </Badge>
              </p>
              <p className="truncate text-xs text-muted">
                {[r.method?.bankName, maskAccount(r.method?.accountNumber)].filter(Boolean).join(' · ') || 'Bank transfer'}
              </p>
              {r.adminNote && <p className="mt-1 text-xs text-slate-600">“{r.adminNote}”</p>}
            </div>
            <div className="text-right text-xs text-muted">
              <p>Requested {dateOnly(r.createdAt)}</p>
              {r.processedAt && <p>{r.status === 'approved' ? 'Paid' : 'Processed'} {dateOnly(r.processedAt)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function WithdrawModal({ open, onClose, wallet }: { open: boolean; onClose: () => void; wallet: WalletData }) {
  const qc = useQueryClient();
  const store = useVendorStore();
  const [amount, setAmount] = useState('');
  const [bank, setBank] = useState<Required<Pick<BankInfo, 'bankName' | 'accountName' | 'accountNumber'>>>({ bankName: '', accountName: '', accountNumber: '' });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const b = wallet.bankInfo || store?.bankInfo || {};
    setBank({ bankName: b.bankName || '', accountName: b.accountName || '', accountNumber: b.accountNumber || '' });
    setAmount(wallet.withdrawable > 0 ? String(wallet.withdrawable) : '');
    setTouched(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = Number(amount);
  const errors: Record<string, string> = {};
  if (!amount.trim() || !Number.isFinite(n) || n <= 0) errors.amount = 'Enter an amount';
  else if (n > wallet.withdrawable + 1e-9) errors.amount = `You can withdraw up to ${money(wallet.withdrawable)}`;
  if (bank.bankName.trim().length < 2) errors.bankName = 'Enter your bank name';
  if (bank.accountName.trim().length < 2) errors.accountName = 'Enter the account holder’s name';
  if (bank.accountNumber.trim().length < 4) errors.accountNumber = 'Enter the account number';
  const err = (k: string) => (touched ? errors[k] : undefined);

  const submit = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      await api.post('/vendor/withdraw', {
        amount: Math.round(n * 100) / 100,
        method: { bankName: bank.bankName.trim(), accountName: bank.accountName.trim(), accountNumber: bank.accountNumber.trim() },
      });
      toast.success(`Withdrawal of ${money(n)} requested`, { description: 'We’ll notify you once it’s processed.' });
      qc.invalidateQueries({ queryKey: ['vendor', 'wallet'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'dashboard'] });
      reloadSession().catch(() => undefined);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request withdrawal"
      description={`${money(wallet.withdrawable)} available${wallet.pendingWithdraw > 0 ? ` · ${money(wallet.pendingWithdraw)} already pending` : ''}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} leftIcon={<ArrowDownToLine className="h-4 w-4" />}>
            Request {amount && Number.isFinite(n) && n > 0 ? money(n) : 'payout'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        noValidate
      >
        <Field label="Amount" required error={err('amount')}>
          <div className="flex gap-2">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              icon={<span className="text-sm font-semibold">{currencySymbol()}</span>}
              invalid={!!err('amount')}
              autoFocus
            />
            <Button variant="outline" onClick={() => setAmount(String(wallet.withdrawable))}>
              Max
            </Button>
          </div>
        </Field>
        <div className="rounded-2xl border border-line p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <Landmark className="h-4 w-4 text-slate-500" /> Pay out to
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Bank name" error={err('bankName')} className="sm:col-span-2">
              <Input value={bank.bankName} onChange={(e) => setBank((b) => ({ ...b, bankName: e.target.value }))} placeholder="e.g. Chase Bank" invalid={!!err('bankName')} />
            </Field>
            <Field label="Account holder" error={err('accountName')}>
              <Input value={bank.accountName} onChange={(e) => setBank((b) => ({ ...b, accountName: e.target.value }))} placeholder="Name on the account" invalid={!!err('accountName')} />
            </Field>
            <Field label="Account number" error={err('accountNumber')}>
              <Input value={bank.accountNumber} onChange={(e) => setBank((b) => ({ ...b, accountNumber: e.target.value }))} inputMode="numeric" placeholder="Account / IBAN" invalid={!!err('accountNumber')} />
            </Field>
          </div>
          <p className="mt-3 text-xs text-muted">These details are saved as your default payout account.</p>
        </div>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
