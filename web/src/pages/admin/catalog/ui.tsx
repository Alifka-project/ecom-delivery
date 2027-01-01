import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currencySymbol, dateTime, money, paymentLabel, PAYMENT_STATUS_TONE, type Tone } from '@/lib/format';
import type { Order } from '@/lib/types';
import { useDebounce } from '@/hooks/useUtils';
import { useSettings } from '@/hooks/useConfig';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  Skeleton,
  StatusBadge,
  Switch,
  Textarea,
  type Column,
  type InputProps,
} from '@/components/ui';

// ---------------------------------------------------------------- status

export const PARTNER_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Pending review', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  suspended: { label: 'Suspended', tone: 'orange' },
  rejected: { label: 'Rejected', tone: 'red' },
  active: { label: 'Active', tone: 'green' },
  blocked: { label: 'Blocked', tone: 'red' },
};

export function PartnerStatusBadge({ status, className }: { status: string; className?: string }) {
  const m = PARTNER_STATUS[status] || { label: status, tone: 'gray' as Tone };
  return (
    <Badge tone={m.tone} dot className={className}>
      {m.label}
    </Badge>
  );
}

export function ModuleBadge({ module, className }: { module?: { name: string; color?: string } | null; className?: string }) {
  if (!module) return <span className="text-muted">—</span>;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700', className)}>
      <span className="h-2 w-2 rounded-full" style={{ background: module.color || '#059669' }} />
      {module.name}
    </span>
  );
}

// ---------------------------------------------------------------- inputs

/** Switch that runs an async action and shows the new state optimistically until it settles. */
export function AsyncSwitch({
  checked,
  onChange,
  disabled,
  size = 'sm',
  label,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => Promise<unknown>;
  disabled?: boolean;
  size?: 'sm' | 'md';
  label?: ReactNode;
  className?: string;
}) {
  const [pending, setPending] = useState<boolean | null>(null);
  return (
    <span className={cn('inline-flex', className)} onClick={(e) => e.stopPropagation()}>
      <Switch
        size={size}
        label={label}
        checked={pending ?? checked}
        disabled={disabled || pending !== null}
        onChange={async (v) => {
          setPending(v);
          try {
            await onChange(v);
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setPending(null);
          }
        }}
      />
    </span>
  );
}

/** Search box bound to a URL param (debounced). */
export function UrlSearch({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const [text, setText] = useState(value);
  const debounced = useDebounce(text, 350);
  useEffect(() => {
    if (debounced.trim() !== value) onChange(debounced.trim());
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (value !== text.trim()) setText(value);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <SearchInput value={text} onChange={setText} onSubmit={(v) => onChange(v.trim())} placeholder={placeholder} className={className} />;
}

export function MoneyInput(props: Omit<InputProps, 'type'>) {
  const s = useSettings();
  const sym = <span className="text-sm font-semibold text-slate-500">{currencySymbol()}</span>;
  return (
    <Input
      type="number"
      inputMode="decimal"
      step="0.01"
      min={0}
      {...(s.currencyPosition === 'right' ? { suffix: sym } : { icon: sym })}
      {...props}
    />
  );
}

export function NumberInput(props: Omit<InputProps, 'type'>) {
  return <Input type="number" inputMode="decimal" {...props} />;
}

/** Bordered row with a label/description and a switch (used in forms). */
export function SwitchRow({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={cn('flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line bg-white px-4 py-3', disabled && 'cursor-not-allowed opacity-60', className)}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} />
    </label>
  );
}

export function FormSection({ title, description, children, className }: { title: ReactNode; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-4', className)}>
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">{title}</h4>
        {description && <p className="mt-1 text-xs text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- layout bits

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mb-4 flex flex-wrap items-center gap-2 [&>*]:min-w-0', className)}>{children}</div>;
}

export function GridSkeleton({ count = 6, className, itemClassName = 'h-56' }: { count?: number; className?: string; itemClassName?: string }) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn('rounded-2xl', itemClassName)} />
      ))}
    </div>
  );
}

