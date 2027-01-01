import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, Layers, ListPlus, PackageSearch, Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button, Card, CardHeader, Checkbox, confirm, EmptyState, ErrorState, Field, ImageUpload, Input, LinkButton, PageHeader, SegmentedControl, Select,
  Skeleton, Switch, Textarea,
} from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api';
import { currencySymbol, money } from '@/lib/format';
import type { Item } from '@/lib/types';
import { categoryOptions, useVendorCategories } from './hooks';
import { useStoreModule } from './helpers';

// ---------------------------------------------------------------- draft model

let uid = 0;
const key = () => `k${++uid}`;

interface OptionDraft {
  key: string;
  label: string;
  price: string;
}
interface VariationDraft {
  key: string;
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  options: OptionDraft[];
}
interface AddonDraft {
  key: string;
  name: string;
  price: string;
}
interface ItemDraft {
  name: string;
  description: string;
  categoryId: string;
  image: string | null;
  images: string[];
  price: string;
  discount: string;
  discountType: 'percent' | 'amount';
  unit: string;
  stock: string;
  maxOrderQty: string;
  brand: string;
  veg: boolean;
  requiresPrescription: boolean;
  variations: VariationDraft[];
  addons: AddonDraft[];
  limitHours: boolean;
  availableFrom: string;
  availableTo: string;
  status: boolean;
  isRecommended: boolean;
}

const numStr = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

const EMPTY_DRAFT = (): ItemDraft => ({
  name: '',
  description: '',
  categoryId: '',
  image: null,
  images: [],
  price: '',
  discount: '',
  discountType: 'percent',
  unit: '',
  stock: '',
  maxOrderQty: '',
  brand: '',
  veg: false,
  requiresPrescription: false,
  variations: [],
  addons: [],
  limitHours: false,
  availableFrom: '',
  availableTo: '',
  status: true,
  isRecommended: false,
});

function draftFromItem(i: Item): ItemDraft {
  return {
    name: i.name,
    description: i.description || '',
    categoryId: i.categoryId ? String(i.categoryId) : '',
    image: i.image,
    images: i.images || [],
    price: numStr(i.price),
    discount: i.discount ? String(i.discount) : '',
    discountType: i.discountType === 'amount' ? 'amount' : 'percent',
    unit: i.unit || '',
    stock: numStr(i.stock),
    maxOrderQty: numStr(i.maxOrderQty),
    brand: i.brand || '',
    veg: i.veg,
    requiresPrescription: i.requiresPrescription,
    variations: (i.variations || []).map((v) => ({
      key: key(),
      name: v.name,
      type: v.type === 'multi' ? 'multi' : 'single',
      required: !!v.required,
      options: (v.options || []).map((o) => ({ key: key(), label: o.label, price: o.price ? String(o.price) : '' })),
    })),
    addons: (i.addons || []).map((a) => ({ key: key(), name: a.name, price: a.price ? String(a.price) : '' })),
    limitHours: !!(i.availableFrom && i.availableTo),
    availableFrom: i.availableFrom || '',
    availableTo: i.availableTo || '',
    status: i.status,
    isRecommended: i.isRecommended,
  };
}

type Errors = Record<string, string>;

const isNum = (s: string) => s.trim() !== '' && Number.isFinite(Number(s));

