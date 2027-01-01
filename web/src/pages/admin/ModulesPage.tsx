import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { num } from '@/lib/format';
import { Button, Card, confirm, EmptyState, ErrorState, Field, ImageUpload, Img, Input, Modal, PageHeader } from '@/components/ui';
import { adminKeys, MODULE_TYPE_LABEL, refreshConfig, toNum, useAdminModules } from './catalog/hooks';
import type { AdminModule } from './catalog/types';
import { AsyncSwitch, GridSkeleton, NumberInput, TextareaField } from './catalog/ui';

const HEX = /^#[0-9a-fA-F]{6}$/;

export default function ModulesPage() {
  const q = useAdminModules();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<AdminModule | null>(null);

  const toggle = async (m: AdminModule, status: boolean) => {
    if (
      !status &&
      !(await confirm({
        title: `Turn off ${m.name}?`,
        message: 'Customers will no longer see this module, its stores or its items. Nothing is deleted — you can turn it back on any time.',
        confirmText: 'Turn off',
        tone: 'danger',
      }))
    )
      return;
    await api.put(`/admin/modules/${m.id}`, { status });
    await Promise.all([qc.invalidateQueries({ queryKey: adminKeys.modules }), refreshConfig(qc)]);
    toast.success(status ? `${m.name} is live again` : `${m.name} is hidden from customers`);
  };

  return (
    <>
      <PageHeader title="Business modules" subtitle="The verticals customers can shop in. Turn a module off to hide it everywhere." />

      {q.isLoading ? (
        <GridSkeleton count={5} itemClassName="h-72" />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !q.data?.length ? (
        <Card>
          <EmptyState icon={<LayoutGrid />} title="No modules yet" description="Modules are created by the database seed. Run the seed to add grocery, food, pharmacy, shop and parcel." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((m) => (
            <Card key={m.id} padded={false} className={`overflow-hidden transition ${m.status ? '' : 'opacity-75'}`}>
              <div className="relative h-28 overflow-hidden" style={{ background: `linear-gradient(135deg, ${m.color}1f, ${m.color}52)` }}>
                <span className="absolute left-5 top-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/90 text-2xl shadow-soft">{m.icon || '•'}</span>
                <Img src={m.thumbnail} alt="" className="absolute -bottom-4 right-4 h-28 w-28 rounded-3xl" />
                {!m.status && <span className="absolute bottom-3 left-5 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-bold text-white">Hidden</span>}
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold text-ink">{m.name}</h3>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                      {MODULE_TYPE_LABEL[m.type] || m.type} · /{m.slug}
                    </p>
                  </div>
                  <AsyncSwitch checked={m.status} onChange={(v) => toggle(m, v)} />
                </div>
                <p className="mt-3 line-clamp-2 min-h-10 text-sm text-muted">{m.description || 'No description yet.'}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <Link to={`/admin/stores?moduleId=${m.id}`} className="rounded-2xl bg-slate-50 px-2 py-2.5 transition hover:bg-slate-100">
                    <p className="text-base font-bold text-ink">{num(m.counts.stores)}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Stores</p>
                  </Link>
                  <Link to={`/admin/items?moduleId=${m.id}`} className="rounded-2xl bg-slate-50 px-2 py-2.5 transition hover:bg-slate-100">
                    <p className="text-base font-bold text-ink">{num(m.counts.items)}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Items</p>
                  </Link>
                  <div className="rounded-2xl bg-slate-50 px-2 py-2.5">
                    <p className="text-base font-bold text-ink">{num(m.counts.orders)}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Orders</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-muted">Position {m.sortOrder + 1}</span>
                  <Button variant="outline" size="sm" leftIcon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(m)}>
                    Edit
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ModuleModal module={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function ModuleModal({ module, onClose }: { module: AdminModule | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', description: '', icon: '', color: '#059669', thumbnail: null as string | null, sortOrder: '0' });
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (module) {
      setForm({
        name: module.name,
        description: module.description || '',
        icon: module.icon || '',
        color: module.color,
        thumbnail: module.thumbnail,
        sortOrder: String(module.sortOrder),
      });
      setTouched(false);
    }
  }, [module]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const errors = {
    name: form.name.trim().length < 2 ? 'Use at least 2 characters' : undefined,
    color: !HEX.test(form.color) ? 'Use a hex color like #16A34A' : undefined,
  };
  const valid = !errors.name && !errors.color;

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    setTouched(true);
    if (!module || !valid) return;
    setBusy(true);
    try {
      await api.put(`/admin/modules/${module.id}`, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        icon: form.icon.trim() || null,
        color: form.color,
        thumbnail: form.thumbnail,
        sortOrder: Math.round(toNum(form.sortOrder)),
      });
      await Promise.all([qc.invalidateQueries({ queryKey: adminKeys.modules }), refreshConfig(qc)]);
      toast.success('Module updated');
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!module}
      onClose={onClose}
      size="lg"
      title={`Edit ${module?.name || 'module'}`}
      description="Name, look and position of this module in the app."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="module-form" loading={busy}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="module-form" onSubmit={save} className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-[160px_1fr]">
        <div className="space-y-2">
          <ImageUpload value={form.thumbnail} onChange={(v) => set('thumbnail', v)} label="Thumbnail" />
          <p className="text-center text-xs text-muted">Square image, shown on the home screen.</p>
        </div>
        <div className="space-y-4">
          <Field label="Name" required error={touched ? errors.name : undefined}>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={40} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Icon" hint="An emoji, e.g. 🛒">
              <Input value={form.icon} onChange={(e) => set('icon', e.target.value)} maxLength={8} className="text-lg" />
            </Field>
            <Field label="Position" hint="Lower numbers show first">
              <NumberInput value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} step={1} />
            </Field>
          </div>
          <Field label="Brand color" error={touched ? errors.color : undefined}>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={HEX.test(form.color) ? form.color : '#059669'}
                onChange={(e) => set('color', e.target.value)}
                className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-line bg-white p-1"
                aria-label="Pick color"
              />
              <Input value={form.color} onChange={(e) => set('color', e.target.value.trim())} maxLength={7} className="font-mono uppercase" />
            </div>
          </Field>
          <TextareaField label="Description" value={form.description} onChange={(v) => set('description', v)} max={300} placeholder="What customers can find here" />
        </div>
      </form>
    </Modal>
  );
}
