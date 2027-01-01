import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { Item, Paged } from '@/lib/types';
import { useDebounce } from '@/hooks/useUtils';
import { Avatar, EmptyState, Img, inputClass, Spinner } from '@/components/ui';
import type { AdminStoreDetail, AdminStoreRow, CampaignItemLite } from './types';

export interface PickOption {
  id: number;
  label: string;
  sublabel?: string | null;
  image?: string | null;
}

/** Searchable single-entity select backed by the API. */
export function EntityPicker({
  value,
  onChange,
  search,
  resolve,
  queryKey,
  placeholder = 'Search…',
  emptyLabel = 'Nothing found',
  disabled,
  clearable = true,
  className,
  invalid,
}: {
  value: number | null;
  onChange: (id: number | null, option?: PickOption) => void;
  search: (q: string) => Promise<PickOption[]>;
  resolve?: (id: number) => Promise<PickOption | null>;
  queryKey: readonly unknown[];
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<PickOption | null>(null);
  const debounced = useDebounce(q, 300);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);

  const results = useQuery({
    queryKey: ['admin', 'pick', ...queryKey, debounced.trim()],
    queryFn: () => search(debounced.trim()),
    enabled: open,
    staleTime: 30_000,
  });
  const needsResolve = !!value && selected?.id !== value && !!resolve;
  const resolved = useQuery({
    queryKey: ['admin', 'pick', ...queryKey, 'resolve', value],
    queryFn: () => resolve!(value!),
    enabled: needsResolve,
    staleTime: 5 * 60_000,
  });
  const current = value ? (selected?.id === value ? selected : resolved.data || null) : null;

  const pick = (o: PickOption) => {
    setSelected(o);
    onChange(o.id, o);
    setOpen(false);
    setQ('');
  };

  return (
    <div ref={ref} className={cn('relative', className)}>
      {!open ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className={cn(inputClass, 'flex items-center gap-2.5 text-left', clearable && value ? 'pr-16' : 'pr-10', invalid && 'border-rose-400')}
        >
          {current ? (
            <>
              {current.image !== undefined && <Avatar src={current.image} name={current.label} size={24} rounded="xl" />}
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{current.label}</span>
            </>
          ) : value && resolved.isLoading ? (
            <span className="flex items-center gap-2 text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </span>
          ) : (
            <span className="truncate text-slate-400">{placeholder}</span>
          )}
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </button>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setOpen(false);
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                const first = results.data?.[0];
                if (first) pick(first);
              }
            }}
            placeholder={placeholder}
            className={cn(inputClass, 'pl-10 pr-10')}
          />
          {results.isFetching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
        </div>
      )}
      {clearable && value && !open && !disabled && (
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            onChange(null);
          }}
          className="absolute right-9 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          aria-label="Clear selection"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <div className="absolute inset-x-0 top-full z-[1200] mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-line bg-white p-1.5 shadow-lift">
          {results.isLoading ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : !results.data?.length ? (
            <p className="px-3 py-5 text-center text-sm text-muted">{emptyLabel}</p>
          ) : (
            results.data.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => pick(o)}
                className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50', o.id === value && 'bg-brand-50')}
              >
                {o.image !== undefined && <Avatar src={o.image} name={o.label} size={32} rounded="xl" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{o.label}</span>
                  {o.sublabel && <span className="block truncate text-xs text-muted">{o.sublabel}</span>}
                </span>
                {o.id === value && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- concrete pickers

const storeOption = (s: Pick<AdminStoreRow, 'id' | 'name' | 'logo' | 'address'> & { module?: { name: string } }): PickOption => ({
  id: s.id,
  label: s.name,
  sublabel: [s.module?.name, s.address].filter(Boolean).join(' · '),
  image: s.logo,
});

export function StorePicker({
  value,
  onChange,
  moduleId,
  placeholder = 'Any store',
  className,
  invalid,
  disabled,
}: {
  value: number | null;
  onChange: (id: number | null, option?: PickOption) => void;
  moduleId?: number | null;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <EntityPicker
      className={className}
      value={value}
      onChange={onChange}
      invalid={invalid}
      disabled={disabled}
      placeholder={placeholder}
      emptyLabel="No stores match"
      queryKey={['stores', moduleId ?? 'all']}
      search={async (q) => {
        const r = await api.get<Paged<AdminStoreRow>>('/admin/stores', { q, moduleId: moduleId || undefined, limit: 20 });
        return r.data.map(storeOption);
      }}
      resolve={async (id) => storeOption(await api.get<AdminStoreDetail>(`/admin/stores/${id}`))}
    />
  );
}

const itemOption = (i: Item): PickOption => ({
  id: i.id,
  label: i.name,
  sublabel: [i.store?.name, money(i.finalPrice)].filter(Boolean).join(' · '),
  image: i.image,
});

export function ItemPicker({
  value,
  onChange,
  moduleId,
  placeholder = 'Search items',
  className,
  invalid,
}: {
  value: number | null;
  onChange: (id: number | null, option?: PickOption) => void;
  moduleId?: number | null;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
}) {
  return (
    <EntityPicker
      className={className}
      value={value}
      onChange={onChange}
      invalid={invalid}
      placeholder={placeholder}
      emptyLabel="No items match"
      queryKey={['items', moduleId ?? 'all']}
      search={async (q) => {
        const r = await api.get<Paged<Item>>('/admin/items', { q, moduleId: moduleId || undefined, limit: 20 });
        return r.data.map(itemOption);
      }}
      resolve={async (id) => itemOption(await api.get<Item>(`/admin/items/${id}`))}
    />
  );
}

// ---------------------------------------------------------------- multi item picker (campaigns)

export type PickedItem = Pick<CampaignItemLite, 'id' | 'name' | 'image' | 'price' | 'storeName'> & { sold?: number };

export function ItemMultiPicker({ moduleId, value, onChange }: { moduleId: number | null; value: PickedItem[]; onChange: (items: PickedItem[]) => void }) {
  const [q, setQ] = useState('');
  const debounced = useDebounce(q, 300);
  const results = useQuery({
    queryKey: ['admin', 'pick', 'campaign-items', moduleId, debounced.trim()],
    queryFn: () => api.get<Paged<Item>>('/admin/items', { moduleId: moduleId || undefined, q: debounced.trim(), status: 'active', limit: 30 }),
    enabled: !!moduleId,
    staleTime: 30_000,
  });
  const selectedIds = new Set(value.map((v) => v.id));
  const toggle = (i: Item) => {
    if (selectedIds.has(i.id)) onChange(value.filter((v) => v.id !== i.id));
    else onChange([...value, { id: i.id, name: i.name, image: i.image, price: i.price, storeName: i.store?.name || '' }]);
  };

  if (!moduleId) {
    return <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Choose a module first to pick its items.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="min-w-0 rounded-2xl border border-line">
        <div className="border-b border-line p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items or brands" className={cn(inputClass, 'h-10 pl-10 pr-10')} />
            {results.isFetching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5">
          {results.isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : !results.data?.data.length ? (
            <p className="px-3 py-8 text-center text-sm text-muted">No active items match.</p>
          ) : (
            results.data.data.map((i) => {
              const on = selectedIds.has(i.id);
              return (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => toggle(i)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition', on ? 'bg-brand-50' : 'hover:bg-slate-50')}
                >
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white')}>
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <Img src={i.image} className="h-9 w-9 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{i.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {i.store?.name} · {money(i.price)}
                    </span>
                  </span>
                </button>
              );
            })
          )}
          {!!results.data && results.data.total > results.data.data.length && (
            <p className="px-3 py-2 text-center text-xs text-muted">Showing {results.data.data.length} of {results.data.total}. Refine the search to find more.</p>
          )}
        </div>
      </div>
      <div className="min-w-0 rounded-2xl border border-line">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-semibold text-ink">
            Selected <span className="ml-1 rounded-full bg-brand-600 px-1.5 py-px text-[11px] font-bold text-white">{value.length}</span>
          </p>
          {value.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="text-xs font-semibold text-rose-600 hover:underline">
              Remove all
            </button>
          )}
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5">
          {value.length === 0 ? (
            <EmptyState className="py-8" title="No items yet" description="Pick items on the left to add them to this campaign." />
          ) : (
            value.map((i) => (
              <div key={i.id} className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-slate-50">
                <Img src={i.image} className="h-9 w-9 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{i.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {i.storeName} · {money(i.price)}
                    {!!i.sold && ` · ${i.sold} sold`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((v) => v.id !== i.id))}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Remove ${i.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
