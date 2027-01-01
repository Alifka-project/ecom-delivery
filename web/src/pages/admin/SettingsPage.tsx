import type { ReactNode } from 'react';
import {
  AlertTriangle, AtSign, Bike, Building2, Construction, CreditCard, FileText, FlaskConical, Globe, HelpCircle, Percent, RotateCcw, ShieldCheck, Smartphone, Store as StoreIcon, Truck, Wallet, XCircle,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { AdminSettings } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { Badge, Card, CardHeader, confirm, ErrorState, Field, ImageUpload, Input, PageHeader, RadioCards, SegmentedControl, Select, Skeleton, Tabs, Textarea } from '@/components/ui';
import { useQueryState } from './ops/shared';
import { checkNumber, FaqEditor, ListEditor, NumberInput, SaveBar, ToggleRow, useSettingsDraft, type Errors, type SettingKey } from './ops/settingsKit';

const TABS = [
  { value: 'business', label: 'Business', icon: Building2, keys: ['businessName', 'businessTagline', 'logo', 'businessEmail', 'businessPhone', 'businessAddress'] },
  { value: 'currency', label: 'Currency', icon: Wallet, keys: ['currencySymbol', 'currencyCode', 'currencyPosition', 'currencyDecimals'] },
  {
    value: 'orders',
    label: 'Orders & delivery',
    icon: Truck,
    keys: ['orderConfirmationModel', 'scheduleOrderEnabled', 'deliveryVerification', 'dmMaxActiveOrders', 'autoCancelUnpaidMinutes', 'freeDeliveryOver', 'serviceFee', 'taxRate', 'parcelPerKmCharge', 'parcelMinCharge'],
  },
  { value: 'commission', label: 'Commission', icon: Percent, keys: ['defaultCommission', 'deliveryCommission'] },
  { value: 'payments', label: 'Payments', icon: CreditCard, keys: ['codEnabled', 'walletEnabled', 'digitalPaymentEnabled', 'tipsEnabled', 'walletTopupEnabled', 'minTopup', 'maxTopup'] },
  { value: 'refunds', label: 'Refunds', icon: RotateCcw, keys: ['refundEnabled', 'refundDays', 'refundReasons'] },
  { value: 'cancellation', label: 'Cancellation', icon: XCircle, keys: ['cancellationReasons', 'storeCancellationReasons'] },
  { value: 'pages', label: 'Pages', icon: FileText, keys: ['pageAbout', 'pageTerms', 'pagePrivacy', 'pageRefund'] },
  { value: 'faqs', label: 'FAQs', icon: HelpCircle, keys: ['faqs'] },
  { value: 'apps', label: 'Apps & social', icon: Smartphone, keys: ['appStoreUrl', 'playStoreUrl', 'socialFacebook', 'socialInstagram', 'socialX'] },
  { value: 'maintenance', label: 'Maintenance', icon: Construction, keys: ['maintenanceMode'] },
] as const satisfies ReadonlyArray<{ value: string; label: string; icon: unknown; keys: readonly SettingKey[] }>;

type TabValue = (typeof TABS)[number]['value'];

const LINK_KEYS = ['appStoreUrl', 'playStoreUrl', 'socialFacebook', 'socialInstagram', 'socialX'] as const;

function validate(tab: TabValue, v: AdminSettings): Errors {
  const e: Errors = {};
  const n = (k: SettingKey, opts?: Parameters<typeof checkNumber>[1]) => {
    const msg = checkNumber(v[k] as number, opts);
    if (msg) e[k] = msg;
  };
  switch (tab) {
    case 'business':
      if (!v.businessName.trim()) e.businessName = 'Business name is required';
      if (v.businessEmail.trim() && !/^\S+@\S+\.\S+$/.test(v.businessEmail.trim())) e.businessEmail = 'Enter a valid email address';
      break;
    case 'currency':
      if (!v.currencySymbol.trim()) e.currencySymbol = 'Required';
      if (!/^[A-Za-z]{3}$/.test(v.currencyCode.trim())) e.currencyCode = 'Use a 3-letter code, e.g. USD';
      n('currencyDecimals', { integer: true, max: 3 });
      break;
    case 'orders':
      n('dmMaxActiveOrders', { integer: true, min: 1, max: 20 });
      n('autoCancelUnpaidMinutes', { integer: true, min: 5, max: 1440 });
      n('freeDeliveryOver');
      n('serviceFee');
      n('taxRate', { max: 100 });
      n('parcelPerKmCharge');
      n('parcelMinCharge');
      break;
    case 'commission':
      n('defaultCommission', { max: 100 });
      n('deliveryCommission', { max: 100 });
      break;
    case 'payments':
      if (!v.codEnabled && !v.walletEnabled && !v.digitalPaymentEnabled) e.codEnabled = 'Keep at least one payment method on, or customers can’t check out.';
      n('minTopup');
      n('maxTopup', { positive: true });
      if (!e.minTopup && !e.maxTopup && v.minTopup > v.maxTopup) e.maxTopup = 'Must be at least the minimum';
      break;
    case 'refunds':
      n('refundDays', { integer: true, min: 1, max: 365 });
      if (v.refundEnabled && !v.refundReasons.some((r) => r.trim())) e.refundReasons = 'Add at least one reason';
      break;
    case 'cancellation':
      if (!v.cancellationReasons.some((r) => r.trim())) e.cancellationReasons = 'Add at least one reason';
      if (!v.storeCancellationReasons.some((r) => r.trim())) e.storeCancellationReasons = 'Add at least one reason';
      break;
    case 'faqs':
      if (v.faqs.some((f) => !!f.q.trim() !== !!f.a.trim())) e.faqs = 'Every question needs an answer';
      break;
    case 'apps':
      for (const k of LINK_KEYS) {
        const val = v[k].trim();
        if (val && val !== '#' && !/^https?:\/\/\S+$/i.test(val)) e[k] = 'Use a full link starting with https://';
      }
      break;
  }
  return e;
}

export default function SettingsPage() {
  const { gateway } = useAppConfig();
  const { get, set: setParam } = useQueryState();
  const tab = TABS.find((t) => t.value === get('tab')) || TABS[0];
  const s = useSettingsDraft();
  const v = s.draft;

  const header = <PageHeader title="Business settings" subtitle="Platform-wide rules for stores, riders and customers. Each section saves on its own." />;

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
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <Skeleton className="hidden h-[440px] rounded-2xl lg:block" />
          <div className="space-y-6">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
          </div>
        </div>
      </>
    );
  }

  const set = s.set;
  const keys = [...tab.keys] as SettingKey[];
  const dirty = s.dirtyKeys(keys).length > 0;
  const errors = validate(tab.value, v);
  const errorCount = Object.keys(errors).length;
  const sym = v.currencySymbol || '$';

  const goTab = (value: TabValue) => {
    setParam({ tab: value === 'business' ? null : value });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async () => {
    if (tab.value === 'maintenance' && v.maintenanceMode && !s.server?.maintenanceMode) {
      const ok = await confirm({
        title: 'Turn on maintenance mode?',
        message: 'Customers will see a maintenance notice and cannot place new orders until you turn it off.',
        confirmText: 'Turn on',
        tone: 'danger',
      });
      if (!ok) return;
    }
    s.save(keys);
  };

  const previewMoney = (amount: number) => {
    const dec = Number.isInteger(v.currencyDecimals) && v.currencyDecimals >= 0 && v.currencyDecimals <= 3 ? v.currencyDecimals : 2;
    const abs = amount.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return v.currencyPosition === 'right' ? `${abs}${sym}` : `${sym}${abs}`;
  };

  // Commission example
  const commissionPct = Number.isFinite(v.defaultCommission) ? v.defaultCommission : 0;
  const deliveryPct = Number.isFinite(v.deliveryCommission) ? v.deliveryCommission : 0;
  const exOrder = 100;
  const exFee = 5;
  const exCommission = (exOrder * commissionPct) / 100;
  const exDelivery = (exFee * deliveryPct) / 100;

  let body: ReactNode = null;
  switch (tab.value) {
    case 'business':
      body = (
        <Card>
          <CardHeader title="Business profile" subtitle="Shown on the storefront, in emails and on receipts." />
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-[150px_minmax(0,1fr)]">
            <Field label="Logo" hint="Square image works best">
              <ImageUpload value={v.logo || null} onChange={(url) => set('logo', url ?? '')} label="Upload logo" className="w-[150px]" />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Business name" required error={errors.businessName} className="sm:col-span-2">
                <Input value={v.businessName} maxLength={60} invalid={!!errors.businessName} onChange={(e) => set('businessName', e.target.value)} />
              </Field>
              <Field label="Tagline" hint="A short line under your name" className="sm:col-span-2">
                <Input value={v.businessTagline} maxLength={120} onChange={(e) => set('businessTagline', e.target.value)} />
              </Field>
              <Field label="Support email" error={errors.businessEmail}>
                <Input type="email" value={v.businessEmail} invalid={!!errors.businessEmail} onChange={(e) => set('businessEmail', e.target.value)} />
              </Field>
              <Field label="Support phone">
                <Input type="tel" value={v.businessPhone} onChange={(e) => set('businessPhone', e.target.value)} />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Textarea rows={2} value={v.businessAddress} maxLength={200} onChange={(e) => set('businessAddress', e.target.value)} />
              </Field>
            </div>
          </div>
        </Card>
      );
      break;

    case 'currency':
      body = (
        <Card>
          <CardHeader title="Currency" subtitle="Used for every price, fee and payout on the platform." />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Symbol" required error={errors.currencySymbol}>
              <Input value={v.currencySymbol} maxLength={5} invalid={!!errors.currencySymbol} onChange={(e) => set('currencySymbol', e.target.value)} />
            </Field>
            <Field label="Currency code" required error={errors.currencyCode} hint={gateway === 'stripe' ? 'Stripe charges in the server’s STRIPE_CURRENCY — keep them in sync.' : 'ISO 4217, e.g. USD, EUR, AED'}>
              <Input value={v.currencyCode} maxLength={3} invalid={!!errors.currencyCode} onChange={(e) => set('currencyCode', e.target.value.toUpperCase())} />
            </Field>
            <Field label="Symbol position">
              <SegmentedControl
                className="w-full"
                value={v.currencyPosition}
                onChange={(p) => set('currencyPosition', p)}
                options={[
                  { value: 'left', label: `Before · ${sym}10` },
                  { value: 'right', label: `After · 10${sym}` },
                ]}
              />
            </Field>
            <Field label="Decimal places" error={errors.currencyDecimals}>
              <Select
                value={String(v.currencyDecimals)}
                onChange={(e) => set('currencyDecimals', Number(e.target.value))}
                options={[0, 1, 2, 3].map((d) => ({ value: String(d), label: `${d} — ${(1234).toFixed(d)}` }))}
              />
            </Field>
          </div>
          <div className="mt-5 rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-muted">Preview</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-ink">{previewMoney(1234.5)}</p>
            <p className="mt-1 text-sm text-muted">
              Delivery fee {previewMoney(2.99)} · Item {previewMoney(12)}
            </p>
          </div>
        </Card>
      );
      break;

    case 'orders':
      body = (
        <>
          <Card>
            <CardHeader title="Order flow" subtitle="How new orders move from checkout to a rider." />
            <Field label="Who confirms new orders first?">
              <RadioCards
                columns={2}
                value={v.orderConfirmationModel}
                onChange={(m) => set('orderConfirmationModel', m)}
                options={[
                  { value: 'store', label: 'The store', description: 'Stores accept each order; nearby riders are alerted once it’s confirmed.', icon: <StoreIcon className="h-5 w-5" /> },
                  { value: 'deliveryman', label: 'A rider', description: 'Riders see new orders right away and can accept before the store confirms.', icon: <Bike className="h-5 w-5" /> },
                ]}
              />
            </Field>
            <div className="mt-3 divide-y divide-line border-t border-line">
              <ToggleRow
                label="Scheduled orders"
                description="Customers can order now for a later time (stores must allow it too)."
                checked={v.scheduleOrderEnabled}
                onChange={(x) => set('scheduleOrderEnabled', x)}
              />
              <ToggleRow
                label="Delivery code verification"
                description="Riders enter the customer’s 4-digit code to complete a delivery."
                checked={v.deliveryVerification}
                onChange={(x) => set('deliveryVerification', x)}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Riders & unpaid orders" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Max active orders per rider" error={errors.dmMaxActiveOrders} hint="How many deliveries a rider can accept at once">
                <NumberInput integer value={v.dmMaxActiveOrders} onChange={(x) => set('dmMaxActiveOrders', x)} invalid={!!errors.dmMaxActiveOrders} suffix="orders" />
              </Field>
              <Field label="Cancel unpaid online orders after" error={errors.autoCancelUnpaidMinutes} hint="Checkouts not paid in time are canceled automatically">
                <NumberInput integer value={v.autoCancelUnpaidMinutes} onChange={(x) => set('autoCancelUnpaidMinutes', x)} invalid={!!errors.autoCancelUnpaidMinutes} suffix="min" />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Fees & tax" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Free delivery over" error={errors.freeDeliveryOver} hint="The platform covers delivery above this item total. 0 turns it off.">
                <NumberInput value={v.freeDeliveryOver} onChange={(x) => set('freeDeliveryOver', x)} invalid={!!errors.freeDeliveryOver} prefix={sym} />
              </Field>
              <Field label="Service fee" error={errors.serviceFee} hint="Flat platform fee on every order">
                <NumberInput value={v.serviceFee} onChange={(x) => set('serviceFee', x)} invalid={!!errors.serviceFee} prefix={sym} />
              </Field>
              <Field label="Tax rate" error={errors.taxRate} hint="Applied to the item total">
                <NumberInput value={v.taxRate} onChange={(x) => set('taxRate', x)} invalid={!!errors.taxRate} suffix="%" />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Parcel delivery" subtitle="Default pricing — a parcel type can set its own." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Charge per km" error={errors.parcelPerKmCharge}>
                <NumberInput value={v.parcelPerKmCharge} onChange={(x) => set('parcelPerKmCharge', x)} invalid={!!errors.parcelPerKmCharge} prefix={sym} suffix="/km" />
              </Field>
              <Field label="Minimum charge" error={errors.parcelMinCharge}>
                <NumberInput value={v.parcelMinCharge} onChange={(x) => set('parcelMinCharge', x)} invalid={!!errors.parcelMinCharge} prefix={sym} />
              </Field>
            </div>
          </Card>
        </>
      );
      break;

    case 'commission':
      body = (
        <Card>
          <CardHeader title="Commission" subtitle="What the platform keeps from every completed order." />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Default store commission" error={errors.defaultCommission} hint="Of the item total. Stores with a custom rate keep theirs.">
              <NumberInput value={v.defaultCommission} onChange={(x) => set('defaultCommission', x)} invalid={!!errors.defaultCommission} suffix="%" />
            </Field>
            <Field label="Delivery commission" error={errors.deliveryCommission} hint="Of the delivery fee. The rest goes to the rider.">
              <NumberInput value={v.deliveryCommission} onChange={(x) => set('deliveryCommission', x)} invalid={!!errors.deliveryCommission} suffix="%" />
            </Field>
          </div>
          <div className="mt-5 rounded-2xl border border-line bg-slate-50/70 p-4 text-sm">
            <p className="font-semibold text-ink">
              Example: a {money(exOrder)} order with a {money(exFee)} delivery fee
            </p>
            <ul className="mt-2 space-y-1.5 text-slate-600">
              <li className="flex justify-between gap-3">
                <span>Platform keeps</span>
                <span className="font-semibold tabular-nums text-ink">
                  {money(exCommission)} + {money(exDelivery)}
                </span>
              </li>
              <li className="flex justify-between gap-3">
                <span>Store receives (plus the tax it collects)</span>
                <span className="font-semibold tabular-nums text-ink">{money(exOrder - exCommission)}</span>
              </li>
              <li className="flex justify-between gap-3">
                <span>Rider receives (plus tips)</span>
                <span className="font-semibold tabular-nums text-ink">{money(exFee - exDelivery)}</span>
              </li>
            </ul>
          </div>
        </Card>
      );
      break;

    case 'payments':
      body = (
        <>
          <Card>
            <CardHeader title="Payment methods" subtitle="What customers can pay with at checkout." />
            <div className="divide-y divide-line">
              <ToggleRow label="Cash on delivery" description="Pay the rider in cash (or the store, for takeaway)." checked={v.codEnabled} onChange={(x) => set('codEnabled', x)} />
              <ToggleRow label="Wallet" description="Pay from the in-app wallet balance." checked={v.walletEnabled} onChange={(x) => set('walletEnabled', x)} />
              <ToggleRow label="Card / online payment" description="Pay online through the active payment gateway." checked={v.digitalPaymentEnabled} onChange={(x) => set('digitalPaymentEnabled', x)} />
              <ToggleRow label="Rider tips" description="Customers can add a tip for the rider at checkout." checked={v.tipsEnabled} onChange={(x) => set('tipsEnabled', x)} />
            </div>
            {errors.codEnabled && (
              <p className="mt-2 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {errors.codEnabled}
              </p>
            )}
          </Card>
          <Card>
            <CardHeader title="Wallet top-up" />
            <div className="border-b border-line">
              <ToggleRow label="Allow wallet top-up" description="Customers add money to their wallet with an online payment." checked={v.walletTopupEnabled} onChange={(x) => set('walletTopupEnabled', x)} />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Minimum top-up" error={errors.minTopup}>
                <NumberInput value={v.minTopup} onChange={(x) => set('minTopup', x)} invalid={!!errors.minTopup} prefix={sym} />
              </Field>
              <Field label="Maximum top-up" error={errors.maxTopup}>
                <NumberInput value={v.maxTopup} onChange={(x) => set('maxTopup', x)} invalid={!!errors.maxTopup} prefix={sym} />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Payment gateway" subtitle="Processes card / online payments and wallet top-ups." />
            <div className="flex items-start gap-4 rounded-2xl border border-line p-4">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', gateway === 'stripe' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-600')}>
                {gateway === 'stripe' ? <ShieldCheck className="h-5 w-5" /> : <FlaskConical className="h-5 w-5" />}
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                  {gateway === 'stripe' ? 'Stripe Checkout' : 'Sandbox checkout'}
                  <Badge tone="green" dot>
                    Active
                  </Badge>
                </p>
                <p className="mt-1 text-sm text-muted">
                  {gateway === 'stripe' ? (
                    <>Card payments are processed by Stripe. Remove STRIPE_SECRET_KEY from the server’s .env and restart the API to go back to the sandbox.</>
                  ) : (
                    <>
                      A built-in test checkout — no real money moves. Set <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-ink">STRIPE_SECRET_KEY</code> (and{' '}
                      <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-ink">STRIPE_WEBHOOK_SECRET</code>) in the server’s .env and restart the API to switch to Stripe.
                    </>
                  )}
                </p>
              </div>
            </div>
          </Card>
        </>
      );
      break;

    case 'refunds':
      body = (
        <>
          <Card>
            <CardHeader title="Refund requests" />
            <div className="border-b border-line">
              <ToggleRow label="Accept refund requests" description="Customers can ask for a refund on delivered orders. You review each one." checked={v.refundEnabled} onChange={(x) => set('refundEnabled', x)} />
            </div>
            <div className="mt-4 max-w-xs">
              <Field label="Refund window" error={errors.refundDays} hint="Days after delivery">
                <NumberInput integer value={v.refundDays} onChange={(x) => set('refundDays', x)} invalid={!!errors.refundDays} suffix="days" />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Refund reasons" subtitle="Customers choose one of these when they ask for a refund." />
            <ListEditor value={v.refundReasons} onChange={(x) => set('refundReasons', x)} error={errors.refundReasons} />
          </Card>
        </>
      );
      break;

    case 'cancellation':
      body = (
        <>
          <Card>
            <CardHeader title="Customer cancellation reasons" subtitle="Shown when a customer cancels an order." />
            <ListEditor value={v.cancellationReasons} onChange={(x) => set('cancellationReasons', x)} error={errors.cancellationReasons} />
          </Card>
          <Card>
            <CardHeader title="Store cancellation reasons" subtitle="Shown when a store rejects or cancels an order." />
            <ListEditor value={v.storeCancellationReasons} onChange={(x) => set('storeCancellationReasons', x)} error={errors.storeCancellationReasons} />
          </Card>
        </>
      );
      break;

    case 'pages': {
      const pages: Array<{ key: 'pageAbout' | 'pageTerms' | 'pagePrivacy' | 'pageRefund'; label: string }> = [
        { key: 'pageAbout', label: 'About us' },
        { key: 'pageTerms', label: 'Terms & conditions' },
        { key: 'pagePrivacy', label: 'Privacy policy' },
        { key: 'pageRefund', label: 'Refund policy' },
      ];
      body = (
        <Card>
          <CardHeader title="Pages" subtitle="Shown on the storefront. Leave a blank line between paragraphs; start a line with ## for a heading, - for a bullet or 1. for a numbered step." />
          <div className="space-y-5">
            {pages.map((p) => (
              <Field key={p.key} label={p.label} hint={`${v[p.key].length.toLocaleString()} characters`}>
                <Textarea rows={6} value={v[p.key]} onChange={(e) => set(p.key, e.target.value)} />
              </Field>
            ))}
          </div>
        </Card>
      );
      break;
    }

    case 'faqs':
      body = (
        <Card>
          <CardHeader title="FAQs" subtitle="Answers to common questions, shown in the help centre." />
          <FaqEditor value={v.faqs} onChange={(x) => set('faqs', x)} />
        </Card>
      );
      break;

    case 'apps':
      body = (
        <>
          <Card>
            <CardHeader title="App download links" subtitle="Shown in the storefront footer. Use # to hide a link." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="App Store (iPhone)" error={errors.appStoreUrl}>
                <Input icon={<Smartphone />} value={v.appStoreUrl} invalid={!!errors.appStoreUrl} onChange={(e) => set('appStoreUrl', e.target.value)} placeholder="https://apps.apple.com/…" />
              </Field>
              <Field label="Google Play (Android)" error={errors.playStoreUrl}>
                <Input icon={<Smartphone />} value={v.playStoreUrl} invalid={!!errors.playStoreUrl} onChange={(e) => set('playStoreUrl', e.target.value)} placeholder="https://play.google.com/…" />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Social media" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Facebook" error={errors.socialFacebook}>
                <Input icon={<Globe />} value={v.socialFacebook} invalid={!!errors.socialFacebook} onChange={(e) => set('socialFacebook', e.target.value)} placeholder="https://facebook.com/…" />
              </Field>
              <Field label="Instagram" error={errors.socialInstagram}>
                <Input icon={<AtSign />} value={v.socialInstagram} invalid={!!errors.socialInstagram} onChange={(e) => set('socialInstagram', e.target.value)} placeholder="https://instagram.com/…" />
              </Field>
              <Field label="X" error={errors.socialX}>
                <Input icon={<AtSign />} value={v.socialX} invalid={!!errors.socialX} onChange={(e) => set('socialX', e.target.value)} placeholder="https://x.com/…" />
              </Field>
            </div>
          </Card>
        </>
      );
      break;

    case 'maintenance':
      body = (
        <Card>
          <CardHeader title="Maintenance mode" subtitle="Use it while you make big changes to the platform." />
          <div className={cn('rounded-2xl border px-4', v.maintenanceMode ? 'border-amber-300 bg-amber-50' : 'border-line')}>
            <ToggleRow
              label={v.maintenanceMode ? 'Maintenance mode is on' : 'Turn on maintenance mode'}
              description="Customers see a maintenance notice and cannot place new orders. Orders already placed, and the seller, rider and admin panels, keep working."
              checked={v.maintenanceMode}
              onChange={(x) => set('maintenanceMode', x)}
            />
          </div>
        </Card>
      );
      break;
  }

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="hidden lg:block" aria-label="Settings sections">
          <div className="sticky top-24 space-y-0.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = t.value === tab.value;
              const tabDirty = s.dirtyKeys([...t.keys] as SettingKey[]).length > 0;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => goTab(t.value)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition',
                    active ? 'bg-white text-brand-800 shadow-soft ring-1 ring-line' : 'text-slate-600 hover:bg-white/70 hover:text-ink',
                  )}
                >
                  <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-brand-600' : 'text-slate-400')} />
                  <span className="flex-1 truncate">{t.label}</span>
                  {tabDirty && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-label="Unsaved changes" />}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="min-w-0">
          <Tabs
            className="mb-5 lg:hidden"
            value={tab.value}
            onChange={goTab}
            items={TABS.map((t) => ({
              value: t.value,
              label: s.dirtyKeys([...t.keys] as SettingKey[]).length ? (
                <span className="inline-flex items-center gap-1.5">
                  {t.label}
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                </span>
              ) : (
                t.label
              ),
            }))}
          />
          <div className="space-y-6">{body}</div>
          <SaveBar
            dirty={dirty}
            saving={s.saving}
            onSave={save}
            onDiscard={() => s.reset(keys)}
            blocked={errorCount ? `Fix ${errorCount} ${errorCount === 1 ? 'field' : 'fields'} to save` : undefined}
            unsavedElsewhere={TABS.some((t) => t.value !== tab.value && s.dirtyKeys([...t.keys] as SettingKey[]).length > 0)}
          />
        </div>
      </div>
    </>
  );
}
