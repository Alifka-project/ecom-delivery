import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent, CalendarRange, Copy, Pencil, Plus, Shuffle, Trash2, Truck, Users } from 'lucide-react';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import {
  Badge, Button, Card, Checkbox, confirm, EmptyState, ErrorState, Field, Input, Modal, PageHeader, SegmentedControl, Skeleton, Switch, Textarea,
} from '@/components/ui';
import { copyText } from '@/hooks/useUtils';
import { api, ApiError, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currencySymbol, dateOnly, money, num, plural } from '@/lib/format';
import { COUPON_STATE, couponState, couponSummary } from './helpers';
import type { VendorCoupon } from './types';

type CouponType = VendorCoupon['type'];

interface CouponDraft {
  code: string;
  title: string;
  description: string;
  type: CouponType;
  discount: string;
  maxDiscount: string;
  minPurchase: string;
  limitPerUser: string;
  totalLimit: string;
  firstOrderOnly: boolean;
  startDate: string;
  expireDate: string;
  status: boolean;
}

const fromCoupon = (c?: VendorCoupon | null): CouponDraft =>
  c
    ? {
        code: c.code,
        title: c.title,
        description: c.description || '',
        type: c.type,
        discount: c.type === 'free_delivery' ? '' : String(c.discount),
        maxDiscount: c.maxDiscount ? String(c.maxDiscount) : '',
        minPurchase: c.minPurchase ? String(c.minPurchase) : '',
        limitPerUser: String(c.limitPerUser ?? 1),
        totalLimit: c.totalLimit ? String(c.totalLimit) : '',
        firstOrderOnly: c.firstOrderOnly,
        startDate: dayjs(c.startAt).format('YYYY-MM-DD'),
        expireDate: dayjs(c.expireAt).format('YYYY-MM-DD'),
        status: c.status,
      }
    : {
        code: '',
        title: '',
        description: '',
        type: 'percent',
        discount: '',
        maxDiscount: '',
        minPurchase: '',
        limitPerUser: '1',
        totalLimit: '',
        firstOrderOnly: false,
        startDate: dayjs().format('YYYY-MM-DD'),
        expireDate: dayjs().add(30, 'day').format('YYYY-MM-DD'),
        status: true,
      };

const isNum = (s: string) => s.trim() !== '' && Number.isFinite(Number(s));
const isInt = (s: string, min: number) => isNum(s) && Number.isInteger(Number(s)) && Number(s) >= min;

function validate(d: CouponDraft) {
  const e: Record<string, string> = {};
  const code = d.code.trim();
  if (code.length < 3) e.code = 'Use 3–20 characters';
  else if (code.length > 20) e.code = 'Use 3–20 characters';
  if (d.title.trim().length < 2) e.title = 'Give it a short title';
  else if (d.title.trim().length > 80) e.title = 'Keep it under 80 characters';
  if (d.description.trim().length > 300) e.description = 'Keep it under 300 characters';
  if (d.type !== 'free_delivery') {
    if (!isNum(d.discount) || Number(d.discount) <= 0) e.discount = 'Enter a discount';
    else if (d.type === 'percent' && Number(d.discount) > 100) e.discount = 'Up to 100%';
  }
  if (d.type === 'percent' && d.maxDiscount.trim() && !(isNum(d.maxDiscount) && Number(d.maxDiscount) >= 0)) e.maxDiscount = 'Enter a valid amount';
  if (d.minPurchase.trim() && !(isNum(d.minPurchase) && Number(d.minPurchase) >= 0)) e.minPurchase = 'Enter a valid amount';
  if (!isInt(d.limitPerUser, 1)) e.limitPerUser = 'At least 1';
  if (d.totalLimit.trim() && !isInt(d.totalLimit, 1)) e.totalLimit = 'Whole number, at least 1';
  if (!d.startDate) e.startDate = 'Pick a start date';
  if (!d.expireDate) e.expireDate = 'Pick an expiry date';
  if (d.startDate && d.expireDate && dayjs(d.expireDate).isBefore(dayjs(d.startDate), 'day')) e.expireDate = 'Must be on or after the start date';
  return e;
}

