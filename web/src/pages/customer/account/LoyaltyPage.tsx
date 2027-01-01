import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, Gift, PauseCircle, ShoppingBag, Sparkles, TrendingUp, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money, num } from '@/lib/format';
import type { LoyaltyTx, Paged } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { reloadSession } from '@/hooks/useSession';
import { Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Pagination } from '@/components/ui';
import { cleanErrorMessage } from './forms';
import { HeroDecor, IconBadge, RowsSkeleton, useSyncBalances, useUid } from './helpers';

type LoyaltyData = Paged<LoyaltyTx> & { points: number; exchangeRate: number; minConvert: number; pointsPerCurrency: number };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function LoyaltyPage() {
  const settings = useSettings();
  const uid = useUid();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['customer', 'loyalty', uid, page],
    queryFn: () => api.get<LoyaltyData>('/customer/loyalty', { page, limit: 15 }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  useSyncBalances(undefined, q.data?.points);
  const d = q.data;
  const rate = d?.exchangeRate || settings.loyaltyExchangeRate || 1;
  const min = d?.minConvert ?? settings.loyaltyMinConvert;
  const perCurrency = d?.pointsPerCurrency ?? settings.loyaltyPointsPerCurrency;
  const points = d?.points ?? 0;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Loyalty points</h1>
        <p className="mt-1 text-sm text-muted">Earn points on every delivered order and turn them into wallet credit.</p>
      </div>

      {!settings.loyaltyEnabled && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">The loyalty program is paused</p>
            <p className="mt-0.5 text-amber-800">You can't earn or convert points right now. Your balance is safe and will be here when it's back.</p>
          </div>
        </div>
      )}

      {q.isError && !d ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-violet-700 to-indigo-800 p-6 text-white shadow-lift sm:p-7 xl:col-span-3">
              <HeroDecor />
              <div className="relative">
                <div className="flex items-center gap-2 text-sm font-medium text-white/80">
                  <Sparkles className="h-4 w-4" />
                  Your points
                </div>
                {!d ? (
                  <div className="mt-2 h-11 w-40 animate-pulse rounded-xl bg-white/20" />
                ) : (
                  <p className="mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">
                    {num(points)} <span className="text-lg font-bold text-white/70">pts</span>
                  </p>
                )}
                <p className="mt-2 text-sm text-white/80">
                  Worth <span className="font-bold text-white">{money(round2(points / rate))}</span> in wallet credit
                </p>
                {d && points < min && (
                  <div className="mt-5 max-w-sm">
                    <div className="h-2 overflow-hidden rounded-full bg-white/20">
                      <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.min(100, (points / Math.max(1, min)) * 100)}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-white/80">
                      {num(min - points)} more points to unlock your first conversion
                    </p>
                  </div>
                )}
              </div>
            </div>

            {settings.loyaltyEnabled && d && <ConvertCard points={points} rate={rate} min={min} />}
          </div>

          <Card className="mt-5">
            <CardHeader title="How it works" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Step
                icon={<ShoppingBag />}
                tone="blue"
                title="Order & earn"
                text={`Get ${num(perCurrency)} point${perCurrency === 1 ? '' : 's'} for every ${money(1)} you spend on items and parcel deliveries.`}
              />
              <Step icon={<TrendingUp />} tone="violet" title="Points add up" text="Points land in your balance as soon as your order is delivered." />
              <Step icon={<Wallet />} tone="green" title="Convert to credit" text={`${num(rate)} points = ${money(1)}. Convert from ${num(min)} points and spend it at checkout.`} />
            </div>
          </Card>

          <Card className="mt-5">
            <CardHeader title="Points history" subtitle={d ? `${num(d.total)} ${d.total === 1 ? 'entry' : 'entries'}` : undefined} />
            {q.isLoading ? (
              <RowsSkeleton />
            ) : !d?.data.length ? (
              <EmptyState
                icon={<Sparkles />}
                title="No points yet"
                description="Place your first order — points are added once it's delivered."
                className="py-10"
                action={
                  <Link to="/" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                    Start shopping <ArrowRight className="h-4 w-4" />
                  </Link>
                }
              />
            ) : (
              <>
                <ul className={cn('-my-1 divide-y divide-line transition-opacity', q.isPlaceholderData && 'opacity-60')}>
                  {d.data.map((t) => {
                    const earned = t.points >= 0;
                    const credit = t.reference?.startsWith('wallet:') ? Number(t.reference.slice(7)) : null;
                    return (
                      <li key={t.id} className="flex items-center gap-3 py-3.5">
                        <IconBadge tone={earned ? 'violet' : 'green'}>{earned ? <Gift /> : <Wallet />}</IconBadge>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">
                            {earned ? (t.reference ? `Earned on order #${t.reference}` : 'Points earned') : 'Converted to wallet credit'}
                          </p>
                          <p className="truncate text-xs text-muted">
                            {credit !== null && Number.isFinite(credit) ? `${money(credit)} added to wallet · ` : ''}
                            {dateTime(t.createdAt)}
                          </p>
                        </div>
                        <p className={cn('shrink-0 text-sm font-bold tabular-nums', earned ? 'text-violet-700' : 'text-ink')}>
                          {earned ? '+' : '−'}
                          {num(Math.abs(t.points))} pts
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <Pagination page={page} pages={d.pages} onChange={setPage} className="mt-4 border-t border-line pt-4" />
              </>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function Step({ icon, tone, title, text }: { icon: ReactNode; tone: 'blue' | 'violet' | 'green'; title: string; text: string }) {
  return (
    <div className="flex gap-3 sm:flex-col">
      <IconBadge tone={tone}>{icon}</IconBadge>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{text}</p>
      </div>
    </div>
  );
}

function ConvertCard({ points, rate, min }: { points: number; rate: number; min: number }) {
  const qc = useQueryClient();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Math.floor(Number(value) || 0);
  const canConvert = points >= min;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!n) return setError('Enter how many points to convert');
    if (n < min) return setError(`Convert at least ${num(min)} points`);
    if (n > points) return setError(`You have ${num(points)} points`);
    setError('');
    setBusy(true);
    try {
      const r = await api.post<{ ok: boolean; amount: number; balance: number }>('/customer/loyalty/convert', { points: n });
      toast.success(`${num(n)} points converted`, { description: `${money(r.amount)} was added to your wallet.` });
      setValue('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['customer', 'loyalty'] }),
        qc.invalidateQueries({ queryKey: ['customer', 'wallet'] }),
        qc.invalidateQueries({ queryKey: ['customer', 'summary'] }),
        reloadSession().catch(() => undefined),
      ]);
    } catch (err) {
      setError(cleanErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Convert to wallet credit" subtitle={`${num(rate)} points = ${money(1)} · minimum ${num(min)} points`} />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Points to convert" error={error} htmlFor="loyalty-points">
          <Input
            id="loyalty-points"
            type="number"
            inputMode="numeric"
            min={min}
            max={points}
            step={1}
            value={value}
            disabled={!canConvert || busy}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            invalid={!!error}
            placeholder={canConvert ? String(min) : `${num(min)} needed`}
            suffix={
              canConvert && (
                <button type="button" onClick={() => setValue(String(points))} className="rounded-md px-1 text-xs font-bold text-brand-700 hover:underline">
                  MAX
                </button>
              )
            }
          />
        </Field>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 text-sm">
          <span className="text-muted">You'll receive</span>
          <span className="font-bold text-ink">{money(round2(Math.max(0, n) / rate))}</span>
        </div>
        <Button type="submit" full loading={busy} disabled={!canConvert} leftIcon={<BadgeCheck className="h-4 w-4" />}>
          Convert points
        </Button>
        {!canConvert && <p className="text-center text-xs text-muted">Keep ordering — you can convert once you reach {num(min)} points.</p>}
      </form>
    </Card>
  );
}
