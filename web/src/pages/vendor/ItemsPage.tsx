import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, MoreVertical, PackagePlus, Pencil, PlusCircle, SearchX, Star, Trash2, Warehouse } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge, Button, Card, Checkbox, Chip, confirm, DataTable, Dropdown, EmptyState, ErrorState, Field, Img, Input, LinkButton, MenuItem, Modal,
  Pagination, PageHeader, Price, SearchInput, Select, Skeleton, Switch, type Column,
} from '@/components/ui';
import { useDebounce } from '@/hooks/useUtils';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural } from '@/lib/format';
import type { Item, Paged } from '@/lib/types';
import { categoryOptions, useVendorCategories } from './hooks';
import { useStoreModule } from './helpers';

type StatusFilter = 'all' | 'active' | 'inactive' | 'low_stock';
const STATUS_CHIPS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Hidden' },
  { value: 'low_stock', label: 'Low stock' },
];
const LIMIT = 15;

type ItemPatch = Partial<Pick<Item, 'status' | 'stock' | 'isRecommended'>>;

export function VegMark({ veg, className }: { veg: boolean; className?: string }) {
  return (
    <span
      title={veg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn('inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]', veg ? 'border-emerald-600' : 'border-rose-600', className)}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', veg ? 'bg-emerald-600' : 'bg-rose-600')} />
    </span>
  );
}

function StockPill({ stock }: { stock: number | null }) {
  if (stock === null) return <Badge tone="gray">∞ Unlimited</Badge>;
  if (stock === 0) return <Badge tone="red">Out of stock</Badge>;
  if (stock <= 5) return <Badge tone="amber">{num(stock)} left</Badge>;
  return <span className="font-semibold tabular-nums text-ink">{num(stock)}</span>;
}

