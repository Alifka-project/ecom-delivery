import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Gift, HandCoins, Plus, RotateCcw, ShieldCheck, ShoppingBag, Sparkles, Wallet, WalletCards, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currencySymbol, dateTime, money, num, WALLET_TX_LABEL } from '@/lib/format';
import type { Paged, PaymentStart, WalletTx } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { Button, Card, CardHeader, Chip, EmptyState, ErrorState, Field, Input, Modal, Pagination } from '@/components/ui';
import { cleanErrorMessage } from './forms';
import { HeroDecor, IconBadge, RowsSkeleton, humanize, redirectToPayment, useSyncBalances, useUid } from './helpers';

type WalletData = Paged<WalletTx> & { balance: number };

const TX_ICON: Record<string, ReactNode> = {
  add_fund: <Plus />,
  order_payment: <ShoppingBag />,
  order_refund: <RotateCcw />,
  loyalty_convert: <Sparkles />,
  referral_bonus: <Gift />,
  admin_credit: <ShieldCheck />,
  admin_debit: <ShieldCheck />,
};

export default function WalletPage() {
  const { settings } = useAppConfig();
  const uid = useUid();
  const [page, setPage] = useState(1);
  const [topup, setTopup] = useState(false);
  const q = useQuery({
    queryKey: ['customer', 'wallet', uid, page],
    queryFn: () => api.get<WalletData>('/customer/wallet', { page, limit: 15 }),
    placeholderData: keepPreviousData,
    // Always refetch on visit: the balance may have changed on the payment page.
    staleTime: 0,
  });
  useSyncBalances(q.data?.balance);
  const balance = q.data?.balance;

  const ways = [
    { icon: <RotateCcw />, tone: 'blue' as const, title: 'Refunds', text: 'Approved refunds and paid orders that get canceled are credited here instantly.' },
    settings.referralEnabled && {
      icon: <Gift />,
      tone: 'orange' as const,
      title: 'Referral bonuses',
      text: `Get ${money(settings.referralBonus)} each time a friend you invited completes their first order.`,
    },
    settings.loyaltyEnabled && { icon: <Sparkles />, tone: 'violet' as const, title: 'Loyalty points', text: 'Convert your points into wallet credit whenever you like.' },
    { icon: <Zap />, tone: 'green' as const, title: 'One-tap payments', text: 'Pay for orders and parcels with your balance at checkout.' },
  ].filter((w): w is Exclude<typeof w, false> => !!w);

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Wallet</h1>
        <p className="mt-1 text-sm text-muted">Your balance for faster checkout — refunds and rewards land here too.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-6 text-white shadow-lift sm:p-7 xl:col-span-3">
          <HeroDecor />
          <div className="relative">
            <div className="flex items-center gap-2 text-sm font-medium text-white/80">
              <WalletCards className="h-4 w-4" />
              Available balance
            </div>
            {balance === undefined ? (
              <div className="mt-2 h-11 w-44 animate-pulse rounded-xl bg-white/20" />
            ) : (
              <p className="mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">{money(balance)}</p>
            )}
            <p className="mt-2 max-w-sm text-sm text-white/75">Use it for any order or parcel delivery. No fees, no expiry.</p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {settings.walletTopupEnabled ? (
                <Button variant="white" onClick={() => setTopup(true)} leftIcon={<Plus className="h-4 w-4" />}>
                  Add money
                </Button>
              ) : (
                <span className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white/80">Top-ups are currently unavailable</span>
              )}
              {!settings.walletEnabled && <span className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white/80">Wallet payments are paused right now</span>}
            </div>
          </div>
        </div>

        <Card className="xl:col-span-2">
          <CardHeader title="How money gets here" />
          <ul className="space-y-3.5">
            {ways.map((w) => (
              <li key={w.title} className="flex gap-3">
                <IconBadge tone={w.tone} size="sm">
                  {w.icon}
                </IconBadge>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{w.title}</p>
                  <p className="text-xs leading-relaxed text-muted">{w.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Transactions" subtitle={q.data ? `${num(q.data.total)} in total` : undefined} />
        {q.isLoading ? (
          <RowsSkeleton />
        ) : q.isError && !q.data ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} className="py-8" />
        ) : !q.data?.data.length ? (
          <EmptyState
            icon={<Wallet />}
            title="No transactions yet"
            description="Top-ups, payments, refunds and rewards will show up here."
            className="py-10"
            action={
              settings.walletTopupEnabled && (
                <Button variant="soft" size="sm" onClick={() => setTopup(true)} leftIcon={<Plus className="h-4 w-4" />}>
                  Add money
                </Button>
              )
            }
          />
        ) : (
          <>
            <ul className={cn('-my-1 divide-y divide-line transition-opacity', q.isPlaceholderData && 'opacity-60')}>
              {q.data.data.map((t) => {
                const credit = t.amount >= 0;
                return (
                  <li key={t.id} className="flex items-center gap-3 py-3.5">
                    <IconBadge tone={credit ? 'green' : 'gray'}>{TX_ICON[t.type] ?? <HandCoins />}</IconBadge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{WALLET_TX_LABEL[t.type] ?? humanize(t.type)}</p>
                      <p className="truncate text-xs text-muted">{t.note || (t.reference ? `Ref. ${t.reference}` : dateTime(t.createdAt))}</p>
                      {(t.note || t.reference) && <p className="text-[11px] text-slate-400">{dateTime(t.createdAt)}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={cn('text-sm font-bold tabular-nums', credit ? 'text-emerald-600' : 'text-ink')}>{money(t.amount, { sign: true })}</p>
                      <p className="text-[11px] tabular-nums text-muted">Bal. {money(t.balance)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pages={q.data.pages} onChange={setPage} className="mt-4 border-t border-line pt-4" />
          </>
        )}
      </Card>

      {topup && <TopupModal onClose={() => setTopup(false)} />}
    </>
  );
}

function TopupModal({ onClose }: { onClose: () => void }) {
  const { settings, gateway } = useAppConfig();
  const navigate = useNavigate();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { minTopup: min, maxTopup: max } = settings;

  const presets = useMemo(() => {
    const list = [10, 20, 50, 100, 200, 500].filter((v) => v >= min && v <= max);
    return (list.length ? list : [min]).slice(0, 5);
  }, [min, max]);

  const submit = async () => {
    const n = Math.round(Number(amount) * 100) / 100;
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) return setError('Enter the amount you want to add');
    if (n < min) return setError(`The minimum top-up is ${money(min)}`);
    if (n > max) return setError(`The maximum top-up is ${money(max)}`);
    setError('');
    setBusy(true);
    try {
      const p = await api.post<PaymentStart>('/customer/wallet/topup', { amount: n });
      redirectToPayment(p, navigate);
    } catch (e) {
      toast.error(cleanErrorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      size="sm"
      title="Add money"
      description={`Top up between ${money(min)} and ${money(max)}.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Continue to payment
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-4"
      >
        <Field label="Amount" error={error} htmlFor="topup-amount">
          <Input
            id="topup-amount"
            autoFocus
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step="0.01"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (error) setError('');
            }}
            invalid={!!error}
            placeholder="0.00"
            icon={<span className="text-sm font-semibold text-slate-500">{currencySymbol()}</span>}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {presets.map((v) => (
            <Chip
              key={v}
              active={Number(amount) === v}
              onClick={() => {
                setAmount(String(v));
                setError('');
              }}
            >
              {money(v)}
            </Chip>
          ))}
        </div>
        <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-muted">
          <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-brand-600" />
          {gateway === 'stripe'
            ? "You'll be taken to our secure card payment page. The money is added as soon as the payment succeeds."
            : "You'll continue to our secure test checkout — no real card is charged."}
        </p>
      </form>
    </Modal>
  );
}