/** Edit / delete icon buttons for table rows and cards (clicks don't bubble to the row). */
export function RowActions({ onEdit, onDelete, children, className }: { onEdit?: () => void; onDelete?: () => void; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-end gap-1', className)} onClick={(e) => e.stopPropagation()}>
      {children}
      {onEdit && (
        <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label="Edit" title="Edit">
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {onDelete && (
        <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Delete" title="Delete" className="text-rose-600 hover:bg-rose-50">
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

/** Big image preview (identity documents, banners). */
export function ImagePreview({ src, title, open, onClose }: { src?: string | null; title?: string; open: boolean; onClose: () => void }) {
  const isPdf = src?.toLowerCase().endsWith('.pdf');
  return (
    <Modal
      open={open && !!src}
      onClose={onClose}
      title={title}
      size="xl"
      footer={
        <a href={assetUrl(src)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          Open original <ExternalLink className="h-4 w-4" />
        </a>
      }
    >
      {isPdf ? (
        <iframe src={assetUrl(src)} title={title || 'Document'} className="h-[70vh] w-full rounded-xl border border-line" />
      ) : (
        <img src={assetUrl(src)} alt={title || ''} className="mx-auto max-h-[70vh] w-auto rounded-xl object-contain" />
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- cash collection

export function CollectCashModal({
  open,
  onClose,
  cashInHand,
  name,
  withReference,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  cashInHand: number;
  name: string;
  withReference?: boolean;
  onSubmit: (amount: number, reference?: string) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setAmount(cashInHand > 0 ? String(cashInHand) : '');
      setReference('');
    }
  }, [open, cashInHand]);
  const n = Number(amount);
  const error = !amount ? undefined : !(n > 0) ? 'Enter an amount above zero' : n > cashInHand + 1e-9 ? `Only ${money(cashInHand)} is in hand` : undefined;
  const submit = async () => {
    if (!(n > 0) || error) return;
    setBusy(true);
    try {
      await onSubmit(n, reference.trim() || undefined);
      toast.success(`Collected ${money(n)} from ${name}`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Collect cash"
      description={`Record cash handed over by ${name}. It is deducted from their cash in hand.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!(n > 0) || !!error} leftIcon={<Banknote className="h-4 w-4" />}>
            Collect {n > 0 && !error ? money(n) : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between rounded-2xl bg-amber-50 px-4 py-3 text-sm">
          <span className="font-medium text-amber-800">Cash in hand</span>
          <span className="text-base font-bold text-amber-900">{money(cashInHand)}</span>
        </div>
        <Field label="Amount collected" error={error} required>
          <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} max={cashInHand} autoFocus />
        </Field>
        {withReference && (
          <Field label="Reference" hint="Receipt number or a short note (optional)">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} placeholder="e.g. Receipt #2041" />
          </Field>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- orders table (detail pages)

export function OrdersTable({
  orders,
  show = ['customer', 'store'],
  empty,
  loading,
  className,
}: {
  orders: Order[] | undefined;
  show?: Array<'customer' | 'store' | 'module'>;
  empty?: ReactNode;
  loading?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const columns: Column<Order>[] = [
    {
      key: 'code',
      header: 'Order',
      render: (o) => (
        <div className="min-w-0">
          <p className="font-semibold text-ink">#{o.code}</p>
          <p className="text-xs text-muted">{dateTime(o.createdAt)}</p>
        </div>
      ),
    },
    ...(show.includes('customer')
      ? [
          {
            key: 'customer',
            header: 'Customer',
            render: (o: Order) => (
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{o.customer?.name || '—'}</p>
                {o.customer?.phone && <p className="text-xs text-muted">{o.customer.phone}</p>}
              </div>
            ),
          },
        ]
      : []),
    ...(show.includes('store')
      ? [
          {
            key: 'store',
            header: 'Store',
            render: (o: Order) => <span className="font-medium text-ink">{o.orderType === 'parcel' ? 'Parcel delivery' : o.store?.name || '—'}</span>,
          },
        ]
      : []),
    ...(show.includes('module')
      ? [{ key: 'module', header: 'Module', render: (o: Order) => <span className="text-slate-600">{o.module?.name || '—'}</span> }]
      : []),
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (o) => (
        <div>
          <p className="font-semibold text-ink">{money(o.total)}</p>
          <p className="text-xs text-muted">
            {paymentLabel(o.paymentMethod)} ·{' '}
            <span className={cn(PAYMENT_STATUS_TONE[o.paymentStatus] === 'green' ? 'text-emerald-700' : PAYMENT_STATUS_TONE[o.paymentStatus] === 'amber' ? 'text-amber-700' : '')}>
              {o.paymentStatus}
            </span>
          </p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', align: 'right', render: (o) => <StatusBadge status={o.status} /> },
  ];
  return (
    <DataTable
      className={className}
      columns={columns}
      rows={orders}
      loading={loading}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
      empty={empty || <EmptyState title="No orders yet" description="Orders will show up here as soon as they are placed." className="py-10" />}
    />
  );
}

// ---------------------------------------------------------------- misc

/** Small labelled value used in summary strips. */
export function MiniStat({ label, value, tone, className }: { label: ReactNode; value: ReactNode; tone?: 'amber' | 'green' | 'red'; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-2xl bg-slate-50 px-3.5 py-2.5', className)}>
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={cn('mt-0.5 truncate text-sm font-bold', tone === 'amber' ? 'text-amber-700' : tone === 'green' ? 'text-emerald-700' : tone === 'red' ? 'text-rose-600' : 'text-ink')}>{value}</p>
    </div>
  );
}

/** Plain textarea field with a character counter. */
export function TextareaField({
  label,
  value,
  onChange,
  max,
  rows = 3,
  placeholder,
  hint,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  max: number;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
}) {
  return (
    <Field label={label} hint={hint ?? `${value.length}/${max}`}>
      <Textarea value={value} onChange={(e) => onChange(e.target.value.slice(0, max))} rows={rows} placeholder={placeholder} />
    </Field>
  );
}

export function SectionCard({ title, subtitle, action, children, className, padded = true }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <Card className={className} padded={padded}>
      <div className={cn('mb-4 flex items-start justify-between gap-3', !padded && 'px-5 pt-5')}>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </Card>
  );
}
