import type { ReactNode } from 'react';
import { AlertTriangle, Coins, Gift, Info, Repeat, Sparkles, UserPlus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { money, num } from '@/lib/format';
import { Badge, Card, CardHeader, ErrorState, Field, PageHeader, Skeleton } from '@/components/ui';
import { checkNumber, NumberInput, SaveBar, ToggleRow, useSettingsDraft, type Errors, type SettingKey } from './ops/settingsKit';

const KEYS: SettingKey[] = ['loyaltyEnabled', 'loyaltyPointsPerCurrency', 'loyaltyExchangeRate', 'loyaltyMinConvert', 'referralEnabled', 'referralBonus'];
const SAMPLE_SPEND = 50;
const SAMPLE_BALANCE = 1250;

const pct = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;

export default function LoyaltySettingsPage() {
  const s = useSettingsDraft();
  const v = s.draft;
  const header = <PageHeader title="Loyalty & referral" subtitle="Reward repeat customers with points and grow through word of mouth." />;

  if (s.query.isError && !v) {
    return (
      <>
        {header}
        <Card>
          <ErrorState error={s.query.error} onRetry={() => s.query.refetch()} />
        </Card>
      </>
    );
  }
  if (!v) {
    return (
      <>
        {header}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <Skeleton className="h-96 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </div>
          <Skeleton className="h-[420px] rounded-2xl" />
        </div>
      </>
    );
  }

  const errors: Errors = {};
  const check = (k: SettingKey, opts?: Parameters<typeof checkNumber>[1]) => {
    const msg = checkNumber(v[k] as number, opts);
    if (msg) errors[k] = msg;
  };
  check('loyaltyPointsPerCurrency', { max: 1000, positive: v.loyaltyEnabled });
  check('loyaltyExchangeRate', { positive: true, max: 1_000_000 });
  check('loyaltyMinConvert', { integer: true, max: 1_000_000 });
  check('referralBonus', { max: 10_000, positive: v.referralEnabled });
  const errorCount = Object.keys(errors).length;

  // Preview numbers (mirror the server: points = floor(spend × rate); wallet credit = points ÷ exchange rate).
  const perUnit = Number.isFinite(v.loyaltyPointsPerCurrency) ? Math.max(0, v.loyaltyPointsPerCurrency) : 0;
  const rate = Number.isFinite(v.loyaltyExchangeRate) && v.loyaltyExchangeRate > 0 ? v.loyaltyExchangeRate : null;
  const minPoints = Number.isFinite(v.loyaltyMinConvert) ? Math.max(0, v.loyaltyMinConvert) : 0;
  const bonus = Number.isFinite(v.referralBonus) ? Math.max(0, v.referralBonus) : 0;
  const earned = Math.floor(SAMPLE_SPEND * perUnit);
  const back = rate ? (perUnit / rate) * 100 : null;
  const worth = (points: number) => (rate ? money(points / rate) : '—');

  return (
    <>
      {header}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader
              title="Loyalty points"
              subtitle="Customers earn points on completed orders and turn them into wallet balance."
              action={<Badge tone={v.loyaltyEnabled ? 'green' : 'gray'} dot>{v.loyaltyEnabled ? 'On' : 'Off'}</Badge>}
            />
            <div className="border-b border-line">
              <ToggleRow
                label="Loyalty program"
                description="Points are added when an order is delivered. Turning it off stops new points — existing balances are kept."
                checked={v.loyaltyEnabled}
                onChange={(x) => s.set('loyaltyEnabled', x)}
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Points per 1 spent" error={errors.loyaltyPointsPerCurrency} hint={`Points for every ${money(1)} of items bought`}>
                <NumberInput value={v.loyaltyPointsPerCurrency} onChange={(x) => s.set('loyaltyPointsPerCurrency', x)} invalid={!!errors.loyaltyPointsPerCurrency} suffix="pts" />
              </Field>
              <Field label="Points for 1 in wallet" error={errors.loyaltyExchangeRate} hint={`Points needed for ${money(1)} of wallet balance`}>
                <NumberInput value={v.loyaltyExchangeRate} onChange={(x) => s.set('loyaltyExchangeRate', x)} invalid={!!errors.loyaltyExchangeRate} suffix="pts" />
              </Field>
              <Field label="Minimum to convert" error={errors.loyaltyMinConvert} hint="Smallest balance a customer can convert">
                <NumberInput integer value={v.loyaltyMinConvert} onChange={(x) => s.set('loyaltyMinConvert', x)} invalid={!!errors.loyaltyMinConvert} suffix="pts" />
              </Field>
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <Info className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
              Points are earned on the item total after discounts and coupons — delivery fees, tax and tips don’t count. Parcel deliveries earn points on the delivery fee.
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Referral rewards"
              subtitle="Every customer gets a personal code to share with friends."
              action={<Badge tone={v.referralEnabled ? 'green' : 'gray'} dot>{v.referralEnabled ? 'On' : 'Off'}</Badge>}
            />
            <div className="border-b border-line">
              <ToggleRow
                label="Referral program"
                description="When a friend signs up with a code and completes their first order, the person who invited them gets a wallet credit."
                checked={v.referralEnabled}
                onChange={(x) => s.set('referralEnabled', x)}
              />
            </div>
            <div className="mt-4 max-w-xs">
              <Field label="Reward for the inviter" error={errors.referralBonus} hint="Wallet credit, paid once per new customer">
                <NumberInput value={v.referralBonus} onChange={(x) => s.set('referralBonus', x)} invalid={!!errors.referralBonus} prefix={v.currencySymbol || '$'} />
              </Field>
            </div>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-24">
          <CardHeader title="How it works for customers" subtitle="Updates as you type" />
          <div className={cn('rounded-2xl bg-linear-to-br from-brand-600 to-brand-800 p-4 text-white shadow-soft', !v.loyaltyEnabled && 'opacity-60 grayscale')}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Loyalty points</p>
              <Gift className="h-4 w-4 text-white/70" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight">{num(SAMPLE_BALANCE)}</p>
            <p className="text-sm text-white/80">Worth {worth(SAMPLE_BALANCE)} in the wallet</p>
          </div>

          <ul className="mt-5 space-y-4">
            {v.loyaltyEnabled ? (
              <>
                <Step icon={<Coins />} title="Earn">
                  Spending {money(SAMPLE_SPEND)} earns <b className="text-ink">{num(earned)} points</b>.
                </Step>
                <Step icon={<Repeat />} title="Convert">
                  {rate ? (
                    <>
                      <b className="text-ink">{num(rate)} points = {money(1)}</b> of wallet balance.{' '}
                      {minPoints > 0 ? `Customers can convert from ${num(minPoints)} points (${worth(minPoints)}).` : 'Any balance can be converted.'}
                    </>
                  ) : (
                    'Set how many points make 1 in the wallet.'
                  )}
                </Step>
                {back !== null && (
                  <Step icon={<Sparkles />} title="Reward rate">
                    That’s about <b className="text-ink">{pct(back)} back</b> on every order.
                    {back > 20 && (
                      <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-amber-700">
                        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                        Very generous — double-check the numbers.
                      </span>
                    )}
                  </Step>
                )}
              </>
            ) : (
              <Step icon={<Coins />} title="Loyalty points are off" muted>
                Customers don’t earn new points. They can still see their balance.
              </Step>
            )}
            {v.referralEnabled ? (
              <Step icon={<UserPlus />} title="Refer a friend">
                Invite a friend — when they complete their first order, the inviter gets <b className="text-ink">{money(bonus)}</b> in their wallet.
              </Step>
            ) : (
              <Step icon={<UserPlus />} title="Referral rewards are off" muted>
                Codes still work for sign-up, but no credit is paid.
              </Step>
            )}
          </ul>
        </Card>
      </div>

      <SaveBar
        dirty={s.dirtyKeys(KEYS).length > 0}
        saving={s.saving}
        onSave={() => s.save(KEYS)}
        onDiscard={() => s.reset(KEYS)}
        blocked={errorCount ? `Fix ${errorCount} ${errorCount === 1 ? 'field' : 'fields'} to save` : undefined}
      />
    </>
  );
}

function Step({ icon, title, children, muted }: { icon: ReactNode; title: string; children: ReactNode; muted?: boolean }) {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]',
          muted ? 'bg-slate-100 text-slate-400' : 'bg-brand-50 text-brand-700',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 text-sm text-slate-600">
        <p className={cn('font-semibold', muted ? 'text-slate-500' : 'text-ink')}>{title}</p>
        <div className="mt-0.5">{children}</div>
      </div>
    </li>
  );
}
