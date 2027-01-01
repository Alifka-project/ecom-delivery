import { useEffect, useState, type ChangeEvent } from 'react';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ArrowDownLeft, ArrowDownToLine, Banknote, ChartColumn, HandCoins, Headset, Landmark, Package, TrendingUp, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currencySymbol, dateOnly, dateTime, money, moneyCompact, plural } from '@/lib/format';
import { useSettings } from '@/hooks/useConfig';
import { useStartChat } from '@/components/common/ChatPanel';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, Pagination, Skeleton, Tabs } from '@/components/ui';
import { ScreenTitle, StatTile } from './components';
import { useDriverMe } from './hooks';
import { driverKeys, loadLocalBank, maskAccount, saveLocalBank, type DriverMe, type DriverWallet } from './lib';

type Tab = 'earnings' | 'withdrawals' | 'deposits';

const WITHDRAW_STATUS: Record<string, { label: string; tone: 'amber' | 'green' | 'red' }> = {
  pending: { label: 'Pending', tone: 'amber' },
  approved: { label: 'Paid out', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

export default function EarningsPage() {
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<Tab>('earnings');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const me = useDriverMe();
  const w = useQuery({
    queryKey: driverKeys.wallet(page),
    queryFn: () => api.get<DriverWallet>('/driver/wallet', { page, limit: 15 }),
    placeholderData: keepPreviousData,
  });

  if (w.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-52 rounded-3xl!" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[122px] rounded-2xl!" />
          <Skeleton className="h-[122px] rounded-2xl!" />
        </div>
        <Skeleton className="h-60 rounded-2xl!" />
      </div>
    );
  }
  if (!w.data) {
    return (
      <Card padded={false}>
        <ErrorState error={w.error} onRetry={() => w.refetch()} />
      </Card>
    );
  }
  const wallet = w.data;

  return (
    <div className="space-y-5">
      <ScreenTitle title="Earnings" subtitle="Your wallet, payouts and cash" />

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-700 to-brand-900 p-5 text-white shadow-lift">
        <span aria-hidden className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" />
        <span aria-hidden className="absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-white/5" />
        <div className="relative">
          <p className="flex items-center gap-2 text-sm font-medium text-white/75">
            <Wallet className="h-4 w-4" /> Wallet balance
          </p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight">{money(wallet.balance)}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75">
            <span>
              Withdrawable <b className="font-bold text-white">{money(wallet.withdrawable)}</b>
            </span>
            {wallet.pendingWithdraw > 0 && (
              <span>
                Pending payout <b className="font-bold text-amber-200">{money(wallet.pendingWithdraw)}</b>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            disabled={wallet.withdrawable <= 0}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-bold text-brand-800 shadow-sm transition active:scale-[0.98] disabled:opacity-60"
          >
            <ArrowDownToLine className="h-5 w-5" />
            Withdraw
          </button>
          {wallet.withdrawable <= 0 && (
            <p className="mt-2 text-center text-xs text-white/70">
              {wallet.pendingWithdraw > 0 ? 'Your balance is reserved for a pending payout.' : 'Complete deliveries to build up your balance.'}
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setCashOpen(true)}
          className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left shadow-soft transition active:scale-[0.98]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <HandCoins className="h-[18px] w-[18px]" />
          </span>
          <p className="mt-3 truncate text-xs font-medium text-amber-800">Cash in hand</p>
          <p className="mt-0.5 truncate text-xl font-extrabold tracking-tight text-amber-950">{money(wallet.cashInHand)}</p>
          <p className="truncate text-[11px] text-amber-800/80">{wallet.cashInHand > 0 ? 'To deposit · tap for how' : 'Nothing to deposit'}</p>
        </button>
        <StatTile icon={<TrendingUp />} tone="green" label="Total earned" value={money(wallet.totalEarning)} hint={plural(wallet.earnings.total, 'delivery', 'deliveries')} />
      </div>

      <WeekChart query={me} />

      <section>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'earnings', label: 'Earnings' },
            { value: 'withdrawals', label: 'Withdrawals', count: wallet.withdrawals.length || undefined },
            { value: 'deposits', label: 'Cash deposits' },
          ]}
          className="[&>button]:min-h-11"
        />
        <div className={cn('mt-3 transition-opacity', w.isFetching && w.isPlaceholderData && 'opacity-60')}>
          {tab === 'earnings' && (
            <>
              {wallet.earnings.data.length === 0 ? (
                <Card padded={false}>
                  <EmptyState icon={<Banknote />} title="No earnings yet" description="Your earnings from completed deliveries will appear here." />
                </Card>
              ) : (
                <Card padded={false} className="divide-y divide-line overflow-hidden">
                  {wallet.earnings.data.map((e) => (
                    <Link key={e.id} to={`/driver/orders/${e.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-slate-50 active:bg-slate-50">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        {e.orderType === 'parcel' ? <Package className="h-[18px] w-[18px]" /> : <ArrowDownLeft className="h-[18px] w-[18px]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {e.orderType === 'parcel' ? 'Parcel' : 'Order'} #{e.code}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {dateTime(e.deliveredAt)} · {e.paymentMethod === 'cod' ? 'Cash order' : 'Prepaid'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums text-brand-700">+{money(e.driverEarning)}</p>
                        {e.tip > 0 && <p className="text-[11px] font-medium text-violet-600">incl. {money(e.tip)} tip</p>}
                      </div>
                    </Link>
                  ))}
                </Card>
              )}
              <Pagination page={wallet.earnings.page} pages={wallet.earnings.pages} onChange={setPage} className="mt-3" />
            </>
          )}

          {tab === 'withdrawals' &&
            (wallet.withdrawals.length === 0 ? (
              <Card padded={false}>
                <EmptyState
                  icon={<Landmark />}
                  title="No withdrawals yet"
                  description="Move your earnings to your bank account any time."
                  action={
                    wallet.withdrawable > 0 && (
                      <Button size="lg" onClick={() => setWithdrawOpen(true)} leftIcon={<ArrowDownToLine className="h-5 w-5" />}>
                        Withdraw {money(wallet.withdrawable)}
                      </Button>
                    )
                  }
                />
              </Card>
            ) : (
              <Card padded={false} className="divide-y divide-line overflow-hidden">
                {wallet.withdrawals.map((r) => {
                  const st = WITHDRAW_STATUS[r.status] || { label: r.status, tone: 'amber' as const };
                  return (
                    <div key={r.id} className="flex items-start gap-3 px-4 py-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                        <Landmark className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold tabular-nums text-ink">{money(r.amount)}</p>
                        <p className="truncate text-xs text-muted">
                          {[r.method?.bankName, maskAccount(r.method?.accountNumber)].filter(Boolean).join(' ')} · {dateOnly(r.createdAt)}
                        </p>
                        {r.adminNote && <p className="mt-1 text-xs text-slate-600">Note: {r.adminNote}</p>}
                      </div>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                  );
                })}
              </Card>
            ))}

          {tab === 'deposits' &&
            (wallet.cashCollections.length === 0 ? (
              <Card padded={false}>
                <EmptyState icon={<HandCoins />} title="No cash deposits yet" description="Cash you hand over to the team is recorded here." />
              </Card>
            ) : (
              <Card padded={false} className="divide-y divide-line overflow-hidden">
                {wallet.cashCollections.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <HandCoins className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold tabular-nums text-ink">{money(c.amount)} deposited</p>
                      <p className="truncate text-xs text-muted">
                        {c.reference || 'Cash deposit'} · {dateOnly(c.createdAt)}
                      </p>
                    </div>
                    <Badge tone="gray" className="capitalize">
                      {c.method}
                    </Badge>
                  </div>
                ))}
              </Card>
            ))}
        </div>
      </section>

      <WithdrawSheet open={withdrawOpen} onClose={() => setWithdrawOpen(false)} wallet={wallet} />
      <CashSheet open={cashOpen} onClose={() => setCashOpen(false)} amount={wallet.cashInHand} />
    </div>
  );
}

function WeekChart({ query }: { query: UseQueryResult<DriverMe> }) {
  if (query.isLoading) return <Skeleton className="h-64 rounded-2xl!" />;
  if (!query.data) {
    return (
      <Card padded={false}>
        <ErrorState error={query.error} onRetry={() => query.refetch()} className="py-8!" />
      </Card>
    );
  }
  // The series is oldest → newest and ends today; label by position (the API's date strings are UTC-based).
  const week = query.data.week;
  const data = week.map((d, i) => {
    const day = dayjs().subtract(week.length - 1 - i, 'day');
    return { ...d, label: i === week.length - 1 ? 'Today' : day.format('dd'), full: day.format('ddd, MMM D'), today: i === week.length - 1 };
  });
  const total = data.reduce((s, d) => s + d.earning, 0);
  const orders = data.reduce((s, d) => s + d.orders, 0);
  return (
    <Card padded={false} className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <ChartColumn className="h-4 w-4 text-brand-600" /> Last 7 days
          </p>
          <p className="mt-0.5 text-xs text-muted">{plural(orders, 'delivery', 'deliveries')}</p>
        </div>
        <p className="shrink-0 text-xl font-extrabold tracking-tight text-brand-700">{money(total)}</p>
      </div>
      {total === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 py-10 text-center text-sm text-muted">No earnings in the last 7 days yet.</p>
      ) : (
        <div className="mt-2 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef2f5" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                cursor={{ fill: 'rgba(5,150,105,.06)' }}
                formatter={(v) => [money(Number(v)), 'Earned']}
                labelFormatter={(_l, p) => {
                  const row = p?.[0]?.payload as (typeof data)[number] | undefined;
                  return row ? `${row.full} · ${plural(row.orders, 'delivery', 'deliveries')}` : '';
                }}
                contentStyle={{ borderRadius: 12, border: '1px solid #e7eaf0', fontSize: 12 }}
              />
              <Bar dataKey="earning" radius={[6, 6, 0, 0]} maxBarSize={30}>
                {data.map((d) => (
                  <Cell key={d.full} fill={d.today ? '#059669' : '#6ee7b7'} />
                ))}
                <LabelList dataKey="earning" position="top" formatter={(v) => (Number(v) > 0 ? moneyCompact(Number(v)) : '')} style={{ fontSize: 10, fontWeight: 600, fill: '#475569' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function WithdrawSheet({ open, onClose, wallet }: { open: boolean; onClose: () => void; wallet: DriverWallet }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [bank, setBank] = useState({ bankName: '', accountName: '', accountNumber: '' });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    const saved = loadLocalBank() || wallet.bankInfo;
    setBank({ bankName: saved?.bankName || '', accountName: saved?.accountName || '', accountNumber: saved?.accountNumber || '' });
    setAmount(wallet.withdrawable > 0 ? String(wallet.withdrawable) : '');
    setTouched(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = Number(amount);
  const errors = {
    amount: !amount ? 'Enter an amount' : !(value > 0) ? 'Enter an amount above zero' : value > wallet.withdrawable + 1e-9 ? `You can withdraw up to ${money(wallet.withdrawable)}` : null,
    bankName: bank.bankName.trim().length < 2 ? 'Enter your bank name' : null,
    accountName: bank.accountName.trim().length < 2 ? 'Enter the account holder name' : null,
    accountNumber: bank.accountNumber.trim().length < 4 ? 'Enter a valid account number' : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const m = useMutation({
    mutationFn: () =>
      api.post('/driver/withdraw', {
        amount: Math.round(value * 100) / 100,
        method: { bankName: bank.bankName.trim(), accountName: bank.accountName.trim(), accountNumber: bank.accountNumber.trim() },
      }),
    onSuccess: () => {
      saveLocalBank(null); // the server now keeps these bank details
      toast.success('Withdrawal requested', { description: `${money(value)} will be sent to ${bank.bankName.trim()} once approved.` });
      qc.invalidateQueries({ queryKey: driverKeys.all });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const quick = [
    { label: '25%', value: Math.floor(wallet.withdrawable * 25) / 100 },
    { label: '50%', value: Math.floor(wallet.withdrawable * 50) / 100 },
    { label: 'Max', value: wallet.withdrawable },
  ];
  const setField = (k: keyof typeof bank) => (e: ChangeEvent<HTMLInputElement>) => setBank((b) => ({ ...b, [k]: e.target.value }));

  return (
    <Modal open={open} onClose={m.isPending ? () => {} : onClose} size="sm" title="Withdraw earnings" description={`Available to withdraw: ${money(wallet.withdrawable)}`}>
      <form
        className="space-y-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (valid) m.mutate();
        }}
      >
        <Field label="Amount" error={touched && errors.amount}>
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            icon={<span className="text-base font-bold text-slate-500">{currencySymbol()}</span>}
            className="h-14! text-xl! font-bold"
            invalid={touched && !!errors.amount}
          />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              disabled={q.value <= 0}
              onClick={() => setAmount(String(q.value))}
              className={cn(
                'h-11 rounded-xl border text-sm font-semibold transition disabled:opacity-40',
                value === q.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-slate-700 hover:border-slate-300',
              )}
            >
              {q.label}
            </button>
          ))}
        </div>
        <div className="space-y-3 rounded-2xl border border-line bg-slate-50/60 p-3.5">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Landmark className="h-4 w-4 text-brand-600" /> Bank account
          </p>
          <Field label="Bank name" error={touched && errors.bankName}>
            <Input value={bank.bankName} onChange={setField('bankName')} placeholder="e.g. Chase" autoComplete="off" invalid={touched && !!errors.bankName} />
          </Field>
          <Field label="Account holder" error={touched && errors.accountName}>
            <Input value={bank.accountName} onChange={setField('accountName')} placeholder="Name on the account" autoComplete="name" invalid={touched && !!errors.accountName} />
          </Field>
          <Field label="Account number" error={touched && errors.accountNumber}>
            <Input value={bank.accountNumber} onChange={setField('accountNumber')} placeholder="Account number or IBAN" autoComplete="off" invalid={touched && !!errors.accountNumber} />
          </Field>
        </div>
        <Button type="submit" size="lg" full loading={m.isPending} leftIcon={<ArrowDownToLine className="h-5 w-5" />}>
          Request {value > 0 ? money(value) : ''} withdrawal
        </Button>
        <p className="text-center text-xs text-muted">Payouts are reviewed by our team, usually within 1–2 business days.</p>
      </form>
    </Modal>
  );
}

function CashSheet({ open, onClose, amount }: { open: boolean; onClose: () => void; amount: number }) {
  const settings = useSettings();
  const startChat = useStartChat('/driver/chat');
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Cash in hand">
      <div className="rounded-2xl bg-amber-50 p-4 text-center ring-1 ring-inset ring-amber-200">
        <p className="text-xs font-semibold text-amber-800">Cash to deposit</p>
        <p className="mt-1 text-3xl font-extrabold tracking-tight text-amber-950">{money(amount)}</p>
      </div>
      <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
        <li className="flex gap-2.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
          This is the cash you collected on cash-on-delivery orders. It belongs to {settings.businessName} and its partner stores.
        </li>
        <li className="flex gap-2.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
          Hand it over at your zone hub or to a {settings.businessName} agent. Your balance updates as soon as the deposit is recorded.
        </li>
        <li className="flex gap-2.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
          Your own earnings are paid separately into your wallet.
        </li>
      </ul>
      <div className="mt-5 grid gap-2 pb-1">
        <Button
          size="lg"
          full
          leftIcon={<Headset className="h-5 w-5" />}
          onClick={() => {
            onClose();
            startChat({ support: true });
          }}
        >
          Chat with support
        </Button>
        {settings.businessPhone && (
          <a href={`tel:${settings.businessPhone.replace(/[^\d+]/g, '')}`} className="flex h-11 items-center justify-center text-sm font-semibold text-brand-700">
            Call {settings.businessPhone}
          </a>
        )}
      </div>
    </Modal>
  );
}
