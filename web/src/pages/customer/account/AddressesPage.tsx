import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Briefcase, House, MapPin, MapPinCheck, Navigation, Pencil, Phone, Plus, Trash2, TriangleAlert, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { Address } from '@/lib/types';
import { useGeo } from '@/store/geo';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, confirm } from '@/components/ui';
import { AddressFormModal, addressToLocation, shortAddress, useAddresses } from '@/components/shop';
import { IconBadge } from './helpers';

const labelIcon = (label: string) => {
  const l = label.toLowerCase();
  if (l === 'home') return <House />;
  if (l === 'office' || l === 'work') return <Briefcase />;
  return <MapPin />;
};

export default function AddressesPage() {
  const q = useAddresses();
  const qc = useQueryClient();
  const location = useGeo((s) => s.location);
  const setLocation = useGeo((s) => s.setLocation);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const refreshCounts = () => qc.invalidateQueries({ queryKey: ['customer', 'summary'] });

  const deliverHere = (a: Address) => {
    setLocation(addressToLocation(a));
    if (a.zoneId) toast.success(`Delivering to ${a.label} · ${shortAddress(a.address)}`);
    else toast.warning(`${a.label} is outside our delivery area — you can still browse every store.`);
  };

  const makeDefault = async (a: Address) => {
    setBusy(a.id);
    try {
      await api.put<Address>(`/customer/addresses/${a.id}`, { isDefault: true });
      await qc.invalidateQueries({ queryKey: ['addresses'] });
      toast.success(`${a.label} is now your default address`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (a: Address) => {
    const ok = await confirm({
      title: `Delete “${a.label}”?`,
      message: `${shortAddress(a.address)} will be removed from your saved addresses.`,
      tone: 'danger',
      confirmText: 'Delete address',
    });
    if (!ok) return;
    setBusy(a.id);
    try {
      await api.del(`/customer/addresses/${a.id}`);
      const current = useGeo.getState().location;
      // Keep the delivery pin, but it no longer points at a saved address.
      if (current?.addressId === a.id) setLocation({ ...current, addressId: undefined });
      await qc.invalidateQueries({ queryKey: ['addresses'] });
      refreshCounts();
      toast.success('Address deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onSaved = (a: Address) => {
    refreshCounts();
    if (useGeo.getState().location?.addressId === a.id) setLocation(addressToLocation(a));
  };

  const list = q.data ?? [];

  return (
    <>
      <PageHeader
        title="Addresses"
        subtitle="Save the places you order to most for one-tap checkout."
        actions={
          list.length > 0 && (
            <Button onClick={() => setEditing('new')} leftIcon={<Plus className="h-4 w-4" />}>
              Add address
            </Button>
          )
        }
      />

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i} className="space-y-3">
              <div className="flex gap-3">
                <Skeleton className="h-12 w-12 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-9" />
            </Card>
          ))}
        </div>
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MapPin />}
            title="No saved addresses yet"
            description="Add your home, office or any place you order to — we'll remember it for faster checkout."
            action={
              <Button onClick={() => setEditing('new')} leftIcon={<Plus className="h-4 w-4" />}>
                Add your first address
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.map((a) => {
            const current = location?.addressId === a.id;
            return (
              <Card key={a.id} padded={false} className={cn('flex flex-col', current && 'ring-2 ring-brand-500/30')}>
                <div className="flex gap-3.5 p-4 sm:p-5">
                  <IconBadge tone={a.isDefault ? 'brand' : 'gray'} size="lg">
                    {labelIcon(a.label)}
                  </IconBadge>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="mr-0.5 truncate text-[15px] font-bold text-ink">{a.label}</h3>
                      {a.isDefault && <Badge tone="green">Default</Badge>}
                      {current && (
                        <Badge tone="blue" dot>
                          Delivering here
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 break-words text-sm leading-snug text-slate-700">{a.address}</p>
                    {a.details && <p className="mt-0.5 break-words text-xs text-muted">{a.details}</p>}
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{a.contactName}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {a.contactPhone}
                      </span>
                    </div>
                    {a.zoneId ? (
                      <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <MapPinCheck className="h-3.5 w-3.5" />
                        {a.zone?.name ? `${a.zone.name} delivery zone` : 'Inside our delivery area'}
                      </p>
                    ) : (
                      <p className="mt-2.5 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                        <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
                        Outside our delivery area — stores can't deliver here yet. Edit the pin if it's misplaced.
                      </p>
                    )}
                  </div>
                  <div className="-mr-1.5 -mt-1.5 flex shrink-0 gap-0.5 self-start">
                    <button
                      type="button"
                      aria-label={`Edit ${a.label}`}
                      onClick={() => setEditing(a)}
                      disabled={busy === a.id}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-ink disabled:opacity-50"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${a.label}`}
                      onClick={() => remove(a)}
                      disabled={busy === a.id}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
                  {a.isDefault ? (
                    <span className="text-xs text-muted">Selected first at checkout</span>
                  ) : (
                    <Button variant="link" size="sm" onClick={() => makeDefault(a)} loading={busy === a.id}>
                      Set as default
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={current ? 'outline' : 'soft'}
                    disabled={current}
                    onClick={() => deliverHere(a)}
                    leftIcon={<Navigation className="h-4 w-4" />}
                  >
                    {current ? 'Selected' : 'Deliver here'}
                  </Button>
                </div>
              </Card>
            );
          })}
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 p-5 text-sm font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
              <Plus className="h-5 w-5" />
            </span>
            Add another address
          </button>
        </div>
      )}

      <AddressFormModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        address={editing && editing !== 'new' ? editing : null}
        initial={editing === 'new' ? location : null}
        onSaved={onSaved}
      />
    </>
  );
}
