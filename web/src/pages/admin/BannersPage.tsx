import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Image as ImageIcon, Link2, Package, Plus, Store, Tags } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { Item } from '@/lib/types';
import { Badge, Button, Card, Chip, confirm, EmptyState, ErrorState, Field, ImageUpload, Img, Input, Modal, PageHeader, Select, Tabs } from '@/components/ui';
import { categoryOptions, useAdminCategories, useAdminModules, useAdminZones, useUrlState } from './catalog/hooks';
import { ItemPicker, StorePicker } from './catalog/pickers';
import type { AdminBanner, AdminStoreDetail, BannerAction } from './catalog/types';
import { AsyncSwitch, GridSkeleton, RowActions, SwitchRow } from './catalog/ui';

const ACTIONS: Array<{ value: BannerAction; label: string; icon: ReactNode }> = [
  { value: 'default', label: 'No link', icon: <Ban className="h-4 w-4" /> },
  { value: 'store', label: 'Store', icon: <Store className="h-4 w-4" /> },
  { value: 'item', label: 'Item', icon: <Package className="h-4 w-4" /> },
  { value: 'category', label: 'Category', icon: <Tags className="h-4 w-4" /> },
  { value: 'url', label: 'Link', icon: <Link2 className="h-4 w-4" /> },
];

