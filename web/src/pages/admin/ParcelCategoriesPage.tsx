import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Package, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { money, plural } from '@/lib/format';
import { useSettings } from '@/hooks/useConfig';
import { Badge, Button, Card, confirm, EmptyState, ErrorState, Field, ImageUpload, Img, Input, Modal, PageHeader } from '@/components/ui';
import { numOrNull, refreshConfig, str } from './catalog/hooks';
import type { AdminParcelCategory } from './catalog/types';
import { AsyncSwitch, GridSkeleton, MiniStat, MoneyInput, RowActions, SwitchRow, TextareaField } from './catalog/ui';

const KEY = ['admin', 'parcel-categories'] as const;

export default function ParcelCategoriesPage() {
  const qc = useQueryClient();
  const s = useSettings();
  const [editing, setEditing] = useState<AdminParcelCategory | 'new' | null>(null);
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<AdminParcelCategory[]>('/admin/parcel-categories') });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: KEY }), refreshConfig(qc)]);

  const toggle = async (p: AdminParcelCategory, status: boolean) => {
    await api.put(`/admin/parcel-categories/${p.id}`, { status });
    await refresh();
    toast.success(status ? `${p.name} is available` : `${p.name} is hidden`);
  };
  const remove = async (p: AdminParcelCategory) => {
    if (p.orderCount > 0) {
      const ok = await confirm({
        title: `${p.name} has orders`,
        message: `It was used for ${plural(p.orderCount, 'parcel')}, so it can't be deleted.${p.status ? ' Hide it instead?' : ''}`,
        confirmText: p.status ? 'Hide it' : 'OK',
      });
      if (ok && p.status) {
        try {
          await toggle(p, false);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      }
      return;
    }
    if (!(await confirm({ title: `Delete ${p.name}?`, message: 'This cannot be undone.', confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/parcel-categories/${p.id}`);
      await refresh();
      toast.success('Parcel type deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Parcel types"
        subtitle="What customers can send with parcel delivery. Each type can override the default pricing."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setEditing('new')}>
            Add parcel type
          </Button>
        }
      />
      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <p>
          Default parcel pricing is <b>{money(s.parcelPerKmCharge)}/km</b> with a <b>{money(s.parcelMinCharge)}</b> minimum. Zone surge pricing applies on top.{' '}
          <Link to="/admin/settings" className="font-semibold underline underline-offset-2">
            Change defaults
          </Link>
        </p>
      </div>

      {q.isLoading ? (
        <GridSkeleton count={6} itemClassName="h-44" />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !q.data?.length ? (
        <Card>
          <EmptyState
            icon={<Package />}
            title="No parcel types yet"
            description="Add types like Documents, Small package or Fragile so customers can describe what they send."
            action={
              <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                Add parcel type
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((p) => (
            <Card key={p.id} className={`flex gap-4 ${p.status ? '' : 'opacity-75'}`}>
              <Img src={p.image} alt={p.name} fit="contain" className="h-16 w-16 shrink-0 rounded-2xl bg-slate-50 p-1" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{p.name}</p>
                    {!p.status && <Badge tone="gray">Hidden</Badge>}
                  </div>
                  <AsyncSwitch checked={p.status} onChange={(v) => toggle(p, v)} />
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description || 'No description'}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <MiniStat label={p.perKmCharge === null ? 'Per km · default' : 'Per km'} value={money(p.perKmCharge ?? s.parcelPerKmCharge)} />
                  <MiniStat label={p.minCharge === null ? 'Minimum · default' : 'Minimum'} value={money(p.minCharge ?? s.parcelMinCharge)} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">{plural(p.orderCount, 'parcel')} sent</span>
                  <RowActions onEdit={() => setEditing(p)} onDelete={() => remove(p)} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ParcelModal category={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </>
  );
}

function ParcelModal({ category, onClose, onSaved }: { category: AdminParcelCategory | 'new' | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const s = useSettings();
  const editing = category && category !== 'new' ? category : null;
  const [form, setForm] = useState({ name: '', description: '', image: null as string | null, perKmCharge: '', minCharge: '', status: true });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!category) return;
    const c = category === 'new' ? null : category;
    setForm({
      name: c?.name || '',
      description: c?.description || '',
      image: c?.image || null,
      perKmCharge: str(c?.perKmCharge),
      minCharge: str(c?.minCharge),
      status: c?.status ?? true,
    });
    setTouched(false);
  }, [category]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  const perKm = numOrNull(form.perKmCharge);
  const min = numOrNull(form.minCharge);
  const errors = {
    name: form.name.trim().length < 2 ? 'Use at least 2 characters' : undefined,
    perKm: perKm !== null && perKm < 0 ? 'Cannot be negative' : undefined,
    min: min !== null && min < 0 ? 'Cannot be negative' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);
  const preview = (km: number) => Math.max(min ?? s.parcelMinCharge, km * (perKm ?? s.parcelPerKmCharge));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setBusy(true);
    const body = { name: form.name.trim(), description: form.description.trim() || null, image: form.image, perKmCharge: perKm, minCharge: min, status: form.status };
    try {
      if (editing) await api.put(`/admin/parcel-categories/${editing.id}`, body);
      else await api.post('/admin/parcel-categories', body);
      await onSaved();
      toast.success(editing ? 'Parcel type saved' : `${body.name} added`);
      onClose();
    } catch (err2) {
      toast.error(errorMessage(err2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!category}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${editing.name}` : 'New parcel type'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="parcel-form" loading={busy}>
            {editing ? 'Save' : 'Create'}
          </Button>
        </>
      }
    >
      <form id="parcel-form" onSubmit={submit} className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-[140px_1fr]">
        <div>
          <ImageUpload value={form.image} onChange={(v) => set('image', v)} label="Icon or image" />
        </div>
        <div className="space-y-4">
          <Field label="Name" required error={err('name')}>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={60} placeholder="e.g. Fragile items" autoFocus />
          </Field>
          <TextareaField label="Description" value={form.description} onChange={(v) => set('description', v)} max={300} rows={2} placeholder="What fits in this type" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Per km charge" hint="Empty = default" error={err('perKm')}>
              <MoneyInput value={form.perKmCharge} onChange={(e) => set('perKmCharge', e.target.value)} placeholder={String(s.parcelPerKmCharge)} />
            </Field>
            <Field label="Minimum charge" hint="Empty = default" error={err('min')}>
              <MoneyInput value={form.minCharge} onChange={(e) => set('minCharge', e.target.value)} placeholder={String(s.parcelMinCharge)} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[2, 5, 10].map((km) => (
              <MiniStat key={km} label={`${km} km`} value={money(preview(km))} />
            ))}
          </div>
          <SwitchRow label="Available" description="Customers can choose this type" checked={form.status} onChange={(v) => set('status', v)} />
        </div>
      </form>
    </Modal>
  );
}
