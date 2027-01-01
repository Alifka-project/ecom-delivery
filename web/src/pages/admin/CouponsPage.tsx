import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { BadgePercent, Copy, Percent, Plus, Shuffle, Tag, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, money, num, type Tone } from '@/lib/format';
import { copyText } from '@/hooks/useUtils';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  confirm,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  RadioCards,
  Select,
  Tabs,
  type Column,
} from '@/components/ui';
import { fromDateInput, numOrNull, str, toDateInput, useAdminModules, useUrlState } from './catalog/hooks';
import { StorePicker } from './catalog/pickers';
import type { AdminCoupon } from './catalog/types';
import { AsyncSwitch, FormSection, MoneyInput, NumberInput, RowActions, SwitchRow, TextareaField, Toolbar, UrlSearch } from './catalog/ui';

type CouponState = 'active' | 'scheduled' | 'expired' | 'used_up' | 'disabled';
const STATE: Record<CouponState, { label: string; tone: Tone }> = {
  active: { label: 'Running', tone: 'green' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  expired: { label: 'Expired', tone: 'gray' },
  used_up: { label: 'Used up', tone: 'gray' },
  disabled: { label: 'Off', tone: 'gray' },
};

function couponState(c: AdminCoupon, now = Date.now()): CouponState {
  if (!c.status) return 'disabled';
  if (new Date(c.expireAt).getTime() < now) return 'expired';
  if (c.totalLimit && c.usedCount >= c.totalLimit) return 'used_up';
  if (new Date(c.startAt).getTime() > now) return 'scheduled';
  return 'active';
}

const discountText = (c: Pick<AdminCoupon, 'type' | 'discount' | 'maxDiscount'>) =>
  c.type === 'free_delivery' ? 'Free delivery' : c.type === 'percent' ? `${num(c.discount)}% off${c.maxDiscount ? ` · up to ${money(c.maxDiscount)}` : ''}` : `${money(c.discount)} off`;

const randomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

export default function CouponsPage() {
  const qc = useQueryClient();
  const [{ tab, q }, setUrl] = useUrlState({ tab: 'all', q: '' });
  const [editing, setEditing] = useState<AdminCoupon | 'new' | null>(null);
  const couponsQ = useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => api.get<AdminCoupon[]>('/admin/coupons') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'coupons'] });
  const all = couponsQ.data || [];
  const now = Date.now();
  const byTab = (t: string) =>
    all.filter((c) => {
      const s = couponState(c, now);
      return t === 'all' ? true : t === 'expired' ? s === 'expired' || s === 'used_up' : s === t;
    });
  const term = q.toLowerCase();
  const rows = byTab(tab).filter((c) => !term || c.code.toLowerCase().includes(term) || c.title.toLowerCase().includes(term) || c.store?.name.toLowerCase().includes(term));

  const toggle = async (c: AdminCoupon, status: boolean) => {
    await api.put(`/admin/coupons/${c.id}`, { status });
    await refresh();
    toast.success(status ? `${c.code} is on` : `${c.code} is off`);
  };
  const remove = async (c: AdminCoupon) => {
    if (
      !(await confirm({
        title: `Delete ${c.code}?`,
        message: `${c.usedCount ? `It has been used ${num(c.usedCount)} times. ` : ''}Customers won't be able to apply it any more. This cannot be undone.`,
        confirmText: 'Delete',
        tone: 'danger',
      }))
    )
      return;
    try {
      await api.del(`/admin/coupons/${c.id}`);
      await refresh();
      toast.success('Coupon deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: Column<AdminCoupon>[] = [
    {
      key: 'code',
      header: 'Coupon',
      render: (c) => (
        <div className="min-w-[180px]">
          <button
            type="button"
            onClick={async (e) => {
              e.stopPropagation();
              if (await copyText(c.code)) toast.success(`${c.code} copied`);
            }}
            className="group inline-flex items-center gap-1.5 rounded-lg border border-dashed border-brand-300 bg-brand-50 px-2 py-0.5 font-mono text-[13px] font-bold tracking-wide text-brand-800"
            title="Copy code"
          >
            {c.code}
            <Copy className="h-3 w-3 opacity-50 group-hover:opacity-100" />
          </button>
          <p className="mt-1 max-w-[240px] truncate text-xs text-muted">{c.title}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      render: (c) => (
        <div>
          <p className="font-semibold text-ink">{discountText(c)}</p>
          <p className="text-xs text-muted">{c.minPurchase > 0 ? `Min. order ${money(c.minPurchase)}` : 'No minimum'}</p>
        </div>
      ),
    },
    {
      key: 'scope',
      header: 'Applies to',
      render: (c) => (
        <div className="min-w-0">
          {c.store ? (
            <Link to={`/admin/stores/${c.store.id}`} onClick={(e) => e.stopPropagation()} className="block max-w-[180px] truncate font-medium text-slate-700 hover:text-brand-700 hover:underline">
              {c.store.name}
            </Link>
          ) : (
            <p className="font-medium text-slate-700">{c.module?.name || 'Everything'}</p>
          )}
          {c.firstOrderOnly && <p className="text-xs font-semibold text-violet-700">First order only</p>}
        </div>
      ),
    },
    {
      key: 'validity',
      header: 'Validity',
      render: (c) => {
        const s = STATE[couponState(c, now)];
        return (
          <div>
            <p className="whitespace-nowrap text-sm text-slate-700">
              {dateOnly(c.startAt)} – {dateOnly(c.expireAt)}
            </p>
            <Badge tone={s.tone} dot className="mt-1">
              {s.label}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'usage',
      header: 'Usage',
      render: (c) => (
        <div className="w-32">
          <p className="text-sm font-semibold text-ink">
            {num(c.usedCount)} <span className="font-normal text-muted">/ {c.totalLimit ? num(c.totalLimit) : '∞'}</span>
          </p>
          {c.totalLimit ? <ProgressBar className="mt-1 h-1.5" value={(c.usedCount / c.totalLimit) * 100} tone={c.usedCount >= c.totalLimit ? 'rose' : 'brand'} /> : null}
          <p className="mt-1 text-xs text-muted">{c.limitPerUser ? `${num(c.limitPerUser)}× per customer` : 'No per-customer limit'}</p>
        </div>
      ),
    },
    {
      key: 'by',
      header: 'Funded by',
      render: (c) => <Badge tone={c.createdBy === 'vendor' ? 'sky' : 'violet'}>{c.createdBy === 'vendor' ? 'Store' : 'Platform'}</Badge>,
    },
    { key: 'status', header: 'On', align: 'center', render: (c) => <AsyncSwitch checked={c.status} onChange={(v) => toggle(c, v)} /> },
    { key: 'actions', header: '', align: 'right', render: (c) => <RowActions onEdit={() => setEditing(c)} onDelete={() => remove(c)} /> },
  ];

  const tabs = [
    { value: 'all', label: 'All', count: all.length },
    { value: 'active', label: 'Running', count: byTab('active').length },
    { value: 'scheduled', label: 'Scheduled', count: byTab('scheduled').length },
    { value: 'expired', label: 'Ended', count: byTab('expired').length },
    { value: 'disabled', label: 'Off', count: byTab('disabled').length },
  ];

  return (
    <>
      <PageHeader
        title="Coupons"
        subtitle="Discount codes customers enter at checkout. Platform coupons are funded by you, store coupons by the seller."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setEditing('new')}>
            New coupon
          </Button>
        }
      />
      <Tabs className="mb-4" value={tab} onChange={(v) => setUrl({ tab: v })} items={tabs} />
      <Toolbar>
        <UrlSearch value={q} onChange={(v) => setUrl({ q: v })} placeholder="Search code, title or store" className="w-full sm:w-72" />
      </Toolbar>

      {couponsQ.isError ? (
        <Card>
          <ErrorState error={couponsQ.error} onRetry={() => couponsQ.refetch()} />
        </Card>
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          loading={couponsQ.isLoading}
          rowKey={(c) => c.id}
          onRowClick={(c) => setEditing(c)}
          empty={
            <EmptyState
              icon={<BadgePercent />}
              title={all.length ? 'No coupons here' : 'No coupons yet'}
              description={all.length ? 'Try another tab or search.' : 'Create a code like WELCOME20 to win new customers.'}
              action={
                !all.length && (
                  <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                    New coupon
                  </Button>
                )
              }
              className="py-12"
            />
          }
        />
      )}

      <CouponModal coupon={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </>
  );
}

function CouponModal({ coupon, onClose, onSaved }: { coupon: AdminCoupon | 'new' | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const modulesQ = useAdminModules();
  const editing = coupon && coupon !== 'new' ? coupon : null;
  const blank = {
    code: '',
    title: '',
    description: '',
    type: 'percent' as AdminCoupon['type'],
    discount: '10',
    maxDiscount: '',
    minPurchase: '0',
    limitPerUser: '1',
    totalLimit: '',
    firstOrderOnly: false,
    startAt: toDateInput(new Date()),
    expireAt: toDateInput(dayjs().add(30, 'day').toDate()),
    moduleId: '',
    storeId: null as number | null,
    status: true,
  };
  const [form, setForm] = useState(blank);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!coupon) return;
    const c = coupon === 'new' ? null : coupon;
    setForm(
      c
        ? {
            code: c.code,
            title: c.title,
            description: c.description || '',
            type: c.type,
            discount: str(c.discount),
            maxDiscount: str(c.maxDiscount),
            minPurchase: str(c.minPurchase),
            limitPerUser: str(c.limitPerUser ?? 1),
            totalLimit: str(c.totalLimit),
            firstOrderOnly: c.firstOrderOnly,
            startAt: toDateInput(c.startAt),
            expireAt: toDateInput(c.expireAt),
            moduleId: c.moduleId ? String(c.moduleId) : '',
            storeId: c.storeId,
            status: c.status,
          }
        : { ...blank, code: randomCode() },
    );
    setTouched(false);
  }, [coupon]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  const discount = numOrNull(form.discount);
  const maxDiscount = numOrNull(form.maxDiscount);
  const minPurchase = numOrNull(form.minPurchase) ?? 0;
  const perUser = numOrNull(form.limitPerUser);
  const total = numOrNull(form.totalLimit);
  const errors = {
    code: !/^[A-Za-z0-9_-]{3,20}$/.test(form.code.trim()) ? '3–20 letters or numbers, no spaces' : undefined,
    title: form.title.trim().length < 2 ? 'Give the coupon a short title' : undefined,
    discount:
      form.type === 'free_delivery'
        ? undefined
        : discount === null || discount <= 0
          ? 'Enter a discount above zero'
          : form.type === 'percent' && discount > 100
            ? 'A percentage cannot exceed 100'
            : undefined,
    perUser: perUser === null || perUser < 1 || !Number.isInteger(perUser) ? 'At least 1' : undefined,
    total: total !== null && (total < 1 || !Number.isInteger(total)) ? 'At least 1, or leave empty' : undefined,
    dates: !form.startAt || !form.expireAt ? 'Pick both dates' : form.expireAt < form.startAt ? 'The coupon must end after it starts' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setBusy(true);
    const body = {
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      description: form.description.trim() || null,
      type: form.type,
      discount: form.type === 'free_delivery' ? 0 : discount,
      maxDiscount: form.type === 'percent' && maxDiscount && maxDiscount > 0 ? maxDiscount : null,
      minPurchase,
      limitPerUser: perUser,
      totalLimit: total,
      firstOrderOnly: form.firstOrderOnly,
      startAt: fromDateInput(form.startAt),
      expireAt: fromDateInput(form.expireAt, true),
      moduleId: Number(form.moduleId) || null,
      storeId: form.storeId,
      status: form.status,
    };
    try {
      if (editing) await api.put(`/admin/coupons/${editing.id}`, body);
      else await api.post('/admin/coupons', body);
      await onSaved();
      toast.success(editing ? 'Coupon saved' : `${body.code} created`);
      onClose();
    } catch (err2) {
      toast.error(errorMessage(err2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!coupon}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${editing.code}` : 'New coupon'}
      description={editing && editing.createdBy === 'vendor' ? `Created by ${editing.store?.name || 'a store'} — the store funds this discount.` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="coupon-form" loading={busy}>
            {editing ? 'Save coupon' : 'Create coupon'}
          </Button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={submit} className="space-y-6 pt-2">
        <FormSection title="Basics">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1.4fr]">
            <Field label="Code" required error={err('code')}>
              <Input
                value={form.code}
                onChange={(e) => set('code', e.target.value.toUpperCase().replace(/\s/g, ''))}
                maxLength={20}
                className="font-mono font-bold tracking-wide"
                suffix={
                  <button type="button" onClick={() => set('code', randomCode())} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Generate a code" aria-label="Generate a code">
                    <Shuffle className="h-4 w-4" />
                  </button>
                }
              />
            </Field>
            <Field label="Title" required error={err('title')}>
              <Input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={80} placeholder="e.g. 20% off your first order" />
            </Field>
          </div>
          <TextareaField label="Description" value={form.description} onChange={(v) => set('description', v)} max={300} rows={2} placeholder="Shown to customers under the code" />
        </FormSection>

        <FormSection title="Discount">
          <RadioCards
            columns={3}
            value={form.type}
            onChange={(v) => set('type', v)}
            options={[
              { value: 'percent', label: 'Percentage', description: '% off the items', icon: <Percent className="h-5 w-5" /> },
              { value: 'amount', label: 'Fixed amount', description: 'Flat amount off', icon: <Tag className="h-5 w-5" /> },
              { value: 'free_delivery', label: 'Free delivery', description: 'Waives the fee', icon: <Truck className="h-5 w-5" /> },
            ]}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {form.type !== 'free_delivery' && (
              <Field label={form.type === 'percent' ? 'Percent off' : 'Amount off'} required error={err('discount')}>
                {form.type === 'percent' ? (
                  <NumberInput value={form.discount} onChange={(e) => set('discount', e.target.value)} min={0} max={100} step="0.5" suffix="%" />
                ) : (
                  <MoneyInput value={form.discount} onChange={(e) => set('discount', e.target.value)} />
                )}
              </Field>
            )}
            {form.type === 'percent' && (
              <Field label="Max discount" hint="Optional cap">
                <MoneyInput value={form.maxDiscount} onChange={(e) => set('maxDiscount', e.target.value)} placeholder="No cap" />
              </Field>
            )}
            <Field label="Minimum order">
              <MoneyInput value={form.minPurchase} onChange={(e) => set('minPurchase', e.target.value)} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Limits & schedule">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Uses per customer" required error={err('perUser')}>
              <NumberInput value={form.limitPerUser} onChange={(e) => set('limitPerUser', e.target.value)} min={1} step={1} />
            </Field>
            <Field label="Total uses" hint="Leave empty for unlimited" error={err('total')}>
              <NumberInput value={form.totalLimit} onChange={(e) => set('totalLimit', e.target.value)} min={1} step={1} placeholder="Unlimited" />
            </Field>
            <Field label="Starts" required error={err('dates')}>
              <Input type="date" value={form.startAt} onChange={(e) => set('startAt', e.target.value)} />
            </Field>
            <Field label="Expires" required hint="Valid until the end of this day">
              <Input type="date" value={form.expireAt} min={form.startAt} onChange={(e) => set('expireAt', e.target.value)} />
            </Field>
          </div>
          <Checkbox checked={form.firstOrderOnly} onChange={(v) => set('firstOrderOnly', v)} label="First order only" description="Only for customers who have never placed an order" />
        </FormSection>

        <FormSection title="Where it works" description="Leave both empty to allow the coupon everywhere.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Module">
              <Select
                value={form.moduleId}
                onChange={(e) => setForm((p) => ({ ...p, moduleId: e.target.value, storeId: null }))}
                options={(modulesQ.data || []).filter((m) => m.type !== 'parcel').map((m) => ({ value: m.id, label: m.name }))}
                placeholder="All modules"
              />
            </Field>
            <Field label="Store">
              <StorePicker value={form.storeId} onChange={(id) => set('storeId', id)} moduleId={Number(form.moduleId) || null} placeholder="All stores" />
            </Field>
          </div>
          <SwitchRow
            className={cn(!form.status && 'bg-slate-50')}
            label="Coupon is on"
            description="Customers can apply it while it is within its dates"
            checked={form.status}
            onChange={(v) => set('status', v)}
          />
        </FormSection>
      </form>
    </Modal>
  );
}