export default function BannersPage() {
  const qc = useQueryClient();
  const [{ tab }, setUrl] = useUrlState({ tab: 'all' });
  const [editing, setEditing] = useState<AdminBanner | 'new' | null>(null);
  const modulesQ = useAdminModules();
  const bannersQ = useQuery({ queryKey: ['admin', 'banners'], queryFn: () => api.get<AdminBanner[]>('/admin/banners') });
  const banners = bannersQ.data || [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'banners'] });

  const shown = banners.filter((b) => (tab === 'all' ? true : tab === 'landing' ? b.moduleId === null : String(b.moduleId) === tab));
  const tabs = [
    { value: 'all', label: 'All banners', count: banners.length },
    { value: 'landing', label: 'Landing page', count: banners.filter((b) => b.moduleId === null).length },
    ...(modulesQ.data || []).map((m) => ({ value: String(m.id), label: m.name, count: banners.filter((b) => b.moduleId === m.id).length })),
  ];

  const toggle = async (b: AdminBanner, status: boolean) => {
    await api.put(`/admin/banners/${b.id}`, { status });
    await refresh();
    toast.success(status ? 'Banner is live' : 'Banner hidden');
  };
  const remove = async (b: AdminBanner) => {
    if (!(await confirm({ title: `Delete “${b.title}”?`, message: 'The banner will stop showing immediately. This cannot be undone.', confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/banners/${b.id}`);
      await refresh();
      toast.success('Banner deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Banners"
        subtitle="Promotional slides on the landing page and each module's home screen."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setEditing('new')}>
            New banner
          </Button>
        }
      />
      <Tabs className="mb-5" value={tab} onChange={(v) => setUrl({ tab: v })} items={tabs} />

      {bannersQ.isLoading ? (
        <GridSkeleton count={6} itemClassName="h-64" />
      ) : bannersQ.isError ? (
        <Card>
          <ErrorState error={bannersQ.error} onRetry={() => bannersQ.refetch()} />
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ImageIcon />}
            title={banners.length ? 'No banners here' : 'No banners yet'}
            description={banners.length ? 'Nothing is scheduled for this placement.' : 'Create a banner to promote a store, an item, a category or a campaign.'}
            action={
              <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                New banner
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((b) => (
            <Card key={b.id} padded={false} className={`overflow-hidden ${b.status ? '' : 'opacity-70'}`}>
              <button type="button" onClick={() => setEditing(b)} className="relative block aspect-[5/2] w-full overflow-hidden bg-slate-100 text-left">
                <Img src={b.image} alt={b.title} className="h-full w-full transition duration-300 hover:scale-[1.02]" />
                <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  {b.featured && <Badge tone="violet">Featured</Badge>}
                  {!b.status && <Badge tone="gray">Hidden</Badge>}
                </span>
              </button>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{b.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {b.module?.name || 'Landing page'} · {b.zone?.name || 'All zones'}
                    </p>
                  </div>
                  <AsyncSwitch checked={b.status} onChange={(v) => toggle(b, v)} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <BannerTarget banner={b} />
                  <RowActions onEdit={() => setEditing(b)} onDelete={() => remove(b)} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <BannerModal
        banner={editing}
        defaultModuleId={tab !== 'all' && tab !== 'landing' ? Number(tab) : null}
        onClose={() => setEditing(null)}
        onSaved={refresh}
      />
    </>
  );
}

/** "Opens store: Bella Napoli" with the target's name resolved lazily. */
function BannerTarget({ banner }: { banner: AdminBanner }) {
  const { type, targetId } = banner;
  const cats = useAdminCategories(null, type === 'category');
  const name = useQuery({
    queryKey: ['admin', 'label', type, targetId],
    queryFn: async () =>
      type === 'store' ? (await api.get<AdminStoreDetail>(`/admin/stores/${targetId}`)).name : (await api.get<Item>(`/admin/items/${targetId}`)).name,
    enabled: (type === 'store' || type === 'item') && !!targetId,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const action = ACTIONS.find((a) => a.value === type) || ACTIONS[0];
  let text: string;
  if (type === 'url') text = banner.url || 'Link missing';
  else if (type === 'category') text = cats.data?.find((c) => c.id === targetId)?.name || `Category #${targetId}`;
  else if (type === 'store' || type === 'item') text = name.data || (name.isError ? `${action.label} #${targetId} (removed?)` : `${action.label} #${targetId}`);
  else text = 'No link';
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-600">
      <span className="shrink-0 text-slate-400">{action.icon}</span>
      <span className="truncate">{type === 'default' ? text : `${action.label}: ${text}`}</span>
    </span>
  );
}

function BannerModal({
  banner,
  defaultModuleId,
  onClose,
  onSaved,
}: {
  banner: AdminBanner | 'new' | null;
  defaultModuleId: number | null;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const modulesQ = useAdminModules();
  const zonesQ = useAdminZones();
  const editing = banner && banner !== 'new' ? banner : null;
  const [form, setForm] = useState({
    title: '',
    image: null as string | null,
    moduleId: '',
    zoneId: '',
    type: 'default' as BannerAction,
    targetId: null as number | null,
    url: '',
    featured: false,
    status: true,
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!banner) return;
    const b = banner === 'new' ? null : banner;
    setForm({
      title: b?.title || '',
      image: b?.image || null,
      moduleId: b ? (b.moduleId ? String(b.moduleId) : '') : defaultModuleId ? String(defaultModuleId) : '',
      zoneId: b?.zoneId ? String(b.zoneId) : '',
      type: (b?.type as BannerAction) || 'default',
      targetId: b?.targetId ?? null,
      url: b?.url || '',
      featured: b ? b.featured : !defaultModuleId,
      status: b?.status ?? true,
    });
    setTouched(false);
  }, [banner]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));
  const moduleId = Number(form.moduleId) || null;
  const catsQ = useAdminCategories(moduleId, !!banner && form.type === 'category');
  const allCatsQ = useAdminCategories(null, !!banner && form.type === 'category' && !moduleId);

  const catOptions = useMemo(() => {
    if (moduleId) return categoryOptions(catsQ.data);
    return (allCatsQ.data || []).map((c) => ({ value: c.id, label: `${c.module.name} › ${c.parent ? `${c.parent.name} › ` : ''}${c.name}` }));
  }, [moduleId, catsQ.data, allCatsQ.data]);

  const needsTarget = form.type === 'store' || form.type === 'item' || form.type === 'category';
  const errors = {
    title: form.title.trim().length < 2 ? 'Give the banner a title' : undefined,
    image: !form.image ? 'Upload the banner image' : undefined,
    target: needsTarget && !form.targetId ? `Choose the ${form.type} this banner opens` : undefined,
    url: form.type === 'url' && !form.url.trim() ? 'Enter the link to open' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setBusy(true);
    const body = {
      title: form.title.trim(),
      image: form.image,
      moduleId,
      zoneId: Number(form.zoneId) || null,
      type: form.type,
      targetId: needsTarget ? form.targetId : null,
      url: form.type === 'url' ? form.url.trim() : null,
      featured: !moduleId || form.featured,
      status: form.status,
    };
    try {
      if (editing) await api.put(`/admin/banners/${editing.id}`, body);
      else await api.post('/admin/banners', body);
      await onSaved();
      toast.success(editing ? 'Banner saved' : 'Banner created');
      onClose();
    } catch (err2) {
      toast.error(errorMessage(err2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!banner}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit banner' : 'New banner'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="banner-form" loading={busy}>
            {editing ? 'Save banner' : 'Create banner'}
          </Button>
        </>
      }
    >
      <form id="banner-form" onSubmit={submit} className="space-y-5 pt-2">
        <Field error={err('image')} hint="Wide image, about 1200 × 480 px">
          <ImageUpload value={form.image} onChange={(v) => set('image', v)} aspect="banner" label="Upload banner image" />
        </Field>
        <Field label="Title" required error={err('title')}>
          <Input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={100} placeholder="e.g. Weekend flash sale" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Placement" hint="No module = landing page banner">
            <Select
              value={form.moduleId}
              onChange={(e) => setForm((p) => ({ ...p, moduleId: e.target.value, targetId: null }))}
              options={(modulesQ.data || []).map((m) => ({ value: m.id, label: `${m.name} home` }))}
              placeholder="Landing page (no module)"
            />
          </Field>
          <Field label="Zone" hint="Limit to customers in one zone">
            <Select value={form.zoneId} onChange={(e) => set('zoneId', e.target.value)} options={(zonesQ.data || []).map((z) => ({ value: z.id, label: z.name }))} placeholder="All zones" />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-[13px] font-semibold text-slate-700">When tapped, open</p>
          <div className="flex flex-wrap gap-2">
            {ACTIONS.map((a) => (
              <Chip key={a.value} active={form.type === a.value} icon={a.icon} onClick={() => setForm((p) => ({ ...p, type: a.value, targetId: p.type === a.value ? p.targetId : null }))}>
                {a.label}
              </Chip>
            ))}
          </div>
          <div className="mt-3">
            {form.type === 'store' && (
              <Field error={err('target')}>
                <StorePicker value={form.targetId} onChange={(id) => set('targetId', id)} moduleId={moduleId} placeholder="Choose a store" invalid={!!err('target')} />
              </Field>
            )}
            {form.type === 'item' && (
              <Field error={err('target')}>
                <ItemPicker value={form.targetId} onChange={(id) => set('targetId', id)} moduleId={moduleId} placeholder="Choose an item" invalid={!!err('target')} />
              </Field>
            )}
            {form.type === 'category' && (
              <Field error={err('target')}>
                <Select
                  value={form.targetId ? String(form.targetId) : ''}
                  onChange={(e) => set('targetId', Number(e.target.value) || null)}
                  options={catOptions}
                  placeholder={catsQ.isLoading || allCatsQ.isLoading ? 'Loading…' : 'Choose a category'}
                  invalid={!!err('target')}
                />
              </Field>
            )}
            {form.type === 'url' && (
              <Field error={err('url')} hint="An app path like /campaign/1 or a full https:// address">
                <Input value={form.url} onChange={(e) => set('url', e.target.value)} maxLength={300} placeholder="/campaign/1" icon={<Link2 />} />
              </Field>
            )}
            {form.type === 'default' && <p className="text-xs text-muted">The banner is display-only.</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SwitchRow
            label="Featured"
            description={moduleId ? 'Also show on the landing page' : 'Landing page banners are always featured'}
            checked={!moduleId || form.featured}
            disabled={!moduleId}
            onChange={(v) => set('featured', v)}
          />
          <SwitchRow label="Active" description="Visible to customers" checked={form.status} onChange={(v) => set('status', v)} />
        </div>
      </form>
    </Modal>
  );
}