/** Body for POST/PUT /vendor/coupons (couponSchema). */
function toPayload(d: CouponDraft) {
  return {
    code: d.code.trim().toUpperCase(),
    title: d.title.trim(),
    description: d.description.trim() || null,
    type: d.type,
    discount: d.type === 'free_delivery' ? 0 : Number(d.discount),
    maxDiscount: d.type === 'percent' && d.maxDiscount.trim() ? Number(d.maxDiscount) : null,
    minPurchase: d.minPurchase.trim() ? Number(d.minPurchase) : 0,
    limitPerUser: Number(d.limitPerUser),
    totalLimit: d.totalLimit.trim() ? Number(d.totalLimit) : null,
    firstOrderOnly: d.firstOrderOnly,
    startAt: dayjs(d.startDate).startOf('day').toISOString(),
    expireAt: dayjs(d.expireDate).endOf('day').toISOString(),
    status: d.status,
  };
}

const randomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

export default function CouponsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<VendorCoupon | 'new' | null>(null);
  const q = useQuery({ queryKey: ['vendor', 'coupons'], queryFn: () => api.get<VendorCoupon[]>('/vendor/coupons') });

  const toggle = useMutation({
    mutationFn: (c: VendorCoupon) => api.put<VendorCoupon>(`/vendor/coupons/${c.id}`, { status: !c.status }),
    onMutate: async (c) => {
      await qc.cancelQueries({ queryKey: ['vendor', 'coupons'] });
      const prev = qc.getQueryData<VendorCoupon[]>(['vendor', 'coupons']);
      qc.setQueryData<VendorCoupon[]>(['vendor', 'coupons'], (old) => old?.map((x) => (x.id === c.id ? { ...x, status: !c.status } : x)));
      return { prev };
    },
    onError: (e, _c, ctx) => {
      if (ctx?.prev) qc.setQueryData(['vendor', 'coupons'], ctx.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: (c) => toast.success(c.status ? `${c.code} is active` : `${c.code} is paused`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['vendor', 'coupons'] }),
  });

  const remove = async (c: VendorCoupon) => {
    const ok = await confirm({
      title: `Delete coupon ${c.code}?`,
      message: 'Customers won’t be able to use this code anymore. This can’t be undone.',
      confirmText: 'Delete coupon',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await api.del(`/vendor/coupons/${c.id}`);
      qc.setQueryData<VendorCoupon[]>(['vendor', 'coupons'], (old) => old?.filter((x) => x.id !== c.id));
      toast.success(`Coupon ${c.code} deleted`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      qc.invalidateQueries({ queryKey: ['vendor', 'coupons'] });
    }
  };

  const list = q.data || [];
  const activeCount = list.filter((c) => couponState(c) === 'active').length;

  return (
    <div>
      <PageHeader
        title="Coupons"
        subtitle={q.data ? `${plural(list.length, 'coupon')} · ${num(activeCount)} active right now` : 'Discount codes funded by your store'}
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
            New coupon
          </Button>
        }
      />

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-60 rounded-2xl" />
          ))}
        </div>
      ) : q.isError && !q.data ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BadgePercent />}
            title="No coupons yet"
            description="Create a code like PIZZA15 to reward loyal customers or win new ones. The discount is funded by your store."
            action={
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                Create your first coupon
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <CouponCard key={c.id} coupon={c} onEdit={() => setEditing(c)} onDelete={() => remove(c)} onToggle={() => toggle.mutate(c)} />
          ))}
        </div>
      )}

      <CouponModal coupon={editing === 'new' ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
    </div>
  );
}