export default function ItemsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const mod = useStoreModule();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = params.get('q') || '';
  const categoryId = Number(params.get('category')) || undefined;
  const status = (STATUS_CHIPS.some((c) => c.value === params.get('status')) ? params.get('status') : 'all') as StatusFilter;
  const [search, setSearch] = useState(q);
  const debounced = useDebounce(search, 350);
  const [stockFor, setStockFor] = useState<Item | null>(null);
  const cats = useVendorCategories();

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };
  useEffect(() => {
    if (debounced.trim() !== q) update({ q: debounced.trim() || null, page: null });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the box in sync when the URL changes from outside (links, back/forward)
  useEffect(() => {
    if (q !== search.trim()) setSearch(q);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useQuery({
    queryKey: ['vendor', 'items', { q, categoryId, status, page }],
    queryFn: () => api.get<Paged<Item>>('/vendor/items', { q: q || undefined, categoryId, status: status === 'all' ? undefined : status, page, limit: LIMIT }),
  });

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: ItemPatch; message?: string }) => api.patch<Item>(`/vendor/items/${id}`, body),
    onMutate: async ({ id, body }) => {
      await qc.cancelQueries({ queryKey: ['vendor', 'items'] });
      const snapshot = qc.getQueriesData<Paged<Item>>({ queryKey: ['vendor', 'items'] });
      qc.setQueriesData<Paged<Item>>({ queryKey: ['vendor', 'items'] }, (old) =>
        old?.data ? { ...old, data: old.data.map((i) => (i.id === id ? { ...i, ...body } : i)) } : old,
      );
      return { snapshot };
    },
    onError: (e, _v, ctx) => {
      ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.error(errorMessage(e));
    },
    onSuccess: (item, v) => {
      qc.setQueryData(['vendor', 'item', item.id], item);
      if (v.message) toast.success(v.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['vendor', 'items'] }),
  });

  const remove = async (item: Item) => {
    const ok = await confirm({
      title: `Delete “${item.name}”?`,
      message: 'The item is removed from your store and any campaigns. Past orders keep their details. This can’t be undone.',
      confirmText: 'Delete item',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await api.del(`/vendor/items/${item.id}`);
      toast.success(`“${item.name}” deleted`);
      qc.invalidateQueries({ queryKey: ['vendor', 'items'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'categories'] });
      qc.removeQueries({ queryKey: ['vendor', 'item', item.id] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const toggleStatus = (i: Item, v: boolean) =>
    patch.mutate({ id: i.id, body: { status: v }, message: v ? `“${i.name}” is now visible to customers` : `“${i.name}” is hidden from your store` });
  const toggleRecommended = (i: Item) =>
    patch.mutate({ id: i.id, body: { isRecommended: !i.isRecommended }, message: !i.isRecommended ? 'Marked as recommended' : 'Removed from recommended' });

  const data = query.data;
  const filtered = !!(q || categoryId || status !== 'all');
  const isFood = mod.type === 'food';

  const menu = (i: Item) => (
    <Dropdown
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${i.name}`}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      }
    >
      {(close) => (
        <>
          <MenuItem
            icon={<Pencil />}
            onClick={() => {
              close();
              navigate(`/vendor/items/${i.id}`);
            }}
          >
            Edit item
          </MenuItem>
          <MenuItem
            icon={<Warehouse />}
            onClick={() => {
              close();
              setStockFor(i);
            }}
          >
            Update stock
          </MenuItem>
          <MenuItem
            icon={<Star />}
            onClick={() => {
              close();
              toggleRecommended(i);
            }}
          >
            {i.isRecommended ? 'Remove from recommended' : 'Mark as recommended'}
          </MenuItem>
          <div className="my-1 border-t border-line" />
          <MenuItem
            danger
            icon={<Trash2 />}
            onClick={() => {
              close();
              void remove(i);
            }}
          >
            Delete
          </MenuItem>
        </>
      )}
    </Dropdown>
  );

  const columns: Column<Item>[] = [
    {
      key: 'item',
      header: 'Item',
      render: (i) => (
        <div className="flex min-w-0 items-center gap-3">
          <Img src={i.image} alt={i.name} className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              {isFood && <VegMark veg={i.veg} />}
              <span className="max-w-[240px] truncate">{i.name}</span>
            </p>
            <p className="max-w-[260px] truncate text-xs text-muted">{[i.unit, i.brand, `${num(i.orderCount)} sold`].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (i) => (i.category?.name ? <span className="text-slate-700">{i.category.name}</span> : <span className="text-muted">—</span>) },
    {
      key: 'price',
      header: 'Price',
      render: (i) => (
        <div className="space-y-1">
          <Price price={i.finalPrice} original={i.price} size="sm" />
          <div className="flex flex-wrap gap-1">
            {i.discount > 0 && <Badge tone="green">−{i.discountType === 'percent' ? `${i.discount}%` : money(i.discount)}</Badge>}
            {i.campaign && <Badge tone="violet">{i.campaign.title}</Badge>}
          </div>
        </div>
      ),
    },
    { key: 'stock', header: 'Stock', render: (i) => <StockPill stock={i.stock} /> },
    {
      key: 'rec',
      header: 'Recommended',
      align: 'center',
      render: (i) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleRecommended(i);
          }}
          aria-pressed={i.isRecommended}
          aria-label={i.isRecommended ? 'Remove from recommended' : 'Mark as recommended'}
          className="rounded-lg p-1.5 transition hover:bg-amber-50"
        >
          <Star className={cn('h-5 w-5', i.isRecommended ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Active',
      render: (i) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Switch size="sm" checked={i.status} onChange={(v) => toggleStatus(i, v)} />
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (i) => (
        <div className="flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
          <LinkButton to={`/vendor/items/${i.id}`} variant="ghost" size="icon-sm" aria-label={`Edit ${i.name}`} title="Edit">
            <Pencil className="h-4 w-4" />
          </LinkButton>
          <Button variant="ghost" size="icon-sm" onClick={() => setStockFor(i)} aria-label={`Update stock of ${i.name}`} title="Update stock">
            <Warehouse className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => remove(i)} aria-label={`Delete ${i.name}`} title="Delete" className="hover:bg-rose-50 hover:text-rose-600">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const empty = filtered ? (
    <EmptyState
      icon={<SearchX />}
      title="No items match"
      description="Try a different search or clear the filters."
      action={
        <Button variant="outline" size="sm" onClick={() => { setSearch(''); setParams(new URLSearchParams(), { replace: true }); }}>
          Clear filters
        </Button>
      }
      className="py-10"
    />
  ) : (
    <EmptyState
      icon={<Boxes />}
      title="Your catalog is empty"
      description="Add your first item so customers can start ordering from your store."
      action={
        <LinkButton to="/vendor/items/new" size="sm" leftIcon={<PackagePlus className="h-4 w-4" />}>
          Add first item
        </LinkButton>
      }
      className="py-10"
    />
  );

  return (
    <div>
      <PageHeader
        title="Items"
        subtitle={data ? `${plural(data.total, 'item')}${filtered ? ' match your filters' : ' in your catalog'}` : 'Manage your menu and products'}
        actions={
          <LinkButton to="/vendor/items/new" leftIcon={<PlusCircle className="h-4 w-4" />}>
            Add item
          </LinkButton>
        }
      />

      <Card className="mb-4" padded={false}>
        <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search items by name" className="min-w-0 flex-1" />
          <Select
            className="sm:w-56"
            value={categoryId ? String(categoryId) : ''}
            onChange={(e) => update({ category: e.target.value || null, page: null })}
            placeholder="All categories"
            options={categoryOptions(cats.data)}
            aria-label="Filter by category"
          />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-3 pb-3">
          {STATUS_CHIPS.map((c) => (
            <Chip key={c.value} active={status === c.value} onClick={() => update({ status: c.value === 'all' ? null : c.value, page: null })}>
              {c.label}
            </Chip>
          ))}
        </div>
      </Card>

      {query.isError && !data ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable columns={columns} rows={data?.data} loading={query.isLoading} rowKey={(i) => i.id} onRowClick={(i) => navigate(`/vendor/items/${i.id}`)} empty={empty} />
          </div>
          <div className="space-y-3 md:hidden">
            {query.isLoading && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
            {data?.data.map((i) => (
              <div key={i.id} className={cn('flex gap-3 rounded-2xl border border-line bg-white p-3 shadow-soft', !i.status && 'opacity-75')}>
                <Link to={`/vendor/items/${i.id}`} className="shrink-0">
                  <Img src={i.image} alt={i.name} className="h-20 w-20 rounded-xl" />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-1">
                    <Link to={`/vendor/items/${i.id}`} className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                        {isFood && <VegMark veg={i.veg} />}
                        <span className="truncate">{i.name}</span>
                      </p>
                      <p className="truncate text-xs text-muted">{i.category?.name || 'Uncategorized'}</p>
                    </Link>
                    {menu(i)}
                  </div>
                  <Price price={i.finalPrice} original={i.price} size="sm" className="mt-1" />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StockPill stock={i.stock} />
                    <div className="flex items-center gap-2">
                      {i.isRecommended && <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-label="Recommended" />}
                      <Switch size="sm" checked={i.status} onChange={(v) => toggleStatus(i, v)} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {data && data.data.length === 0 && <Card padded={false}>{empty}</Card>}
          </div>
          {data && <Pagination page={data.page} pages={data.pages} onChange={(p) => update({ page: p > 1 ? String(p) : null })} className="mt-5" />}
        </>
      )}

      <StockModal
        item={stockFor}
        onClose={() => setStockFor(null)}
        onSave={(stock) => {
          if (!stockFor) return;
          patch.mutate({ id: stockFor.id, body: { stock }, message: stock === null ? 'Stock set to unlimited' : `Stock updated to ${num(stock)}` });
          setStockFor(null);
        }}
      />
    </div>
  );
}

function StockModal({ item, onClose, onSave }: { item: Item | null; onClose: () => void; onSave: (stock: number | null) => void }) {
  const [value, setValue] = useState('');
  const [unlimited, setUnlimited] = useState(false);
  useEffect(() => {
    if (!item) return;
    setValue(item.stock === null ? '' : String(item.stock));
    setUnlimited(item.stock === null);
  }, [item]);
  const n = Number(value);
  const valid = unlimited || (value.trim() !== '' && Number.isInteger(n) && n >= 0);
  const submit = () => valid && onSave(unlimited ? null : n);
  return (
    <Modal
      open={!!item}
      onClose={onClose}
      size="sm"
      title="Update stock"
      description={item?.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid}>
            Save stock
          </Button>
        </>
      }
    >
      <div className="space-y-4 pt-1">
        <Field label="Units in stock" error={!unlimited && value.trim() !== '' && !valid ? 'Enter a whole number (0 or more)' : undefined} hint="Customers can’t order more than what’s in stock.">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            value={unlimited ? '' : value}
            disabled={unlimited}
            placeholder={unlimited ? 'Unlimited' : 'e.g. 25'}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            autoFocus
          />
        </Field>
        <Checkbox checked={unlimited} onChange={setUnlimited} label="Unlimited stock" description="Don’t track inventory for this item" />
      </div>
    </Modal>
  );
}