function validate(d: ItemDraft): Errors {
  const e: Errors = {};
  const name = d.name.trim();
  if (name.length < 2) e.name = 'Enter at least 2 characters';
  else if (name.length > 120) e.name = 'Keep it under 120 characters';
  if (d.description.trim().length > 2000) e.description = 'Keep it under 2000 characters';
  if (!isNum(d.price)) e.price = 'Enter a price';
  else if (Number(d.price) < 0) e.price = 'Price can’t be negative';
  if (d.discount.trim()) {
    const disc = Number(d.discount);
    if (!Number.isFinite(disc) || disc < 0) e.discount = 'Enter a valid discount';
    else if (d.discountType === 'percent' && disc > 100) e.discount = 'Discount can’t exceed 100%';
    else if (d.discountType === 'amount' && isNum(d.price) && disc > Number(d.price)) e.discount = 'Discount can’t exceed the price';
  }
  if (d.unit.trim().length > 30) e.unit = 'Keep it under 30 characters';
  if (d.brand.trim().length > 60) e.brand = 'Keep it under 60 characters';
  if (d.stock.trim() && !(Number.isInteger(Number(d.stock)) && Number(d.stock) >= 0)) e.stock = 'Use a whole number (0 or more)';
  if (d.maxOrderQty.trim() && !(Number.isInteger(Number(d.maxOrderQty)) && Number(d.maxOrderQty) >= 1)) e.maxOrderQty = 'Use a whole number (1 or more)';
  if (d.images.length > 8) e.images = 'Up to 8 gallery images';
  d.variations.forEach((v, i) => {
    const n = v.name.trim();
    if (!n) e[`v${i}.name`] = 'Name this group';
    else if (n.length > 40) e[`v${i}.name`] = 'Max 40 characters';
    else if (d.variations.some((o, j) => j < i && o.name.trim().toLowerCase() === n.toLowerCase())) e[`v${i}.name`] = 'Group names must be unique';
    if (!v.options.length) e[`v${i}.options`] = 'Add at least one option';
    v.options.forEach((o, j) => {
      const l = o.label.trim();
      if (!l) e[`v${i}.o${j}.label`] = 'Required';
      else if (l.length > 40) e[`v${i}.o${j}.label`] = 'Max 40 characters';
      if (o.price.trim() && !(isNum(o.price) && Number(o.price) >= 0)) e[`v${i}.o${j}.price`] = 'Invalid';
    });
  });
  d.addons.forEach((a, i) => {
    const n = a.name.trim();
    if (!n) e[`a${i}.name`] = 'Required';
    else if (n.length > 60) e[`a${i}.name`] = 'Max 60 characters';
    if (a.price.trim() && !(isNum(a.price) && Number(a.price) >= 0)) e[`a${i}.price`] = 'Invalid';
  });
  if (d.limitHours) {
    if (!d.availableFrom) e.availableFrom = 'Pick a start time';
    if (!d.availableTo) e.availableTo = 'Pick an end time';
    if (d.availableFrom && d.availableFrom === d.availableTo) e.availableTo = 'Must differ from the start time';
  }
  return e;
}

/** Builds the body for POST/PUT /vendor/items exactly as itemSchema expects. */
function toPayload(d: ItemDraft, moduleType: string) {
  const intOrNull = (s: string) => (s.trim() === '' ? null : Number(s));
  return {
    name: d.name.trim(),
    description: d.description.trim() || null,
    categoryId: d.categoryId ? Number(d.categoryId) : null,
    image: d.image || null,
    images: d.images.slice(0, 8),
    price: Number(d.price),
    discount: d.discount.trim() ? Number(d.discount) : 0,
    discountType: d.discountType,
    unit: d.unit.trim() || null,
    stock: intOrNull(d.stock),
    maxOrderQty: intOrNull(d.maxOrderQty),
    brand: d.brand.trim() || null,
    ...(moduleType === 'food' ? { veg: d.veg } : {}),
    ...(moduleType === 'pharmacy' ? { requiresPrescription: d.requiresPrescription } : {}),
    variations: d.variations.map((v) => ({
      name: v.name.trim(),
      type: v.type,
      required: v.required,
      options: v.options.map((o) => ({ label: o.label.trim(), price: o.price.trim() ? Number(o.price) : 0 })),
    })),
    addons: d.addons.map((a) => ({ name: a.name.trim(), price: a.price.trim() ? Number(a.price) : 0 })),
    ...(moduleType === 'food'
      ? { availableFrom: d.limitHours ? d.availableFrom : null, availableTo: d.limitHours ? d.availableTo : null }
      : {}),
    status: d.status,
    isRecommended: d.isRecommended,
  };
}

// ---------------------------------------------------------------- page

