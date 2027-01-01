import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { CalendarClock, Flag, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { dateTime, num, plural, timeAgo, type Tone } from '@/lib/format';
import { Badge, Button, Card, confirm, EmptyState, ErrorState, Field, ImageUpload, Img, Input, Modal, PageHeader, Select, Tabs } from '@/components/ui';
import { fromDateTimeInput, numOrNull, str, timing, toDateTimeInput, useAdminModules, useUrlState, type Timing } from './catalog/hooks';
import { ItemMultiPicker, type PickedItem } from './catalog/pickers';
import type { AdminCampaign } from './catalog/types';
import { AsyncSwitch, FormSection, GridSkeleton, NumberInput, RowActions, SwitchRow, TextareaField, Toolbar } from './catalog/ui';

const TIMING: Record<Timing, { label: string; tone: Tone }> = {
  running: { label: 'Running', tone: 'green' },
  upcoming: { label: 'Upcoming', tone: 'blue' },
  ended: { label: 'Ended', tone: 'gray' },
};

export default function CampaignsPage() {
  const qc = useQueryClient();
  const [{ tab, moduleId }, setUrl] = useUrlState({ tab: 'all', moduleId: '' });
  const [editing, setEditing] = useState<AdminCampaign | 'new' | null>(null);
  const modulesQ = useAdminModules();
  const q = useQuery({ queryKey: ['admin', 'campaigns'], queryFn: () => api.get<AdminCampaign[]>('/admin/campaigns') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'campaigns'] });
  const now = Date.now();
  const all = (q.data || []).filter((c) => !moduleId || String(c.moduleId) === moduleId);
  const rows = all.filter((c) => tab === 'all' || timing(c.startAt, c.endAt, now) === tab);
  const count = (t: Timing) => all.filter((c) => timing(c.startAt, c.endAt, now) === t).length;

  const toggle = async (c: AdminCampaign, status: boolean) => {
    await api.put(`/admin/campaigns/${c.id}`, { status });
    await refresh();
    toast.success(status ? `${c.title} is on` : `${c.title} is paused`);
  };
  const remove = async (c: AdminCampaign) => {
    if (!(await confirm({ title: `Delete ${c.title}?`, message: 'Items go back to their normal prices immediately. This cannot be undone.', confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/campaigns/${c.id}`);
      await refresh();
      toast.success('Campaign deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle="Time-boxed flash sales: every item in a campaign gets the same percentage off."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setEditing('new')}>
            New campaign
          </Button>
        }
      />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        items={[
          { value: 'all', label: 'All', count: all.length },
          { value: 'running', label: 'Running', count: count('running') },
          { value: 'upcoming', label: 'Upcoming', count: count('upcoming') },
          { value: 'ended', label: 'Ended', count: count('ended') },
        ]}
      />
      <Toolbar>
        <div className="w-full sm:w-52">
          <Select
            value={moduleId}
            onChange={(e) => setUrl({ moduleId: e.target.value })}
            options={(modulesQ.data || []).filter((m) => m.type !== 'parcel').map((m) => ({ value: m.id, label: m.name }))}
            placeholder="All modules"
          />
        </div>
      </Toolbar>

      {q.isLoading ? (
        <GridSkeleton count={6} itemClassName="h-80" />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Flag />}
            title={q.data?.length ? 'No campaigns here' : 'No campaigns yet'}
            description={q.data?.length ? 'Try another tab or module.' : 'Run a flash sale across many stores at once.'}
            action={
              <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                New campaign
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const t = timing(c.startAt, c.endAt, now);
            const sold = c.items.reduce((s, i) => s + i.sold, 0);
            return (
              <Card key={c.id} padded={false} className={`flex flex-col overflow-hidden ${c.status && t !== 'ended' ? '' : 'opacity-80'}`}>
                <button type="button" onClick={() => setEditing(c)} className="relative block aspect-[5/2] w-full overflow-hidden bg-slate-100">
                  <Img src={c.image} alt={c.title} className="h-full w-full" />
                  <span className="absolute right-3 top-3 rounded-xl bg-rose-600 px-2.5 py-1 text-sm font-extrabold text-white shadow-lift">−{num(c.discount)}%</span>
                  <span className="absolute left-3 top-3 flex gap-1.5">
                    <Badge tone={TIMING[t].tone} dot>
                      {TIMING[t].label}
                    </Badge>
                    {!c.status && <Badge tone="gray">Paused</Badge>}
                  </span>
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{c.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{c.module?.name}</p>
                    </div>
                    <AsyncSwitch checked={c.status} onChange={(v) => toggle(c, v)} />
                  </div>
                  {c.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{c.description}</p>}
                  <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-600">
                    <CalendarClock className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {dateTime(c.startAt)} → {dateTime(c.endAt)}
                      <span className="block font-semibold text-slate-700">
                        {t === 'running' ? `Ends ${timeAgo(c.endAt)}` : t === 'upcoming' ? `Starts ${timeAgo(c.startAt)}` : `Ended ${timeAgo(c.endAt)}`}
                      </span>
                    </span>
                  </p>
                  <div className="min-h-3 flex-1" />
                  <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex -space-x-2">
                        {c.items.slice(0, 4).map((i) => (
                          <Img key={i.id} src={i.image} className="h-8 w-8 rounded-full border-2 border-white" />
                        ))}
                      </div>
                      <p className="truncate text-xs font-medium text-slate-600">
                        {plural(c.items.length, 'item')}
                        {sold > 0 && ` · ${num(sold)} sold`}
                      </p>
                    </div>
                    <RowActions onEdit={() => setEditing(c)} onDelete={() => remove(c)} />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <CampaignModal campaign={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </>
  );
}

function CampaignModal({ campaign, onClose, onSaved }: { campaign: AdminCampaign | 'new' | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const modulesQ = useAdminModules();
  const editing = campaign && campaign !== 'new' ? campaign : null;
  const [form, setForm] = useState({
    moduleId: '',
    title: '',
    description: '',
    image: null as string | null,
    discount: '15',
    startAt: '',
    endAt: '',
    status: true,
  });
  const [items, setItems] = useState<PickedItem[]>([]);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!campaign) return;
    const c = campaign === 'new' ? null : campaign;
    setForm({
      moduleId: c ? String(c.moduleId) : '',
      title: c?.title || '',
      description: c?.description || '',
      image: c?.image || null,
      discount: str(c?.discount ?? 15),
      startAt: toDateTimeInput(c?.startAt || dayjs().add(1, 'hour').startOf('hour').toDate()),
      endAt: toDateTimeInput(c?.endAt || dayjs().add(3, 'day').startOf('hour').toDate()),
      status: c?.status ?? true,
    });
    setItems(c ? c.items.map((i) => ({ id: i.id, name: i.name, image: i.image, price: i.price, storeName: i.storeName, sold: i.sold })) : []);
    setTouched(false);
  }, [campaign]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  const changeModule = async (v: string) => {
    if (items.length && v !== form.moduleId) {
      const ok = await confirm({ title: 'Change module?', message: `Items must belong to the campaign's module, so the ${plural(items.length, 'selected item')} will be removed.`, confirmText: 'Change module' });
      if (!ok) return;
      setItems([]);
    }
    set('moduleId', v);
  };

  const discount = numOrNull(form.discount);
  const errors = {
    moduleId: !form.moduleId ? 'Choose a module' : undefined,
    title: form.title.trim().length < 2 ? 'Give the campaign a title' : undefined,
    discount: discount === null || discount < 1 || discount > 90 ? 'Between 1% and 90%' : undefined,
    dates: !form.startAt || !form.endAt ? 'Set the start and end' : new Date(form.endAt) <= new Date(form.startAt) ? 'The end must be after the start' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setBusy(true);
    const body = {
      moduleId: Number(form.moduleId),
      title: form.title.trim(),
      description: form.description.trim() || null,
      image: form.image,
      discount,
      startAt: fromDateTimeInput(form.startAt),
      endAt: fromDateTimeInput(form.endAt),
      status: form.status,
      itemIds: items.map((i) => i.id),
    };
    try {
      if (editing) await api.put(`/admin/campaigns/${editing.id}`, body);
      else await api.post('/admin/campaigns', body);
      await onSaved();
      toast.success(editing ? 'Campaign saved' : `${body.title} created with ${plural(items.length, 'item')}`);
      onClose();
    } catch (err2) {
      toast.error(errorMessage(err2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!campaign}
      onClose={onClose}
      size="xl"
      title={editing ? `Edit ${editing.title}` : 'New campaign'}
      footer={
        <>
          <p className="mr-auto text-xs text-muted">{plural(items.length, 'item')} selected</p>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="campaign-form" loading={busy}>
            {editing ? 'Save campaign' : 'Create campaign'}
          </Button>
        </>
      }
    >
      <form id="campaign-form" onSubmit={submit} className="space-y-6 pt-2">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-2">
            <ImageUpload value={form.image} onChange={(v) => set('image', v)} aspect="banner" label="Campaign banner" />
            <p className="text-xs text-muted">Wide image, about 1200 × 480 px.</p>
          </div>
          <div className="space-y-4">
            <Field label="Title" required error={err('title')}>
              <Input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={100} placeholder="e.g. Weekend Flash Sale" />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Module" required error={err('moduleId')}>
                <Select
                  value={form.moduleId}
                  onChange={(e) => changeModule(e.target.value)}
                  options={(modulesQ.data || []).filter((m) => m.type !== 'parcel').map((m) => ({ value: m.id, label: m.name }))}
                  placeholder="Choose module"
                  invalid={!!err('moduleId')}
                />
              </Field>
              <Field label="Discount" required error={err('discount')}>
                <NumberInput value={form.discount} onChange={(e) => set('discount', e.target.value)} min={1} max={90} step={1} suffix="%" />
              </Field>
            </div>
          </div>
        </div>
        <TextareaField label="Description" value={form.description} onChange={(v) => set('description', v)} max={500} rows={2} placeholder="What's on sale and why" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Starts" required error={err('dates')}>
            <Input type="datetime-local" value={form.startAt} onChange={(e) => set('startAt', e.target.value)} />
          </Field>
          <Field label="Ends" required>
            <Input type="datetime-local" value={form.endAt} min={form.startAt} onChange={(e) => set('endAt', e.target.value)} />
          </Field>
        </div>
        <SwitchRow label="Campaign is on" description="Paused campaigns don't discount anything, even within their dates" checked={form.status} onChange={(v) => set('status', v)} />
        <FormSection title="Items" description="Search the module's active items and tick the ones on sale. Items from any store can join.">
          <ItemMultiPicker moduleId={Number(form.moduleId) || null} value={items} onChange={setItems} />
        </FormSection>
      </form>
    </Modal>
  );
}
