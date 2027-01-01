import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Flame, Pill, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural } from '@/lib/format';
import type { Item, Paged } from '@/lib/types';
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
  ImageUpload,
  Img,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Price,
  RatingPill,
  SegmentedControl,
  Select,
  Tabs,
  type Column,
} from '@/components/ui';
import { categoryOptions, numOrNull, str, useAdminCategories, useAdminModules, useUrlState } from './catalog/hooks';
import { StorePicker } from './catalog/pickers';
import { AsyncSwitch, MoneyInput, NumberInput, RowActions, SwitchRow, TextareaField, Toolbar, UrlSearch } from './catalog/ui';

const STATUS_TABS = [
  { value: '', label: 'All items' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export default function ItemsPage() {
  const qc = useQueryClient();
  const [f, setUrl] = useUrlState({ moduleId: '', storeId: '', categoryId: '', status: '', q: '', page: '1' });
  const [editing, setEditing] = useState<Item | null>(null);
  const modulesQ = useAdminModules();
  const moduleId = Number(f.moduleId) || null;
  const catsQ = useAdminCategories(moduleId, !!moduleId);
  const page = Math.max(1, Number(f.page) || 1);

  const params = { moduleId: f.moduleId, storeId: f.storeId, categoryId: f.categoryId, status: f.status, q: f.q, page, limit: 20 };
  const itemsQ = useQuery({
    queryKey: ['admin', 'items', params],
    queryFn: () => api.get<Paged<Item>>('/admin/items', params),
    placeholderData: keepPreviousData,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'items'] });

  const patch = async (i: Item, body: { status?: boolean; isRecommended?: boolean }) => {
    await api.patch(`/admin/items/${i.id}`, body);
    await refresh();
    if (body.status !== undefined) toast.success(body.status ? `${i.name} is available` : `${i.name} is hidden`);
    if (body.isRecommended !== undefined) toast.success(body.isRecommended ? `${i.name} is now recommended` : `${i.name} removed from recommended`);
  };

  const remove = async (i: Item) => {
    if (!(await confirm({ title: `Delete ${i.name}?`, message: `It will be removed from ${i.store?.name || 'the store'}. Past orders keep their records. This cannot be undone.`, confirmText: 'Delete', tone: 'danger' })))
      return;
    try {
      await api.del(`/admin/items/${i.id}`);
      await refresh();
      toast.success('Item deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: Column<Item>[] = [
    {
      key: 'item',
      header: 'Item',
      render: (i) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <Img src={i.image} className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{i.name}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {[i.brand, i.unit].filter(Boolean).join(' · ') || `#${i.id}`}
              {i.isRecommended && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> Pick
                </span>
              )}
              {i.campaign && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-rose-600">
                  <Flame className="h-3 w-3" /> {i.campaign.title}
                </span>
              )}
              {i.requiresPrescription && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-sky-700">
                  <Pill className="h-3 w-3" /> Rx
                </span>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'store',
      header: 'Store',
      render: (i) =>
        i.store ? (
          <Link to={`/admin/stores/${i.store.id}`} onClick={(e) => e.stopPropagation()} className="block max-w-[180px] truncate font-medium text-slate-700 hover:text-brand-700 hover:underline">
            {i.store.name}
          </Link>
        ) : (
          '—'
        ),
    },
    { key: 'category', header: 'Category', render: (i) => <span className="text-slate-600">{i.category?.name || '—'}</span> },
    {
      key: 'price',
      header: 'Price',
      render: (i) => (
        <div>
          <Price price={i.finalPrice} original={i.price} size="sm" />
          {i.discount > 0 && <p className="text-xs font-semibold text-rose-600">−{i.discountType === 'percent' ? `${i.discount}%` : money(i.discount)}</p>}
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (i) =>
        i.stock === null ? (
          <span className="text-muted">Unlimited</span>
        ) : i.stock === 0 ? (
          <Badge tone="red">Out of stock</Badge>
        ) : i.stock <= 5 ? (
          <Badge tone="amber">{i.stock} left</Badge>
        ) : (
          <span className="font-medium text-ink">{num(i.stock)}</span>
        ),
    },
    { key: 'rating', header: 'Rating', render: (i) => <RatingPill value={i.rating} count={i.ratingCount} /> },
    { key: 'orders', header: 'Orders', align: 'right', render: (i) => <span className="font-medium">{num(i.orderCount)}</span> },
    { key: 'status', header: 'Active', align: 'center', render: (i) => <AsyncSwitch checked={i.status} onChange={(v) => patch(i, { status: v })} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (i) => (
        <RowActions onEdit={() => setEditing(i)} onDelete={() => remove(i)}>
          <Button
            variant="ghost"
            size="icon-sm"
            title={i.isRecommended ? 'Remove from recommended' : 'Mark as recommended'}
            aria-label="Toggle recommended"
            onClick={() => patch(i, { isRecommended: !i.isRecommended }).catch((e) => toast.error(errorMessage(e)))}
          >
            <Star className={cn('h-4 w-4', i.isRecommended ? 'fill-amber-400 text-amber-400' : 'text-slate-400')} />
          </Button>
        </RowActions>
      ),
    },
  ];

  const data = itemsQ.data;
  const filtered = !!(f.moduleId || f.storeId || f.categoryId || f.q || f.status);
  const moduleOptions = (modulesQ.data || []).filter((m) => m.type !== 'parcel').map((m) => ({ value: m.id, label: m.name }));

  return (
    <>
      <PageHeader title="Items" subtitle="Every product and dish across all stores. Hide, edit or remove anything that breaks the rules." />

      <Tabs className="mb-4" value={f.status} onChange={(v) => setUrl({ status: v })} items={STATUS_TABS} />

      <Toolbar>
        <UrlSearch value={f.q} onChange={(v) => setUrl({ q: v })} placeholder="Search items or brands" className="w-full sm:w-64" />
        <div className="w-full sm:w-44">
          <Select value={f.moduleId} onChange={(e) => setUrl({ moduleId: e.target.value, categoryId: '', storeId: '' })} options={moduleOptions} placeholder="All modules" />
        </div>
        <StorePicker
          className="w-full sm:w-60"
          value={Number(f.storeId) || null}
          onChange={(id) => setUrl({ storeId: id ? String(id) : '' })}
          moduleId={moduleId}
          placeholder="All stores"
        />
        <div className="w-full sm:w-52">
          <Select
            value={f.categoryId}
            onChange={(e) => setUrl({ categoryId: e.target.value })}
            options={categoryOptions(catsQ.data)}
            placeholder={moduleId ? 'All categories' : 'Category (pick a module)'}
            disabled={!moduleId}
          />
        </div>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setUrl({ moduleId: '', storeId: '', categoryId: '', status: '', q: '' })}>
            Clear filters
          </Button>
        )}
      </Toolbar>

      {itemsQ.isError ? (
        <Card>
          <ErrorState error={itemsQ.error} onRetry={() => itemsQ.refetch()} />
        </Card>
      ) : (
        <>
          <DataTable
            className={cn(itemsQ.isFetching && !itemsQ.isLoading && 'opacity-70 transition-opacity')}
            columns={columns}
            rows={data?.data}
            loading={itemsQ.isLoading}
            rowKey={(i) => i.id}
            onRowClick={(i) => setEditing(i)}
            empty={
              <EmptyState
                icon={<Boxes />}
                title={filtered ? 'No items match these filters' : 'No items yet'}
                description={filtered ? 'Try another store, category or search term.' : 'Items appear here once sellers add them to their stores.'}
                className="py-12"
              />
            }
          />
          {data && data.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {num((data.page - 1) * data.limit + 1)}–{num(Math.min(data.total, data.page * data.limit))} of {plural(data.total, 'item')}
              </p>
              <Pagination page={data.page} pages={data.pages} onChange={(p) => setUrl({ page: String(p) })} />
            </div>
          )}
        </>
      )}

      <ItemModal item={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </>
  );
}

