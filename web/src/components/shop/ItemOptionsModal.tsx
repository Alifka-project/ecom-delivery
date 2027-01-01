import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { Item, Variation } from '@/lib/types';
import { useModuleById } from '@/hooks/useConfig';
import { computeUnit } from '@/store/cart';
import { useUI } from '@/store/ui';
import { Button, Img, Modal, QuantityStepper } from '@/components/ui';
import { addItemToCart, maxQtyFor } from './cartActions';
import { VegBadge } from './Cards';

/** Mounted once by the storefront layout; opens when any "+ Add" is pressed on an item with options. */
export function ItemOptionsHost() {
  const item = useUI((s) => s.optionsItem);
  const close = useUI((s) => s.closeOptions);
  if (!item) return null;
  return <ItemOptionsSheet key={item.id} item={item} onClose={close} />;
}

type Picked = Record<string, string[]>;

/** Selected variations/add-ons → cart payload and live price. */
export function useItemOptions(item: Item) {
  const [picked, setPicked] = useState<Picked>(() =>
    Object.fromEntries(item.variations.filter((v) => v.required && v.type === 'single' && v.options.length).map((v) => [v.name, [v.options[0].label]])),
  );
  const [addons, setAddons] = useState<string[]>([]);
  const variation = item.variations.flatMap((v) =>
    (picked[v.name] || []).flatMap((label) => {
      const o = v.options.find((x) => x.label === label);
      return o ? [{ name: v.name, option: o.label, price: Number(o.price) || 0 }] : [];
    }),
  );
  const addonList = item.addons.filter((a) => addons.includes(a.name));
  const unit = computeUnit(item, { variation, addons: addonList });
  const missing = item.variations.find((v) => v.required && !(picked[v.name] || []).length);
  const toggleOption = (v: Variation, label: string) =>
    setPicked((p) => {
      const cur = p[v.name] || [];
      if (v.type === 'single') return { ...p, [v.name]: cur[0] === label && !v.required ? [] : [label] };
      return { ...p, [v.name]: cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label] };
    });
  const toggleAddon = (name: string) => setAddons((a) => (a.includes(name) ? a.filter((x) => x !== name) : [...a, name]));
  return { picked, addons, variation, addonList, unit, missing, toggleOption, toggleAddon };
}

/** Variation groups + add-on checklist (shared by the sheet and the item page). */
export function ItemOptionsForm({ item, opts }: { item: Item; opts: ReturnType<typeof useItemOptions> }) {
  return (
    <div className="space-y-5">
      {item.variations.map((v) => (
        <fieldset key={v.name}>
          <legend className="mb-2 flex w-full items-center justify-between gap-2">
            <span className="text-sm font-bold text-ink">{v.name}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', v.required ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500')}>
              {v.required ? 'Required' : 'Optional'} · {v.type === 'single' ? 'Choose 1' : 'Choose any'}
            </span>
          </legend>
          <div className="space-y-1.5">
            {v.options.map((o) => {
              const active = (opts.picked[v.name] || []).includes(o.label);
              return (
                <button
                  key={o.label}
                  type="button"
                  onClick={() => opts.toggleOption(v, o.label)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition',
                    active ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/10' : 'border-line hover:border-slate-300',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center border-2 transition',
                      v.type === 'single' ? 'rounded-full' : 'rounded-md',
                      active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300',
                    )}
                  >
                    {active && (v.type === 'single' ? <span className="h-2 w-2 rounded-full bg-white" /> : <Check className="h-3 w-3" strokeWidth={3} />)}
                  </span>
                  <span className="flex-1 font-medium text-ink">{o.label}</span>
                  <span className="text-xs font-semibold text-muted">{o.price > 0 ? `+${money(o.price)}` : 'Free'}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {item.addons.length > 0 && (
        <fieldset>
          <legend className="mb-2 flex w-full items-center justify-between">
            <span className="text-sm font-bold text-ink">Add-ons</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Optional</span>
          </legend>
          <div className="space-y-1.5">
            {item.addons.map((a) => {
              const active = opts.addons.includes(a.name);
              return (
                <button
                  key={a.name}
                  type="button"
                  onClick={() => opts.toggleAddon(a.name)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition',
                    active ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/10' : 'border-line hover:border-slate-300',
                  )}
                >
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300')}>
                    {active && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className="flex-1 font-medium text-ink">{a.name}</span>
                  <span className="text-xs font-semibold text-muted">+{money(a.price)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

function ItemOptionsSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const module = useModuleById(item.moduleId);
  const opts = useItemOptions(item);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const each = opts.unit.unitPrice - opts.unit.unitDiscount;
  const submit = async () => {
    if (opts.missing) {
      toast.error(`Please choose ${opts.missing.name.toLowerCase()}`);
      return;
    }
    setBusy(true);
    const ok = await addItemToCart(item, { quantity: qty, variation: opts.variation, addons: opts.addonList });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      hideClose
      bodyClassName="!p-0"
      footer={
        <div className="flex w-full items-center gap-3">
          <QuantityStepper value={qty} min={1} max={maxQtyFor(item)} onChange={setQty} />
          <Button full size="lg" loading={busy} onClick={submit} className="flex-1 !justify-between">
            <span>Add to cart</span>
            <span>{money(each * qty)}</span>
          </Button>
        </div>
      }
    >
      <div className="relative">
        <Img src={item.image} alt={item.name} className="aspect-[16/9] w-full bg-slate-50" />
        <button onClick={onClose} className="absolute right-3 top-3 rounded-full bg-white/95 p-2 text-slate-600 shadow-soft hover:text-ink" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-5 px-5 pb-5 pt-4 sm:px-6">
        <div>
          <div className="flex items-start gap-2">
            {module?.type === 'food' && <VegBadge veg={item.veg} className="mt-1" />}
            <h2 className="text-lg font-bold leading-snug text-ink">{item.name}</h2>
          </div>
          {item.description && <p className="mt-1 text-sm leading-relaxed text-muted">{item.description}</p>}
          <p className="mt-2 text-sm">
            <span className="font-bold text-ink">{money(each)}</span>
            {opts.unit.unitDiscount > 0 && <span className="ml-2 text-xs text-muted line-through">{money(opts.unit.unitPrice)}</span>}
          </p>
        </div>
        <ItemOptionsForm item={item} opts={opts} />
      </div>
    </Modal>
  );
}
