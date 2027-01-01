import { useMemo, useState, type ReactNode } from 'react';
import { Marker, Polyline } from 'react-leaflet';
import { Briefcase, Check, ChevronRight, House, Map as MapIcon, MapPin, MapPinPlus, Package, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { Address, LatLngTuple, ParcelCategory, PublicSettings } from '@/lib/types';
import type { DeliveryLocation } from '@/store/geo';
import { FitBounds, InvalidateSize, MapView, mapIcons } from '@/components/map/MapView';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button, Chip, Field, Img, Input, Modal } from '@/components/ui';

export interface ParcelPoint {
  lat: number;
  lng: number;
  address: string;
  zoneId: number | null;
  zoneName?: string;
  /** Saved address the point came from. */
  addressId?: number;
  label?: string;
}

export const pointFromAddress = (a: Address): ParcelPoint => ({
  lat: a.lat,
  lng: a.lng,
  address: a.address,
  zoneId: a.zoneId,
  zoneName: a.zone?.name,
  addressId: a.id,
  label: a.label,
});

export const pointFromLocation = (l: DeliveryLocation): ParcelPoint => ({
  lat: l.lat,
  lng: l.lng,
  address: l.address,
  zoneId: l.zoneId,
  zoneName: l.zoneName,
  addressId: l.addressId,
  label: l.label && l.label !== 'Pinned location' ? l.label : undefined,
});

