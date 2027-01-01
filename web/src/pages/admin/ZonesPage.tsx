import { useState, type FormEvent } from 'react';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Polygon, Tooltip } from 'react-leaflet';
import { ArrowLeft, Banknote, Bike, CreditCard, Map as MapIcon, Pencil, Plus, Store, Trash2, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural } from '@/lib/format';
import type { LatLngTuple } from '@/lib/types';
import { Badge, Button, Card, CardHeader, confirm, EmptyState, ErrorState, Field, Input, PageHeader, PageLoader, Skeleton } from '@/components/ui';
import { FitBounds, MapView } from '@/components/map/MapView';
import { polygonSelfIntersects, ZoneEditor } from '@/components/map/ZoneEditor';
import { adminKeys, numOrNull, refreshConfig, str, toNum, useAdminZones, useUrlState } from './catalog/hooks';
import type { AdminZone } from './catalog/types';
import { AsyncSwitch, MiniStat, MoneyInput, NumberInput, SwitchRow } from './catalog/ui';

export default function ZonesPage() {
  const [{ edit }, setUrl] = useUrlState({ edit: '' });
  const zonesQ = useAdminZones();

  if (edit) {
    if (edit !== 'new' && zonesQ.isLoading) return <PageLoader />;
    const zone = edit === 'new' ? null : (zonesQ.data?.find((z) => String(z.id) === edit) ?? null);
    if (edit !== 'new' && !zone) {
      return (
        <>
          <PageHeader title="Zone not found" back={<BackButton onClick={() => setUrl({ edit: '' })} />} />
          <Card>
            {zonesQ.isError ? (
              <ErrorState error={zonesQ.error} onRetry={() => zonesQ.refetch()} />
            ) : (
              <EmptyState icon={<MapIcon />} title="This zone doesn't exist" description="It may have been deleted." />
            )}
          </Card>
        </>
      );
    }
    return <ZoneForm key={edit} zone={zone} zones={zonesQ.data || []} onDone={() => setUrl({ edit: '' })} />;
  }
  return <ZoneList zonesQ={zonesQ} onEdit={(id) => setUrl({ edit: id }, { push: true })} />;
}

const BackButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="link" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={onClick}>
    All zones
  </Button>
);

/** Same formula as the server (lib/pricing.ts deliveryChargeFor). */
function feeFor(km: number, z: { min: number; perKm: number; max: number | null; surge: number }) {
  let fee = Math.max(z.min, km * z.perKm);
  if (z.max && z.max > 0) fee = Math.min(fee, z.max);
  if (z.surge > 0) fee *= 1 + z.surge / 100;
  return Math.round(fee * 100) / 100;
}

// ---------------------------------------------------------------- list + overview map

