import { useSearchParams } from 'react-router-dom';
import { ArrowDownUp, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Module } from '@/lib/types';
import { useGeo } from '@/store/geo';
import { Chip } from '@/components/ui';
import { toggleListParam } from '../shared';

export const STORE_SORTS = [
  { value: 'popular', label: 'Popular' },
  { value: 'rating', label: 'Top rated' },
  { value: 'distance', label: 'Nearest' },
  { value: 'fastest', label: 'Fastest delivery' },
  { value: 'newest', label: 'Newest' },
];

export const ITEM_SORTS = [
  { value: 'popular', label: 'Popular' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'discount', label: 'Biggest discount' },
  { value: 'newest', label: 'Newest' },
];

export function SortSelect({ value, onChange, options, className }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; className?: string }) {
  return (
    <label className={cn('relative inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-3 pr-2 text-sm font-medium text-slate-700', className)}>
      <ArrowDownUp className="h-3.5 w-3.5 text-slate-400" />
      <span className="sr-only">Sort by</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="cursor-pointer appearance-none bg-transparent pr-1 text-sm font-semibold text-ink focus:outline-none">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Store list filters kept in the URL: ?filter=open,free_delivery&sort=rating */
export function useStoreFilters() {
  const [sp, setSp] = useSearchParams();
  const filters = (sp.get('filter') || '').split(',').filter(Boolean);
  const sort = sp.get('sort') || 'popular';
  return {
    sp,
    filters,
    sort,
    filterParam: filters.join(',') || undefined,
    toggle: (v: string) => setSp(toggleListParam(sp, 'filter', v), { replace: true }),
    setSort: (v: string) => {
      const n = new URLSearchParams(sp);
      if (v === 'popular') n.delete('sort');
      else n.set('sort', v);
      setSp(n, { replace: true });
    },
    clear: () => {
      const n = new URLSearchParams(sp);
      n.delete('filter');
      n.delete('sort');
      setSp(n, { replace: true });
    },
  };
}

export function StoreFilterBar({ module, state, className }: { module?: Module; state: ReturnType<typeof useStoreFilters>; className?: string }) {
  const hasLocation = !!useGeo((s) => s.location);
  const opts = [
    { value: 'open', label: 'Open now' },
    { value: 'free_delivery', label: 'Free delivery' },
    { value: 'top_rated', label: 'Rating 4.0+' },
    { value: 'discount', label: 'Offers' },
    { value: 'featured', label: 'Featured' },
    ...(module?.type === 'food'
      ? [
          { value: 'veg', label: '🟢 Veg' },
          { value: 'nonveg', label: '🔴 Non-veg' },
        ]
      : []),
  ];
  return (
    <div className={cn('no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0', className)}>
      <SortSelect value={state.sort} onChange={state.setSort} options={STORE_SORTS.filter((s) => s.value !== 'distance' || hasLocation)} />
      <span className="h-5 w-px shrink-0 bg-line" />
      <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
      {opts.map((o) => (
        <Chip key={o.value} active={state.filters.includes(o.value)} onClick={() => state.toggle(o.value)}>
          {o.label}
        </Chip>
      ))}
      {(state.filters.length > 0 || state.sort !== 'popular') && (
        <button onClick={state.clear} className="shrink-0 px-2 text-sm font-semibold text-brand-700 hover:underline">
          Clear
        </button>
      )}
    </div>
  );
}