/** Numbered section of the booking form. */
export function StepCard({
  id,
  n,
  title,
  subtitle,
  done,
  aside,
  children,
}: {
  id: string;
  n: number;
  title: ReactNode;
  subtitle?: ReactNode;
  done?: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition',
            done ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600',
          )}
        >
          {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-base font-bold leading-tight text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {aside && <div className="shrink-0 pt-0.5">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1.5 text-xs font-medium text-rose-600">{children}</p>;
}

/** Selectable parcel-type cards. */
export function CategoryGrid({
  categories,
  value,
  onChange,
  settings,
}: {
  categories: ParcelCategory[];
  value: number | null;
  onChange: (id: number) => void;
  settings: Pick<PublicSettings, 'parcelMinCharge' | 'parcelPerKmCharge'>;
}) {
  return (
    <div role="radiogroup" aria-label="Parcel type" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {categories.map((c) => {
        const active = c.id === value;
        const min = c.minCharge ?? settings.parcelMinCharge;
        const perKm = c.perKmCharge ?? settings.parcelPerKmCharge;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(c.id)}
            className={cn(
              'relative flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border bg-white p-3 text-left transition sm:p-3.5',
              active ? 'border-brand-500 bg-brand-50/30 ring-4 ring-brand-500/10' : 'border-line hover:border-slate-300',
            )}
          >
            <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-slate-50">
              {c.image ? <Img src={c.image} alt="" fit="contain" className="h-10 w-10" /> : <Package className="h-6 w-6 text-slate-400" />}
            </span>
            <span className="block min-w-0">
              <span className="block text-sm font-semibold leading-snug text-ink">{c.name}</span>
              {c.description && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{c.description}</span>}
            </span>
            <span className="mt-auto text-[11px] font-semibold text-brand-700">
              From {money(min)} · {money(perKm)}/km
            </span>
            {active && (
              <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const labelIcon = (label: string) => {
  const l = label.toLowerCase();
  if (l === 'home') return <House className="h-3.5 w-3.5" />;
  if (l === 'office' || l === 'work') return <Briefcase className="h-3.5 w-3.5" />;
  return <MapPin className="h-3.5 w-3.5" />;
};

/** Quick picks from the address book, plus "Pick on map". */
export function SavedAddressChips({ addresses, activeId, onSelect, onMap }: { addresses: Address[]; activeId?: number; onSelect: (a: Address) => void; onMap: () => void }) {
  return (
    <div className="no-scrollbar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
      {addresses.map((a) => (
        <Chip key={a.id} active={activeId === a.id} onClick={() => onSelect(a)} icon={labelIcon(a.label)}>
          {a.label}
        </Chip>
      ))}
      <Chip onClick={onMap} icon={<MapIcon className="h-3.5 w-3.5" />}>
        Pick on map
      </Chip>
    </div>
  );
}

/** Shows the chosen point (or a call to action) and opens the map picker. */
export function PointField({
  id,
  point,
  placeholder,
  requireZone,
  error,
  onPick,
}: {
  id: string;
  point: ParcelPoint | null;
  placeholder: string;
  requireZone?: boolean;
  error?: string;
  onPick: () => void;
}) {
  if (!point) {
    return (
      <div>
        <button
          id={id}
          type="button"
          onClick={onPick}
          className={cn(
            'flex w-full items-center gap-3 rounded-2xl border-2 border-dashed p-3.5 text-left transition',
            error ? 'border-rose-300 bg-rose-50/50' : 'border-slate-300 hover:border-brand-400 hover:bg-brand-50/40',
          )}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <MapPinPlus className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">{placeholder}</span>
            <span className="block text-xs text-muted">Search an address, use GPS or drag the map</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
        <FieldError>{error}</FieldError>
      </div>
    );
  }
  const outside = requireZone && !point.zoneId;
  return (
    <div>
      <div id={id} className={cn('flex items-start gap-3 rounded-2xl border p-3.5', outside ? 'border-amber-200 bg-amber-50' : 'border-line bg-slate-50/60')}>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', outside ? 'bg-amber-100 text-amber-700' : 'bg-brand-50 text-brand-700')}>
          {outside ? <TriangleAlert className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          {point.label && <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{point.label}</p>}
          <p className="break-words text-sm font-semibold leading-snug text-ink">{point.address}</p>
          <p className={cn('mt-0.5 text-xs', outside ? 'font-medium text-amber-800' : 'text-muted')}>
            {outside ? 'Outside our service area — the pickup must be inside a delivery zone.' : point.zoneName ? `${point.zoneName} zone` : 'Pinned on the map'}
          </p>
        </div>
        <Button variant="outline" size="xs" onClick={onPick}>
          Change
        </Button>
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
}

/** Map modal to drop the pin for a pickup / drop-off point. */
export function PointPickerModal({
  title,
  description,
  initial,
  autoLocate,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  initial: ParcelPoint | null;
  autoLocate?: boolean;
  onClose: () => void;
  onConfirm: (p: ParcelPoint) => void;
}) {
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [text, setText] = useState(initial?.address ?? '');
  const [touched, setTouched] = useState(false);
  const start = useMemo(() => (initial ? { lat: initial.lat, lng: initial.lng } : null), [initial]);

  const onPick = (p: PickedLocation) => {
    setPicked(p);
    // Keep the saved wording while the pin hasn't moved; otherwise follow the map unless the user typed.
    const unmoved = initial && Math.abs(p.lat - initial.lat) < 1e-5 && Math.abs(p.lng - initial.lng) < 1e-5;
    if (!touched && !unmoved && p.address) setText(p.address);
  };

  const confirm = () => {
    if (!picked) return;
    const unmoved = initial && Math.abs(picked.lat - initial.lat) < 1e-5 && Math.abs(picked.lng - initial.lng) < 1e-5;
    onConfirm({
      lat: picked.lat,
      lng: picked.lng,
      address: (text.trim() || picked.address || `${picked.lat.toFixed(5)}, ${picked.lng.toFixed(5)}`).slice(0, 300),
      zoneId: picked.zone?.id ?? null,
      zoneName: picked.zone?.name,
      ...(unmoved && initial?.addressId ? { addressId: initial.addressId, label: initial.label } : {}),
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={!picked}>
            Confirm location
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <LocationPicker value={start} onChange={onPick} mapClassName="h-60! sm:h-72!" autoLocate={autoLocate && !start} />
        <Field label="Street address" hint="Adjust it if the map's suggestion isn't quite right">
          <Input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTouched(true);
            }}
            placeholder="Street and building number"
            maxLength={300}
          />
        </Field>
      </div>
    </Modal>
  );
}

/** Static preview of the trip: pickup and drop-off pins joined by a dashed line. */
export function RouteMap({ from, to, className }: { from: ParcelPoint; to: ParcelPoint; className?: string }) {
  const a: LatLngTuple = [from.lat, from.lng];
  const b: LatLngTuple = [to.lat, to.lng];
  const icons = useMemo(() => ({ pickup: mapIcons.store('📦', '#0f172a'), drop: mapIcons.home('📍', '#059669') }), []);
  return (
    <MapView center={a} zoom={13} scrollWheelZoom={false} zoomControl={false} className={className}>
      <InvalidateSize />
      <FitBounds points={[a, b]} padding={40} maxZoom={15} />
      <Polyline positions={[a, b]} pathOptions={{ color: '#059669', weight: 3, opacity: 0.9, dashArray: '6 8' }} />
      <Marker position={a} icon={icons.pickup} />
      <Marker position={b} icon={icons.drop} />
    </MapView>
  );
}