function ItemModal({ item, onClose, onSaved }: { item: Item | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const catsQ = useAdminCategories(item?.moduleId, !!item);
  const [form, setForm] = useState({
    name: '',
    description: '',
    image: null as string | null,
    categoryId: '',
    price: '',
    discount: '0',
    discountType: 'percent' as 'percent' | 'amount',
    stock: '',
    unlimited: true,
    status: true,
    isRecommended: false,
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!item) return;
    setForm({
      name: item.name,
      description: item.description || '',
      image: item.image,
      categoryId: str(item.categoryId),
      price: str(item.price),
      discount: str(item.discount),
      discountType: item.discountType,
      stock: str(item.stock),
      unlimited: item.stock === null,
      status: item.status,
      isRecommended: item.isRecommended,
    });
    setTouched(false);
  }, [item]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  const price = numOrNull(form.price);
  const discount = numOrNull(form.discount) ?? 0;
  const stock = numOrNull(form.stock);
  const errors = {
    name: form.name.trim().length < 2 ? 'Use at least 2 characters' : undefined,
    price: price === null || price < 0 ? 'Enter a price of 0 or more' : undefined,
    discount:
      discount < 0
        ? 'Discount cannot be negative'
        : form.discountType === 'percent' && discount > 100
          ? 'A percentage discount cannot exceed 100%'
          : form.discountType === 'amount' && price !== null && discount > price
            ? 'Discount cannot exceed the price'
            : undefined,
    stock: !form.unlimited && (stock === null || stock < 0 || !Number.isInteger(stock)) ? 'Enter a whole number of 0 or more' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);
  const finalPrice = price === null ? 0 : Math.max(0, form.discountType === 'percent' ? price - (price * discount) / 100 : price - discount);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!item || !valid) return;
    setBusy(true);
    try {
      await api.put(`/admin/items/${item.id}`, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        image: form.image,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        price,
        discount,
        discountType: form.discountType,
        stock: form.unlimited ? null : stock,
        status: form.status,
        isRecommended: form.isRecommended,
      });
      await onSaved();
      toast.success('Item saved');
      onClose();
    } catch (err2) {
      toast.error(errorMessage(err2));
    } finally {
      setBusy(false);
    }
  };

  const extras = item ? [item.variations.length ? plural(item.variations.length, 'variation') : null, item.addons.length ? plural(item.addons.length, 'add-on') : null].filter(Boolean) : [];

  return (
    <Modal
      open={!!item}
      onClose={onClose}
      size="lg"
      title="Edit item"
      description={
        item && (
          <>
            {item.store?.name} · {num(item.orderCount)} orders · <RatingPill value={item.rating} count={item.ratingCount} />
          </>
        )
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="item-form" loading={busy}>
            Save item
          </Button>
        </>
      }
    >
      <form id="item-form" onSubmit={submit} className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-[150px_1fr]">
        <div className="space-y-2">
          <ImageUpload value={form.image} onChange={(v) => set('image', v)} label="Item photo" />
          {extras.length > 0 && <p className="text-xs text-muted">Has {extras.join(' and ')} — managed by the seller.</p>}
        </div>
        <div className="space-y-4">
          <Field label="Name" required error={err('name')}>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={120} />
          </Field>
          <TextareaField label="Description" value={form.description} onChange={(v) => set('description', v)} max={2000} rows={3} />
          <Field label="Category">
            <Select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)} options={categoryOptions(catsQ.data)} placeholder={catsQ.isLoading ? 'Loading…' : 'Uncategorised'} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Price" required error={err('price')}>
              <MoneyInput value={form.price} onChange={(e) => set('price', e.target.value)} />
            </Field>
            <Field label="Discount" error={err('discount')} hint={discount > 0 && price !== null && !errors.discount ? `Sells for ${money(finalPrice)}` : undefined}>
              <div className="flex gap-2">
                <NumberInput value={form.discount} onChange={(e) => set('discount', e.target.value)} min={0} step="0.01" className="min-w-0" />
                <SegmentedControl
                  size="sm"
                  className="shrink-0 self-center"
                  value={form.discountType}
                  onChange={(v) => set('discountType', v)}
                  options={[
                    { value: 'percent', label: '%' },
                    { value: 'amount', label: 'Amt' },
                  ]}
                />
              </div>
            </Field>
          </div>
          <Field label="Stock" error={err('stock')}>
            <div className="flex flex-wrap items-center gap-3">
              <NumberInput value={form.unlimited ? '' : form.stock} onChange={(e) => set('stock', e.target.value)} min={0} step={1} disabled={form.unlimited} placeholder={form.unlimited ? 'Unlimited' : '0'} className="w-36" />
              <Checkbox checked={form.unlimited} onChange={(v) => set('unlimited', v)} label="Unlimited stock" />
            </div>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SwitchRow label="Available" description="Shown to customers" checked={form.status} onChange={(v) => set('status', v)} />
            <SwitchRow label="Recommended" description="Featured in picks" checked={form.isRecommended} onChange={(v) => set('isRecommended', v)} />
          </div>
        </div>
      </form>
    </Modal>
  );
}
