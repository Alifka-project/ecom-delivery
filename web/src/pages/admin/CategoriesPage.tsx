import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, CornerDownRight, FolderTree, Plus, Tags } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { num, plural } from '@/lib/format';
import { Badge, Button, Card, confirm, EmptyState, ErrorState, Field, ImageUpload, Img, Input, Modal, PageHeader, Select, Skeleton, Tabs } from '@/components/ui';
import { toNum, useAdminCategories, useAdminModules, useUrlState } from './catalog/hooks';
import type { AdminCategory, AdminModule } from './catalog/types';
import { AsyncSwitch, NumberInput, RowActions, SwitchRow, UrlSearch } from './catalog/ui';

type Editing = { category: AdminCategory | null; parentId: number | null };

export default function CategoriesPage() {
  const qc = useQueryClient();
  const modulesQ = useAdminModules();
  const catsQ = useAdminCategories(null);
  const [{ moduleId, q }, setUrl] = useUrlState({ moduleId: '', q: '' });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const modules = (modulesQ.data || []).filter((m) => m.type !== 'parcel');
  const active = modules.find((m) => String(m.id) === moduleId) || modules[0];
  const all = catsQ.data || [];
  const cats = active ? all.filter((c) => c.moduleId === active.id) : [];

  const tree = useMemo(() => {
    const term = q.trim().toLowerCase();
    const parents = cats.filter((c) => !c.parentId || !cats.some((p) => p.id === c.parentId));
    return parents
      .map((p) => {
        const children = cats.filter((c) => c.parentId === p.id);
        if (!term) return { parent: p, children };
        const selfHit = p.name.toLowerCase().includes(term);
        const kids = selfHit ? children : children.filter((c) => c.name.toLowerCase().includes(term));
        return selfHit || kids.length ? { parent: p, children: kids } : null;
      })
      .filter(Boolean) as Array<{ parent: AdminCategory; children: AdminCategory[] }>;
  }, [cats, q]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'categories'] });

  const toggle = async (c: AdminCategory, status: boolean) => {
    await api.put(`/admin/categories/${c.id}`, { status });
    await refresh();
    toast.success(status ? `${c.name} is visible` : `${c.name} is hidden`);
  };

  const remove = async (c: AdminCategory) => {
    const notes = [
      c.childCount ? `Its ${plural(c.childCount, 'subcategory', 'subcategories')} will be deleted too.` : null,
      c.itemCount ? `${plural(c.itemCount, 'item')} will be left without a category.` : null,
    ].filter(Boolean);
    if (!(await confirm({ title: `Delete ${c.name}?`, message: [...notes, 'This cannot be undone.'].join(' '), confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/categories/${c.id}`);
      await refresh();
      toast.success('Category deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const loading = modulesQ.isLoading || catsQ.isLoading;
  const error = modulesQ.error || catsQ.error;
  const subCount = cats.filter((c) => c.parentId).length;

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="Organize each module's catalog into categories and subcategories."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} disabled={!active} onClick={() => setEditing({ category: null, parentId: null })}>
            Add category
          </Button>
        }
      />

      {loading ? (
        <Card className="space-y-3">
          <Skeleton className="h-10 w-full max-w-md" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </Card>
      ) : error ? (
        <Card>
          <ErrorState
            error={error}
            onRetry={() => {
              modulesQ.refetch();
              catsQ.refetch();
            }}
          />
        </Card>
      ) : !active ? (
        <Card>
          <EmptyState icon={<Tags />} title="No modules to categorise" description="Turn on a grocery, food, pharmacy or shop module first." />
        </Card>
      ) : (
        <>
          <Tabs
            className="mb-4"
            value={String(active.id)}
            onChange={(v) => setUrl({ moduleId: v, q: '' })}
            items={modules.map((m) => ({
              value: String(m.id),
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden>{m.icon}</span>
                  {m.name}
                </span>
              ),
              count: all.filter((c) => c.moduleId === m.id).length,
            }))}
          />

          <Card padded={false} className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <p className="text-sm text-muted">
                <span className="font-semibold text-ink">{plural(cats.length - subCount, 'category', 'categories')}</span> · {plural(subCount, 'subcategory', 'subcategories')} in {active.name}
              </p>
              <UrlSearch key={active.id} value={q} onChange={(v) => setUrl({ q: v })} placeholder="Search categories" className="w-full sm:w-64" />
            </div>

            {tree.length === 0 ? (
              <EmptyState
                icon={<FolderTree />}
                title={q ? 'No categories match your search' : `No categories in ${active.name} yet`}
                description={q ? 'Try a different name.' : 'Create the first category so stores can organize their items.'}
                action={
                  !q && (
                    <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ category: null, parentId: null })}>
                      Add category
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="divide-y divide-line">
                {tree.map(({ parent, children }) => {
                  const open = !!q || !collapsed.has(parent.id);
                  return (
                    <li key={parent.id}>
                      <CategoryRow
                        c={parent}
                        moduleId={active.id}
                        expandable={children.length > 0}
                        open={open}
                        onExpand={() =>
                          setCollapsed((s) => {
                            const n = new Set(s);
                            if (n.has(parent.id)) n.delete(parent.id);
                            else n.add(parent.id);
                            return n;
                          })
                        }
                        onToggle={(v) => toggle(parent, v)}
                        onEdit={() => setEditing({ category: parent, parentId: parent.parentId })}
                        onDelete={() => remove(parent)}
                        onAddChild={() => setEditing({ category: null, parentId: parent.id })}
                      />
                      {open && children.length > 0 && (
                        <ul className="divide-y divide-line border-t border-line bg-slate-50/60">
                          {children.map((c) => (
                            <li key={c.id}>
                              <CategoryRow
                                c={c}
                                child
                                moduleId={active.id}
                                onToggle={(v) => toggle(c, v)}
                                onEdit={() => setEditing({ category: c, parentId: c.parentId })}
                                onDelete={() => remove(c)}
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}

      {active && <CategoryModal editing={editing} module={active} categories={cats} onClose={() => setEditing(null)} onSaved={refresh} />}
    </>
  );
}

function CategoryRow({
  c,
  child,
  moduleId,
  expandable,
  open,
  onExpand,
  onToggle,
  onEdit,
  onDelete,
  onAddChild,
}: {
  c: AdminCategory;
  child?: boolean;
  moduleId: number;
  expandable?: boolean;
  open?: boolean;
  onExpand?: () => void;
  onToggle: (v: boolean) => Promise<unknown>;
  onEdit: () => void;
  onDelete: () => void;
  onAddChild?: () => void;
}) {
  return (
    <div className={cn('flex items-center gap-3 py-3 pr-3 sm:pr-5', child ? 'pl-6 sm:pl-14' : 'pl-2 sm:pl-3')}>
      {child ? (
        <CornerDownRight className="h-4 w-4 shrink-0 text-slate-300" />
      ) : expandable ? (
        <button type="button" onClick={onExpand} className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={open ? 'Collapse' : 'Expand'}>
          <ChevronRight className={cn('h-4 w-4 transition-transform', open && 'rotate-90')} />
        </button>
      ) : (
        <span className="w-6 shrink-0" />
      )}
      <Img src={c.image} className={cn('shrink-0 rounded-xl', child ? 'h-9 w-9' : 'h-11 w-11')} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className={cn('truncate font-semibold text-ink', child ? 'text-sm' : 'text-[15px]')}>{c.name}</p>
          {!c.status && <Badge tone="gray">Hidden</Badge>}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          <Link to={`/admin/items?moduleId=${moduleId}&categoryId=${c.id}`} className="font-medium text-slate-600 hover:text-brand-700 hover:underline">
            {plural(c.itemCount, 'item')}
          </Link>
          {!child && c.childCount > 0 && ` · ${plural(c.childCount, 'subcategory', 'subcategories')}`} · Priority {num(c.priority)}
        </p>
      </div>
      <AsyncSwitch checked={c.status} onChange={onToggle} />
      <RowActions onEdit={onEdit} onDelete={onDelete}>
        {onAddChild && (
          <Button variant="ghost" size="icon-sm" onClick={onAddChild} title="Add subcategory" aria-label="Add subcategory" className="hidden sm:inline-flex">
            <Plus className="h-4 w-4" />
          </Button>
        )}
      </RowActions>
    </div>
  );
}

function CategoryModal({
  editing,
  module,
  categories,
  onClose,
  onSaved,
}: {
  editing: Editing | null;
  module: AdminModule;
  categories: AdminCategory[];
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const cat = editing?.category || null;
  const [form, setForm] = useState({ name: '', parentId: '', image: null as string | null, priority: '0', status: true });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!editing) return;
    setForm({
      name: cat?.name || '',
      parentId: editing.parentId ? String(editing.parentId) : '',
      image: cat?.image || null,
      priority: String(cat?.priority ?? 0),
      status: cat?.status ?? true,
    });
    setTouched(false);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const parentOptions = categories.filter((c) => !c.parentId && c.id !== cat?.id).map((c) => ({ value: c.id, label: c.name }));
  const hasChildren = !!cat && categories.some((c) => c.parentId === cat.id);
  const nameError = form.name.trim().length < 2 ? 'Use at least 2 characters' : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (nameError) return;
    setBusy(true);
    const body = {
      name: form.name.trim(),
      parentId: form.parentId ? Number(form.parentId) : null,
      image: form.image,
      priority: Math.round(toNum(form.priority)),
      status: form.status,
    };
    try {
      if (cat) await api.put(`/admin/categories/${cat.id}`, body);
      else await api.post('/admin/categories', { ...body, moduleId: module.id });
      await onSaved();
      toast.success(cat ? 'Category saved' : `${body.name} added to ${module.name}`);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const title = cat ? `Edit ${cat.name}` : form.parentId ? 'New subcategory' : 'New category';

  return (
    <Modal
      open={!!editing}
      onClose={onClose}
      title={title}
      description={`${module.icon || ''} ${module.name}`.trim()}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={busy}>
            {cat ? 'Save' : 'Create'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-[140px_1fr]">
        <div>
          <ImageUpload value={form.image} onChange={(v) => set('image', v)} label="Image" />
        </div>
        <div className="space-y-4">
          <Field label="Name" required error={touched ? nameError : undefined}>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={60} autoFocus placeholder="e.g. Dairy & Eggs" />
          </Field>
          <Field label="Parent category" hint={hasChildren ? 'This category has subcategories, so it stays top-level.' : 'Leave empty for a top-level category'}>
            <Select value={form.parentId} onChange={(e) => set('parentId', e.target.value)} options={parentOptions} placeholder="None — top-level" disabled={hasChildren} />
          </Field>
          <Field label="Priority" hint="Higher numbers are shown first">
            <NumberInput value={form.priority} onChange={(e) => set('priority', e.target.value)} step={1} />
          </Field>
          <SwitchRow label="Visible to customers" checked={form.status} onChange={(v) => set('status', v)} />
        </div>
      </form>
    </Modal>
  );
}