export default function ItemFormPage() {
  const { id } = useParams();
  const itemId = id ? Number(id) : null;
  const isEdit = itemId !== null;
  const q = useQuery({
    queryKey: ['vendor', 'item', itemId],
    queryFn: () => api.get<Item>(`/vendor/items/${itemId}`),
    enabled: isEdit && Number.isInteger(itemId) && itemId! > 0,
  });
  const back = (
    <LinkButton to="/vendor/items" variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} className="-ml-2">
      Items
    </LinkButton>
  );

  if (isEdit && (!Number.isInteger(itemId) || itemId! <= 0 || (q.isError && !q.data))) {
    const notFound = !Number.isInteger(itemId) || (q.error instanceof ApiError && q.error.status === 404);
    return (
      <div>
        <PageHeader title="Edit item" back={back} />
        <Card>
          {notFound ? (
            <EmptyState icon={<PackageSearch />} title="Item not found" description="It may have been deleted." action={<LinkButton to="/vendor/items">Back to items</LinkButton>} />
          ) : (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          )}
        </Card>
      </div>
    );
  }
  if (isEdit && !q.data) {
    return (
      <div>
        <PageHeader title="Edit item" back={back} />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Skeleton className="h-80 w-full rounded-2xl" />
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  return <ItemForm key={itemId ?? 'new'} item={q.data} back={back} />;
}

function ItemForm({ item, back }: { item?: Item; back: ReactNode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const mod = useStoreModule();
  const cats = useVendorCategories();
  const initial = useMemo(() => (item ? draftFromItem(item) : EMPTY_DRAFT()), [item]);
  const [d, setD] = useState<ItemDraft>(initial);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const leaving = useRef(false);
  const errors = useMemo(() => validate(d), [d]);
  const err = (k: string) => (touched ? errors[k] : undefined);
  const set = <K extends keyof ItemDraft>(k: K, v: ItemDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(initial), [d, initial]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ title: 'Discard your changes?', message: 'You have unsaved changes to this item.', confirmText: 'Discard', cancelText: 'Keep editing', tone: 'danger' }).then((ok) =>
      ok ? blocker.proceed() : blocker.reset(),
    );
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const priceN = isNum(d.price) ? Number(d.price) : 0;
  const discN = isNum(d.discount) ? Number(d.discount) : 0;
  const final = Math.max(0, d.discountType === 'percent' ? priceN - (priceN * Math.min(discN, 100)) / 100 : priceN - Math.min(discN, priceN));

  const save = async () => {
    setTouched(true);
    const keys = Object.keys(errors);
    if (keys.length) {
      toast.error('Please fix the highlighted fields');
      requestAnimationFrame(() => document.querySelector('[data-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    setSaving(true);
    try {
      const body = toPayload(d, mod.type);
      const saved = item ? await api.put<Item>(`/vendor/items/${item.id}`, body) : await api.post<Item>('/vendor/items', body);
      qc.setQueryData(['vendor', 'item', saved.id], saved);
      qc.invalidateQueries({ queryKey: ['vendor', 'items'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'categories'] });
      toast.success(item ? 'Changes saved' : `“${saved.name}” added to your catalog`);
      leaving.current = true;
      navigate('/vendor/items');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!item) return;
    const ok = await confirm({ title: `Delete “${item.name}”?`, message: 'This can’t be undone. Past orders keep their details.', confirmText: 'Delete item', tone: 'danger' });
    if (!ok) return;
    try {
      await api.del(`/vendor/items/${item.id}`);
      qc.invalidateQueries({ queryKey: ['vendor', 'items'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'categories'] });
      toast.success('Item deleted');
      leaving.current = true;
      navigate('/vendor/items');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const isFood = mod.type === 'food';
  const isPharmacy = mod.type === 'pharmacy';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <PageHeader
        back={back}
        title={item ? 'Edit item' : 'Add new item'}
        subtitle={item ? item.name : 'Fill in the details customers will see in your store.'}
        actions={
          <div className="hidden items-center gap-2 sm:flex">
            {item && (
              <Button variant="danger-soft" leftIcon={<Trash2 className="h-4 w-4" />} onClick={remove}>
                Delete
              </Button>
            )}
            <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />}>
              {item ? 'Save changes' : 'Add item'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Basic information" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Item name" required error={err('name')} className="sm:col-span-2">
                <Input value={d.name} onChange={(e) => set('name', e.target.value)} placeholder={isFood ? 'e.g. Margherita Pizza' : 'e.g. Organic Bananas'} maxLength={120} invalid={!!err('name')} data-invalid={!!err('name')} />
              </Field>
              <Field label="Description" error={err('description')} hint={`${d.description.length}/2000`} className="sm:col-span-2">
                <Textarea
                  value={d.description}
                  onChange={(e) => set('description', e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Ingredients, size, what makes it special…"
                  invalid={!!err('description')}
                />
              </Field>
              <Field label="Category" hint={cats.isError ? 'Couldn’t load categories' : undefined}>
                <Select value={d.categoryId} onChange={(e) => set('categoryId', e.target.value)} placeholder="No category" options={categoryOptions(cats.data)} />
              </Field>
              <Field label="Brand" error={err('brand')}>
                <Input value={d.brand} onChange={(e) => set('brand', e.target.value)} placeholder="Optional" maxLength={60} invalid={!!err('brand')} data-invalid={!!err('brand')} />
              </Field>
              <Field label="Unit" error={err('unit')} hint="Shown next to the price, e.g. kg, pack, 500 ml">
                <Input value={d.unit} onChange={(e) => set('unit', e.target.value)} list="vendor-unit-options" placeholder={isFood ? 'e.g. plate' : 'e.g. kg'} maxLength={30} invalid={!!err('unit')} data-invalid={!!err('unit')} />
                <datalist id="vendor-unit-options">
                  {['pc', 'kg', 'g', 'lb', 'L', 'ml', 'pack', 'box', 'dozen', 'bottle', 'plate', 'serving', 'strip', 'tablet'].map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Pricing" subtitle="Discounts show the original price struck through." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Price" required error={err('price')}>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={d.price}
                  onChange={(e) => set('price', e.target.value)}
                  icon={<span className="text-sm font-semibold">{currencySymbol()}</span>}
                  placeholder="0.00"
                  invalid={!!err('price')}
                  data-invalid={!!err('price')}
                />
              </Field>
              <Field label="Discount" error={err('discount')}>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={d.discount}
                  onChange={(e) => set('discount', e.target.value)}
                  placeholder="0"
                  suffix={d.discountType === 'percent' ? '%' : currencySymbol()}
                  invalid={!!err('discount')}
                  data-invalid={!!err('discount')}
                />
              </Field>
              <Field label="Discount type">
                <SegmentedControl
                  className="h-11 w-full"
                  value={d.discountType}
                  onChange={(v) => set('discountType', v)}
                  options={[
                    { value: 'percent', label: 'Percent' },
                    { value: 'amount', label: 'Amount' },
                  ]}
                />
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
              <span className="text-muted">Customers pay</span>
              <span className="flex items-baseline gap-2">
                <span className="text-lg font-bold text-ink">{money(final)}</span>
                {final < priceN && <span className="text-xs text-muted line-through">{money(priceN)}</span>}
                {d.variations.length > 0 && <span className="text-xs text-muted">+ chosen options</span>}
              </span>
            </div>
          </Card>

          <VariationsEditor value={d.variations} onChange={(v) => set('variations', v)} errors={touched ? errors : {}} />
          <AddonsEditor value={d.addons} onChange={(v) => set('addons', v)} errors={touched ? errors : {}} />
        </div>

        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Images" subtitle="Square photos look best." />
            <Field label="Main image">
              <ImageUpload value={d.image} onChange={(url) => set('image', url)} label="Upload main image" />
            </Field>
            <div className="mt-4">
              <p className="mb-1.5 flex items-center justify-between text-[13px] font-semibold text-slate-700">
                Gallery <span className="text-xs font-normal text-muted">{d.images.length}/8</span>
              </p>
              <div className="grid grid-cols-4 gap-2">
                {d.images.map((src, i) => (
                  <ImageUpload
                    key={`${src}-${i}`}
                    value={src}
                    onChange={(url) => set('images', url ? d.images.map((x, j) => (j === i ? url : x)) : d.images.filter((_, j) => j !== i))}
                    label=""
                  />
                ))}
                {d.images.length < 8 && <ImageUpload value={null} onChange={(url) => url && set('images', [...d.images, url])} label="Add" />}
              </div>
              {err('images') && <p className="mt-1.5 text-xs font-medium text-rose-600">{err('images')}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Inventory" />
            <div className="space-y-4">
              <Field label="Stock" error={err('stock')} hint="Leave empty for unlimited stock">
                <Input type="number" inputMode="numeric" min={0} value={d.stock} onChange={(e) => set('stock', e.target.value)} placeholder="∞ Unlimited" invalid={!!err('stock')} data-invalid={!!err('stock')} />
              </Field>
              <Field label="Max quantity per order" error={err('maxOrderQty')} hint="Leave empty for no limit">
                <Input type="number" inputMode="numeric" min={1} value={d.maxOrderQty} onChange={(e) => set('maxOrderQty', e.target.value)} placeholder="No limit" invalid={!!err('maxOrderQty')} data-invalid={!!err('maxOrderQty')} />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Visibility" />
            <div className="space-y-4">
              <ToggleRow title="Active" description="Customers can see and order this item" checked={d.status} onChange={(v) => set('status', v)} />
              <ToggleRow title="Recommended" description="Highlight it in your store’s recommended section" checked={d.isRecommended} onChange={(v) => set('isRecommended', v)} />
              {isFood && <ToggleRow title="Vegetarian" description="Shows a veg mark on the item" checked={d.veg} onChange={(v) => set('veg', v)} />}
              {isPharmacy && (
                <ToggleRow title="Requires prescription" description="Customers must upload a prescription at checkout" checked={d.requiresPrescription} onChange={(v) => set('requiresPrescription', v)} />
              )}
            </div>
            {isFood && (
              <div className="mt-5 border-t border-line pt-4">
                <ToggleRow
                  title="Limit serving hours"
                  description="E.g. a breakfast item served 07:00–11:00"
                  checked={d.limitHours}
                  onChange={(v) => setD((p) => ({ ...p, limitHours: v, availableFrom: v ? p.availableFrom || '08:00' : '', availableTo: v ? p.availableTo || '22:00' : '' }))}
                />
                {d.limitHours && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field label="From" error={err('availableFrom')}>
                      <Input type="time" value={d.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} icon={<Clock />} invalid={!!err('availableFrom')} data-invalid={!!err('availableFrom')} />
                    </Field>
                    <Field label="To" error={err('availableTo')}>
                      <Input type="time" value={d.availableTo} onChange={(e) => set('availableTo', e.target.value)} icon={<Clock />} invalid={!!err('availableTo')} data-invalid={!!err('availableTo')} />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* sticky action bar on phones */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex gap-2 border-t border-line bg-white/95 px-4 py-3 pb-safe backdrop-blur sm:hidden">
        {item && (
          <Button variant="danger-soft" size="icon" onClick={remove} aria-label="Delete item">
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button type="submit" full loading={saving} leftIcon={<Save className="h-4 w-4" />} className="flex-1">
          {item ? 'Save changes' : 'Add item'}
        </Button>
      </div>
      <div className="mt-6 hidden justify-end gap-2 sm:flex">
        <LinkButton to="/vendor/items" variant="ghost">
          Cancel
        </LinkButton>
        <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />}>
          {item ? 'Save changes' : 'Add item'}
        </Button>
      </div>
    </form>
  );
}

function ToggleRow({ title, description, checked, onChange }: { title: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-muted">{description}</p>
      </div>
      <Switch checked={checked} onChange={onChange} />
    </div>
  );
}

// ---------------------------------------------------------------- variations & add-ons

function PriceInput({ value, onChange, invalid, placeholder = '0.00' }: { value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string }) {
  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      step="0.01"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      icon={<span className="text-xs font-semibold">+{currencySymbol()}</span>}
      invalid={invalid}
      data-invalid={!!invalid}
    />
  );
}

function VariationsEditor({ value, onChange, errors }: { value: VariationDraft[]; onChange: (v: VariationDraft[]) => void; errors: Errors }) {
  const update = (i: number, patch: Partial<VariationDraft>) => onChange(value.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const addGroup = () =>
    onChange([...value, { key: key(), name: '', type: 'single', required: true, options: [{ key: key(), label: '', price: '' }, { key: key(), label: '', price: '' }] }]);
  return (
    <Card>
      <CardHeader
        title="Variations"
        subtitle="Choices like size or crust. Option prices are added to the base price."
        action={
          value.length > 0 && (
            <Button variant="soft" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={addGroup}>
              Add group
            </Button>
          )
        }
      />
      {value.length === 0 ? (
        <button
          type="button"
          onClick={addGroup}
          className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-200 px-4 py-6 text-sm text-muted transition hover:border-brand-300 hover:bg-brand-50/40"
        >
          <Layers className="h-5 w-5 text-slate-400" />
          <span className="font-semibold text-ink">Add a variation group</span>
          <span className="text-xs">e.g. Size: Small / Medium / Large</span>
        </button>
      ) : (
        <div className="space-y-4">
          {value.map((v, i) => (
            <div key={v.key} className="rounded-2xl border border-line bg-slate-50/50 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <Field className="min-w-0 flex-1 basis-48" error={errors[`v${i}.name`]}>
                  <Input
                    value={v.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    placeholder="Group name, e.g. Size"
                    maxLength={40}
                    invalid={!!errors[`v${i}.name`]}
                    data-invalid={!!errors[`v${i}.name`]}
                    aria-label="Variation group name"
                  />
                </Field>
                <SegmentedControl
                  className="h-11"
                  value={v.type}
                  onChange={(t) => update(i, { type: t })}
                  options={[
                    { value: 'single', label: 'Pick one' },
                    { value: 'multi', label: 'Pick many' },
                  ]}
                />
                <Button variant="ghost" size="icon" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove group" className="text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Checkbox className="mt-3" checked={v.required} onChange={(r) => update(i, { required: r })} label="Required" description="Customers must choose before adding to cart" />
              <div className="mt-4 space-y-2">
                {v.options.map((o, j) => (
                  <div key={o.key} className="flex items-start gap-2">
                    <Field className="min-w-0 flex-1" error={errors[`v${i}.o${j}.label`]}>
                      <Input
                        value={o.label}
                        onChange={(e) => update(i, { options: v.options.map((x, k) => (k === j ? { ...x, label: e.target.value } : x)) })}
                        placeholder={`Option ${j + 1}`}
                        maxLength={40}
                        invalid={!!errors[`v${i}.o${j}.label`]}
                        data-invalid={!!errors[`v${i}.o${j}.label`]}
                        aria-label="Option label"
                      />
                    </Field>
                    <div className="w-28 shrink-0 sm:w-32">
                      <PriceInput
                        value={o.price}
                        onChange={(p) => update(i, { options: v.options.map((x, k) => (k === j ? { ...x, price: p } : x)) })}
                        invalid={!!errors[`v${i}.o${j}.price`]}
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={v.options.length <= 1}
                      onClick={() => update(i, { options: v.options.filter((_, k) => k !== j) })}
                      aria-label="Remove option"
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {errors[`v${i}.options`] && <p className="text-xs font-medium text-rose-600">{errors[`v${i}.options`]}</p>}
                <Button variant="link" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => update(i, { options: [...v.options, { key: key(), label: '', price: '' }] })}>
                  Add option
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function AddonsEditor({ value, onChange, errors }: { value: AddonDraft[]; onChange: (v: AddonDraft[]) => void; errors: Errors }) {
  const add = () => onChange([...value, { key: key(), name: '', price: '' }]);
  return (
    <Card>
      <CardHeader
        title="Add-ons"
        subtitle="Optional extras customers can add, like extra cheese."
        action={
          value.length > 0 && (
            <Button variant="soft" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={add}>
              Add
            </Button>
          )
        }
      />
      {value.length === 0 ? (
        <button
          type="button"
          onClick={add}
          className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-200 px-4 py-6 text-sm text-muted transition hover:border-brand-300 hover:bg-brand-50/40"
        >
          <ListPlus className="h-5 w-5 text-slate-400" />
          <span className="font-semibold text-ink">Add an add-on</span>
          <span className="text-xs">e.g. Extra cheese +{money(1.5)}</span>
        </button>
      ) : (
        <div className="space-y-2">
          {value.map((a, i) => (
            <div key={a.key} className="flex items-start gap-2">
              <Field className="min-w-0 flex-1" error={errors[`a${i}.name`]}>
                <Input
                  value={a.name}
                  onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  placeholder="Add-on name"
                  maxLength={60}
                  invalid={!!errors[`a${i}.name`]}
                  data-invalid={!!errors[`a${i}.name`]}
                  aria-label="Add-on name"
                />
              </Field>
              <div className="w-28 shrink-0 sm:w-32">
                <PriceInput value={a.price} onChange={(p) => onChange(value.map((x, j) => (j === i ? { ...x, price: p } : x)))} invalid={!!errors[`a${i}.price`]} />
              </div>
              <Button variant="ghost" size="icon" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove add-on" className="text-slate-400 hover:text-rose-600">
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