function CouponCard({ coupon: c, onEdit, onDelete, onToggle }: { coupon: VendorCoupon; onEdit: () => void; onDelete: () => void; onToggle: () => void }) {
  const state = couponState(c);
  const st = COUPON_STATE[state];
  const usedPct = c.totalLimit ? Math.min(100, (c.usedCount / c.totalLimit) * 100) : 0;
  return (
    <Card padded={false} className={cn('flex flex-col overflow-hidden', (state === 'expired' || state === 'used_up') && 'opacity-80')}>
      <div className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={async () => (await copyText(c.code)) && toast.success(`Copied ${c.code}`)}
            className="group inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-brand-300 bg-brand-50 px-3 py-1.5 font-mono text-sm font-bold tracking-wider text-brand-800 transition hover:bg-brand-100"
            title="Copy code"
          >
            {c.code}
            <Copy className="h-3.5 w-3.5 text-brand-600 opacity-60 group-hover:opacity-100" />
          </button>
          <Badge tone={st.tone} dot>
            {st.label}
          </Badge>
        </div>
        <p className="mt-3 text-base font-bold text-ink">{c.title}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-brand-700">
          {c.type === 'free_delivery' ? <Truck className="h-4 w-4" /> : <BadgePercent className="h-4 w-4" />}
          {couponSummary(c)}
        </p>
        {c.description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{c.description}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.minPurchase > 0 && <Badge tone="gray">Min. order {money(c.minPurchase)}</Badge>}
          <Badge tone="gray">{c.limitPerUser === 1 ? 'Once per customer' : `${c.limitPerUser}× per customer`}</Badge>
          {c.firstOrderOnly && <Badge tone="violet">First order only</Badge>}
        </div>
      </div>
      <div className="border-t border-dashed border-line bg-slate-50/60 px-5 py-3.5">
        <div className="flex items-center justify-between gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarRange className="h-3.5 w-3.5" />
            {dateOnly(c.startAt)} – {dateOnly(c.expireAt)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {num(c.usedCount)}
            {c.totalLimit ? ` / ${num(c.totalLimit)}` : ''} used
          </span>
        </div>
        {!!c.totalLimit && (
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${usedPct}%` }} />
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <Switch size="sm" checked={c.status} onChange={onToggle} label={<span className="text-xs">{c.status ? 'Active' : 'Paused'}</span>} />
          <div className="flex gap-1">
            <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Edit ${c.code}`}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Delete ${c.code}`} className="hover:bg-rose-50 hover:text-rose-600">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function CouponModal({ coupon, open, onClose }: { coupon: VendorCoupon | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [d, setD] = useState<CouponDraft>(() => fromCoupon(coupon));
  const [touched, setTouched] = useState(false);
  const [codeTaken, setCodeTaken] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setD(fromCoupon(coupon));
    setTouched(false);
    setCodeTaken(null);
  }, [open, coupon]);
  const errors = validate(d);
  if (codeTaken && codeTaken === d.code.trim().toUpperCase()) errors.code = 'This code is already taken — try another';
  const err = (k: string) => (touched ? errors[k] : undefined);
  const set = <K extends keyof CouponDraft>(k: K, v: CouponDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      const body = toPayload(d);
      const saved = coupon ? await api.put<VendorCoupon>(`/vendor/coupons/${coupon.id}`, body) : await api.post<VendorCoupon>('/vendor/coupons', body);
      qc.setQueryData<VendorCoupon[]>(['vendor', 'coupons'], (old) =>
        old ? (coupon ? old.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...old]) : old,
      );
      qc.invalidateQueries({ queryKey: ['vendor', 'coupons'] });
      toast.success(coupon ? `Coupon ${saved.code} updated` : `Coupon ${saved.code} created`);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setCodeTaken(d.code.trim().toUpperCase());
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={coupon ? `Edit ${coupon.code}` : 'New coupon'}
      description="Store coupons are funded by you and only work for orders from your store."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            {coupon ? 'Save changes' : 'Create coupon'}
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        noValidate
      >
        <Field label="Coupon code" required error={err('code')} hint="Letters and numbers, 3–20 characters">
          <div className="flex gap-2">
            <Input
              value={d.code}
              onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20))}
              placeholder="e.g. PIZZA15"
              className="font-mono font-semibold tracking-wider"
              invalid={!!err('code')}
            />
            <Button variant="outline" size="icon" onClick={() => set('code', randomCode())} aria-label="Generate a code" title="Generate a code">
              <Shuffle className="h-4 w-4" />
            </Button>
          </div>
        </Field>
        <Field label="Title" required error={err('title')}>
          <Input value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. 15% off your pizza" maxLength={80} invalid={!!err('title')} />
        </Field>
        <Field label="Description" error={err('description')} className="sm:col-span-2">
          <Textarea value={d.description} onChange={(e) => set('description', e.target.value)} rows={2} maxLength={300} placeholder="Optional — shown to customers" />
        </Field>

        <Field label="Discount type" className="sm:col-span-2">
          <SegmentedControl
            className="w-full"
            value={d.type}
            onChange={(v) => set('type', v)}
            options={[
              { value: 'percent', label: 'Percent' },
              { value: 'amount', label: 'Fixed amount' },
              { value: 'free_delivery', label: 'Free delivery' },
            ]}
          />
        </Field>
        {d.type !== 'free_delivery' ? (
          <>
            <Field label={d.type === 'percent' ? 'Discount (%)' : 'Discount amount'} required error={err('discount')}>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={d.discount}
                onChange={(e) => set('discount', e.target.value)}
                suffix={d.type === 'percent' ? '%' : currencySymbol()}
                placeholder={d.type === 'percent' ? 'e.g. 15' : 'e.g. 5'}
                invalid={!!err('discount')}
              />
            </Field>
            {d.type === 'percent' ? (
              <Field label="Maximum discount" error={err('maxDiscount')} hint="Optional cap per order">
                <Input type="number" inputMode="decimal" min={0} step="0.01" value={d.maxDiscount} onChange={(e) => set('maxDiscount', e.target.value)} suffix={currencySymbol()} placeholder="No cap" invalid={!!err('maxDiscount')} />
              </Field>
            ) : (
              <div className="hidden sm:block" />
            )}
          </>
        ) : (
          <p className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-800 sm:col-span-2">
            <Truck className="mr-1.5 inline h-4 w-4" />
            The delivery fee is waived for delivery orders that use this code.
          </p>
        )}
        <Field label="Minimum order" error={err('minPurchase')} hint="Order subtotal needed to use the code">
          <Input type="number" inputMode="decimal" min={0} step="0.01" value={d.minPurchase} onChange={(e) => set('minPurchase', e.target.value)} suffix={currencySymbol()} placeholder="0" invalid={!!err('minPurchase')} />
        </Field>
        <Field label="Uses per customer" required error={err('limitPerUser')}>
          <Input type="number" inputMode="numeric" min={1} value={d.limitPerUser} onChange={(e) => set('limitPerUser', e.target.value)} invalid={!!err('limitPerUser')} />
        </Field>
        <Field label="Total uses" error={err('totalLimit')} hint="Leave empty for unlimited">
          <Input type="number" inputMode="numeric" min={1} value={d.totalLimit} onChange={(e) => set('totalLimit', e.target.value)} placeholder="Unlimited" invalid={!!err('totalLimit')} />
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox checked={d.firstOrderOnly} onChange={(v) => set('firstOrderOnly', v)} label="First order only" description="Only for customers ordering for the first time" />
        </div>
        <Field label="Starts on" required error={err('startDate')}>
          <Input type="date" value={d.startDate} onChange={(e) => set('startDate', e.target.value)} invalid={!!err('startDate')} />
        </Field>
        <Field label="Expires on" required error={err('expireDate')} hint="Valid until the end of this day">
          <Input type="date" value={d.expireDate} min={d.startDate || undefined} onChange={(e) => set('expireDate', e.target.value)} invalid={!!err('expireDate')} />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-line p-3.5 sm:col-span-2">
          <div>
            <p className="text-sm font-semibold text-ink">Active</p>
            <p className="text-xs text-muted">Paused coupons can’t be used until you turn them back on.</p>
          </div>
          <Switch checked={d.status} onChange={(v) => set('status', v)} />
        </div>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