function ZoneList({ zonesQ, onEdit }: { zonesQ: UseQueryResult<AdminZone[]>; onEdit: (id: string) => void }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);
  const zones = zonesQ.data || [];
  const selectedZone = zones.find((z) => z.id === selected);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: adminKeys.zones }), refreshConfig(qc)]);

  const toggle = async (z: AdminZone, status: boolean) => {
    if (
      !status &&
      !(await confirm({
        title: `Disable ${z.name}?`,
        message: `Customers in this area won't be able to order, and its ${plural(z.counts.stores, 'store')} stop receiving orders until you enable it again.`,
        confirmText: 'Disable zone',
        tone: 'danger',
      }))
    )
      return;
    await api.put(`/admin/zones/${z.id}`, { status });
    await refresh();
    toast.success(status ? `${z.name} is open for orders` : `${z.name} is disabled`);
  };

  const remove = async (z: AdminZone) => {
    if (z.counts.stores || z.counts.drivers) {
      const disable = await confirm({
        title: `${z.name} is in use`,
        message: `It has ${plural(z.counts.stores, 'store')} and ${plural(z.counts.drivers, 'rider')}, so it can't be deleted. You can disable it instead.`,
        confirmText: z.status ? 'Disable zone' : 'OK',
      });
      if (disable && z.status) {
        try {
          await api.put(`/admin/zones/${z.id}`, { status: false });
          await refresh();
          toast.success(`${z.name} is disabled`);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      }
      return;
    }
    if (!(await confirm({ title: `Delete ${z.name}?`, message: 'The zone boundary and its delivery charges will be removed. This cannot be undone.', confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/zones/${z.id}`);
      await refresh();
      if (selected === z.id) setSelected(null);
      toast.success('Zone deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Delivery zones"
        subtitle="The areas you deliver to. Stores and riders belong to a zone, and each zone has its own delivery charges."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => onEdit('new')}>
            Add zone
          </Button>
        }
      />
      {zonesQ.isLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-2xl lg:h-[520px]" />
        </div>
      ) : zonesQ.isError ? (
        <Card>
          <ErrorState error={zonesQ.error} onRetry={() => zonesQ.refetch()} />
        </Card>
      ) : !zones.length ? (
        <Card>
          <EmptyState
            icon={<MapIcon />}
            title="No delivery zones yet"
            description="Draw the first area you deliver to. Stores can only be created inside a zone."
            action={
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => onEdit('new')}>
                Draw a zone
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="order-2 space-y-3 lg:order-1">
            {zones.map((z) => (
              <div
                key={z.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelected(z.id === selected ? null : z.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelected(z.id)}
                className={cn(
                  'rounded-2xl border bg-white p-4 shadow-soft transition hover:border-slate-300',
                  z.id === selected ? 'border-brand-400 ring-4 ring-brand-500/10' : 'border-line',
                  !z.status && 'bg-slate-50/80',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold text-ink">{z.name}</h3>
                      {!z.status && <Badge tone="gray">Disabled</Badge>}
                      {z.surgePercent > 0 && (
                        <Badge tone="amber">
                          <Zap className="h-3 w-3" /> Surge +{z.surgePercent}%
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Min {money(z.minDeliveryCharge)} · {money(z.perKmCharge)}/km · {z.maxDeliveryCharge ? `max ${money(z.maxDeliveryCharge)}` : 'no cap'}
                    </p>
                  </div>
                  <AsyncSwitch checked={z.status} onChange={(v) => toggle(z, v)} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Store className="h-3.5 w-3.5 text-slate-400" /> {plural(z.counts.stores, 'store')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Bike className="h-3.5 w-3.5 text-slate-400" /> {plural(z.counts.drivers, 'rider')}
                  </span>
                  <span className={cn('inline-flex items-center gap-1.5', !z.cod && 'text-slate-400 line-through')}>
                    <Banknote className="h-3.5 w-3.5" /> Cash
                  </span>
                  <span className={cn('inline-flex items-center gap-1.5', !z.digitalPayment && 'text-slate-400 line-through')}>
                    <CreditCard className="h-3.5 w-3.5" /> Online
                  </span>
                  <span className="text-slate-400">{num(z.polygon.length)} points</span>
                </div>
                <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-3" onClick={(e) => e.stopPropagation()}>
                  <Button variant="ghost" size="xs" className="text-rose-600 hover:bg-rose-50" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => remove(z)}>
                    Delete
                  </Button>
                  <Button variant="outline" size="xs" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => onEdit(String(z.id))}>
                    Edit zone
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="order-1 lg:order-2">
            <Card padded={false} className="overflow-hidden lg:sticky lg:top-20">
              <MapView center={zones[0].center} zoom={11} className="h-72 rounded-none sm:h-96 lg:h-[560px]">
                <FitBounds points={selectedZone ? selectedZone.polygon : zones.flatMap((z) => z.polygon)} padding={32} />
                {zones.map((z) => (
                  <Polygon
                    key={z.id}
                    positions={z.polygon}
                    eventHandlers={{ click: () => setSelected(z.id) }}
                    pathOptions={{
                      color: z.status ? '#059669' : '#64748b',
                      weight: z.id === selected ? 3 : 1.5,
                      opacity: z.id === selected || selected === null ? 0.9 : 0.45,
                      fillColor: z.status ? '#10b981' : '#94a3b8',
                      fillOpacity: z.id === selected ? 0.22 : 0.08,
                      dashArray: z.status ? undefined : '6 6',
                    }}
                  >
                    <Tooltip sticky direction="top" opacity={0.95}>
                      <span className="font-semibold">{z.name}</span>
                      {!z.status && ' (disabled)'}
                    </Tooltip>
                  </Polygon>
                ))}
              </MapView>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm border border-brand-600 bg-brand-500/20" /> Active
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm border border-dashed border-slate-500 bg-slate-400/20" /> Disabled
                </span>
                <span className="ml-auto">{selectedZone ? `Showing ${selectedZone.name}` : 'Tap a zone to focus it'}</span>
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- create / edit

function ZoneForm({ zone, zones, onDone }: { zone: AdminZone | null; zones: AdminZone[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [polygon, setPolygon] = useState<LatLngTuple[]>(zone?.polygon || []);
  const [form, setForm] = useState({
    name: zone?.name || '',
    status: zone?.status ?? true,
    minDeliveryCharge: str(zone?.minDeliveryCharge ?? 2),
    perKmCharge: str(zone?.perKmCharge ?? 0.8),
    maxDeliveryCharge: str(zone?.maxDeliveryCharge),
    surgePercent: str(zone?.surgePercent ?? 0),
    surgeMessage: zone?.surgeMessage || '',
    cod: zone?.cod ?? true,
    digitalPayment: zone?.digitalPayment ?? true,
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const min = numOrNull(form.minDeliveryCharge);
  const perKm = numOrNull(form.perKmCharge);
  const max = numOrNull(form.maxDeliveryCharge);
  const surge = numOrNull(form.surgePercent) ?? 0;
  const crossing = polygonSelfIntersects(polygon);
  const errors = {
    name: form.name.trim().length < 2 ? 'Give the zone a name (at least 2 characters)' : undefined,
    polygon: polygon.length < 3 ? 'Draw at least 3 points on the map' : crossing ? 'The boundary crosses itself — drag the points to untangle it' : undefined,
    min: min === null || min < 0 ? 'Enter 0 or more' : undefined,
    perKm: perKm === null || perKm < 0 ? 'Enter 0 or more' : undefined,
    max: max !== null && (max < 0 || (min !== null && max > 0 && max < min)) ? 'Must be at least the minimum charge' : undefined,
    surge: surge < 0 || surge > 300 ? 'Between 0 and 300%' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) {
      toast.error(errors.polygon || 'Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      const body = {
        name: form.name.trim(),
        polygon,
        status: form.status,
        minDeliveryCharge: toNum(form.minDeliveryCharge),
        perKmCharge: toNum(form.perKmCharge),
        maxDeliveryCharge: max && max > 0 ? max : null,
        surgePercent: surge,
        surgeMessage: form.surgeMessage.trim() || null,
        cod: form.cod,
        digitalPayment: form.digitalPayment,
      };
      if (zone) await api.put(`/admin/zones/${zone.id}`, body);
      else await api.post('/admin/zones', body);
      await Promise.all([qc.invalidateQueries({ queryKey: adminKeys.zones }), refreshConfig(qc)]);
      toast.success(zone ? 'Zone saved' : `${body.name} created`);
      onDone();
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!zone) return;
    if (zone.counts.stores || zone.counts.drivers) {
      toast.error(`This zone has ${plural(zone.counts.stores, 'store')} and ${plural(zone.counts.drivers, 'rider')}. Disable it instead of deleting.`);
      return;
    }
    if (!(await confirm({ title: `Delete ${zone.name}?`, message: 'This cannot be undone.', confirmText: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/admin/zones/${zone.id}`);
      await Promise.all([qc.invalidateQueries({ queryKey: adminKeys.zones }), refreshConfig(qc)]);
      toast.success('Zone deleted');
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const pricing = { min: min ?? 0, perKm: perKm ?? 0, max, surge };

  return (
    <>
      <PageHeader
        back={<BackButton onClick={onDone} />}
        title={zone ? `Edit ${zone.name}` : 'New delivery zone'}
        subtitle="Draw the boundary on the map, then set how delivery is charged inside it."
        actions={
          zone && (
            <Button variant="danger-soft" leftIcon={<Trash2 className="h-4 w-4" />} onClick={remove}>
              Delete zone
            </Button>
          )
        }
      />
      <form onSubmit={submit} className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="min-w-0">
          <CardHeader title="Boundary" subtitle={zone ? `${plural(zone.counts.stores, 'store')} and ${plural(zone.counts.drivers, 'rider')} use this zone.` : 'Outline the neighbourhoods you deliver to.'} />
          <ZoneEditor value={polygon} onChange={setPolygon} others={zones.filter((z) => z.id !== zone?.id)} mapClassName="h-[360px] sm:h-[480px] xl:h-[560px]" />
          {err('polygon') && <p className="mt-2 text-xs font-medium text-rose-600">{err('polygon')}</p>}
        </Card>

        <div className="min-w-0 space-y-4">
          <Card className="space-y-4">
            <Field label="Zone name" required error={err('name')}>
              <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={60} placeholder="e.g. Downtown" />
            </Field>
            <SwitchRow label="Accepting orders" description="Turn off to pause ordering in this area" checked={form.status} onChange={(v) => set('status', v)} />
          </Card>

          <Card className="space-y-4">
            <CardHeader title="Delivery charges" subtitle="Charge per km, never below the minimum and never above the cap." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-2">
              <Field label="Minimum charge" required error={err('min')}>
                <MoneyInput value={form.minDeliveryCharge} onChange={(e) => set('minDeliveryCharge', e.target.value)} />
              </Field>
              <Field label="Per km" required error={err('perKm')}>
                <MoneyInput value={form.perKmCharge} onChange={(e) => set('perKmCharge', e.target.value)} />
              </Field>
            </div>
            <Field label="Maximum charge" hint="Leave empty for no cap" error={err('max')}>
              <MoneyInput value={form.maxDeliveryCharge} onChange={(e) => set('maxDeliveryCharge', e.target.value)} placeholder="No cap" />
            </Field>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-slate-700">Customer pays</p>
              <div className="grid grid-cols-3 gap-2">
                {[2, 5, 10].map((km) => (
                  <MiniStat key={km} label={`${km} km`} value={money(feeFor(km, pricing))} />
                ))}
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <CardHeader title="Surge pricing" subtitle="Raise delivery fees during rain, rush hour or holidays." />
            <Field label="Surge" hint="0 turns surge off" error={err('surge')}>
              <NumberInput value={form.surgePercent} onChange={(e) => set('surgePercent', e.target.value)} min={0} max={300} step={1} suffix="%" />
            </Field>
            <Field label="Message to customers" hint={`${form.surgeMessage.length}/120`}>
              <Input
                value={form.surgeMessage}
                onChange={(e) => set('surgeMessage', e.target.value.slice(0, 120))}
                placeholder="e.g. Heavy rain — riders need a little extra"
                disabled={surge <= 0}
              />
            </Field>
          </Card>

          <Card className="space-y-3">
            <CardHeader title="Payment methods" subtitle="Which payments customers in this zone can use." />
            <SwitchRow label="Cash on delivery" checked={form.cod} onChange={(v) => set('cod', v)} />
            <SwitchRow label="Card / online payment" checked={form.digitalPayment} onChange={(v) => set('digitalPayment', v)} />
            {!form.cod && !form.digitalPayment && <p className="text-xs font-medium text-amber-700">Customers can only pay with their wallet in this zone.</p>}
          </Card>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {zone ? 'Save zone' : 'Create zone'}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
