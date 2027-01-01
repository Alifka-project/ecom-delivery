import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Marker, Polygon } from 'react-leaflet';
import {
  ArrowLeft,
  Banknote,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleX,
  FileText,
  IdCard,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Star,
  Truck,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, dateTime, money, num, timeAgo, VEHICLE_LABEL } from '@/lib/format';
import { useSocketEvent } from '@/lib/socket';
import type { LatLngTuple, Order, Paged } from '@/lib/types';
import { useStartChat } from '@/components/common/ChatPanel';
import { MapView, mapIcons, Recenter } from '@/components/map/MapView';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  ImageUpload,
  Input,
  KeyValue,
  Modal,
  Pagination,
  RadioCards,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/ui';
import { IDENTITY_LABEL, VEHICLES, type IdentityType, type VehicleType } from './catalog/AddRiderModal';
import { PayoutsList, ReviewsList } from './catalog/detail';
import { useAdminZones, useUrlState } from './catalog/hooks';
import { usePartnerStatus } from './catalog/partners';
import type { AdminDriverDetail } from './catalog/types';
import { CollectCashModal, ImagePreview, OrdersTable, PartnerStatusBadge, SectionCard } from './catalog/ui';

const ACTIVE = ['confirmed', 'processing', 'handover', 'picked_up'];
const VEHICLE_EMOJI: Record<string, string> = { bicycle: '🚲', bike: '🏍️', scooter: '🛵', car: '🚗' };

export default function DriverDetailPage() {
  const id = Number(useParams().id);
  const [{ tab }, setUrl] = useUrlState({ tab: 'overview' });
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'drivers', 'detail', id, 'orders'],
    queryFn: () => api.get<AdminDriverDetail>(`/admin/drivers/${id}`),
    enabled: id > 0,
  });
  const setStatus = usePartnerStatus('drivers');
  const startChat = useStartChat('/admin/chat');
  const [collecting, setCollecting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [live, setLive] = useState<{ lat: number; lng: number; at: string } | null>(null);
  useSocketEvent<{ deliveryManId: number; lat: number; lng: number; at?: string }>('driver:location', (p) => {
    if (p.deliveryManId === id) setLive({ lat: p.lat, lng: p.lng, at: p.at || new Date().toISOString() });
  });

  const back = (
    <Link to="/admin/drivers" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Riders
    </Link>
  );

  if (q.isLoading) {
    return (
      <>
        {back}
        <Skeleton className="h-40 rounded-2xl" />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </>
    );
  }
  if (q.isError || !q.data) {
    return (
      <>
        {back}
        <Card>
          <ErrorState error={q.error || new Error('Rider not found')} onRetry={() => q.refetch()} />
        </Card>
      </>
    );
  }

  const d = q.data;
  const name = d.name || `Rider #${d.id}`;
  const stats = d.stats;
  const totalOrders = Object.values(stats).reduce((s, n) => s + n, 0);
  const active = d.recentOrders.filter((o) => ACTIVE.includes(o.status));
  const cash = d.cashInHand || 0;

  const collect = async (amount: number, reference?: string) => {
    await api.post(`/admin/drivers/${d.id}/collect-cash`, { amount, reference });
    await qc.invalidateQueries({ queryKey: ['admin', 'drivers'] });
  };

  return (
    <>
      {back}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="relative shrink-0">
              <Avatar src={d.avatar} name={name} size={72} />
              {d.status === 'approved' && (
                <span className={cn('absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full border-[3px] border-white', d.isOnline ? 'bg-emerald-500' : 'bg-slate-300')} />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-ink">{name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <PartnerStatusBadge status={d.status} />
                {d.status === 'approved' && (
                  <Badge tone={d.isOnline ? 'green' : 'gray'} dot>
                    {d.isOnline ? 'Online' : 'Offline'}
                  </Badge>
                )}
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> {d.zone?.name || 'No zone'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  {VEHICLE_EMOJI[d.vehicleType] || '🛵'} {VEHICLE_LABEL[d.vehicleType] || d.vehicleType}
                  {d.vehicleNumber && <span className="font-mono text-muted">· {d.vehicleNumber}</span>}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {d.rating ? d.rating.toFixed(1) : 'New'} ({num(d.ratingCount)})
                </span>
                <span className="text-xs text-muted">Joined {dateOnly(d.createdAt)}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {d.status === 'pending' && (
              <>
                <Button variant="danger-soft" leftIcon={<CircleX className="h-4 w-4" />} onClick={() => setStatus({ ...d, name }, 'rejected')}>
                  Reject
                </Button>
                <Button leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => setStatus({ ...d, name }, 'approved')}>
                  Approve rider
                </Button>
              </>
            )}
            {d.status === 'approved' && (
              <Button variant="danger-soft" leftIcon={<CirclePause className="h-4 w-4" />} onClick={() => setStatus({ ...d, name }, 'suspended')}>
                Suspend
              </Button>
            )}
            {d.status === 'suspended' && (
              <Button leftIcon={<CirclePlay className="h-4 w-4" />} onClick={() => setStatus({ ...d, name }, 'approved')}>
                Reactivate
              </Button>
            )}
            {d.status === 'rejected' && (
              <Button variant="outline" leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => setStatus({ ...d, name }, 'approved')}>
                Approve anyway
              </Button>
            )}
            <Button variant="outline" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => startChat({ deliveryManId: d.id })}>
              Message
            </Button>
            <Button variant="outline" leftIcon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
          </div>
        </div>
        {(d.status === 'rejected' || d.status === 'suspended') && d.rejectReason && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <b>{d.status === 'rejected' ? 'Rejected' : 'Suspended'}:</b> {d.rejectReason}
            </p>
          </div>
        )}
        {d.status === 'pending' && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>Signed up {timeAgo(d.createdAt)}. Check the identity document and vehicle before approving.</p>
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Deliveries" value={num(stats.delivered || 0)} icon={<Truck />} tone="blue" hint={`${num(totalOrders)} assigned in total`} />
        <StatCard label="Total earnings" value={money(d.totalEarning)} icon={<Banknote />} tone="green" hint="Delivery fees and tips" />
        <StatCard label="Wallet balance" value={money(d.walletBalance)} icon={<Wallet />} tone="violet" hint="Available to withdraw" />
        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Banknote className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-muted">Cash in hand</p>
              <p className={cn('mt-1 truncate text-2xl font-bold tracking-tight', cash > 0 ? 'text-amber-700' : 'text-ink')}>{money(cash)}</p>
            </div>
          </div>
          <Button size="sm" variant={cash > 0 ? 'primary' : 'outline'} disabled={cash <= 0} leftIcon={<Banknote className="h-4 w-4" />} onClick={() => setCollecting(true)}>
            Collect cash
          </Button>
        </Card>
      </div>

      <Tabs
        className="mb-4 mt-6"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'orders', label: 'Orders', count: totalOrders },
          { value: 'cash', label: 'Cash collections' },
          { value: 'reviews', label: 'Reviews', count: d.ratingCount },
          { value: 'payouts', label: 'Payouts' },
        ]}
      />

      {tab === 'orders' ? (
        <RiderOrders riderId={d.id} counts={stats} />
      ) : tab === 'cash' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">{d.cashCollections.length >= 10 ? 'Latest 10 collections.' : 'Cash this rider has handed over.'}</p>
            {cash > 0 && (
              <Button size="sm" leftIcon={<Banknote className="h-4 w-4" />} onClick={() => setCollecting(true)}>
                Collect {money(cash)}
              </Button>
            )}
          </div>
          <DataTable
            columns={[
              { key: 'amount', header: 'Amount', render: (c) => <span className="font-semibold text-ink">{money(c.amount)}</span> },
              { key: 'method', header: 'Method', render: (c) => <span className="capitalize text-slate-700">{c.method}</span> },
              { key: 'reference', header: 'Reference', render: (c) => <span className="text-slate-600">{c.reference || '—'}</span> },
              { key: 'date', header: 'Collected', align: 'right', render: (c) => <span className="whitespace-nowrap text-slate-600">{dateTime(c.createdAt)}</span> },
            ]}
            rows={d.cashCollections}
            rowKey={(c) => c.id}
            empty={<EmptyState icon={<Banknote />} title="No cash collected yet" description="Cash handed over by this rider is recorded here." className="py-10" />}
          />
        </div>
      ) : tab === 'reviews' ? (
        <ReviewsList reviews={d.reviews} rating={d.rating} count={d.ratingCount} />
      ) : tab === 'payouts' ? (
        <PayoutsList withdrawals={d.withdrawals} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-4">
            <RiderLocation rider={d} live={live} />
            <SectionCard title="Active deliveries" subtitle={active.length ? 'Orders this rider is handling right now.' : undefined}>
              {active.length > 0 ? <OrdersTable orders={active} show={['customer', 'store']} /> : <p className="text-sm text-muted">Nothing on the way right now.</p>}
            </SectionCard>
          </div>
          <div className="min-w-0 space-y-4">
            <SectionCard title="Contact">
              <div className="space-y-2 text-sm">
                {d.phone && (
                  <a href={`tel:${d.phone}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700">
                    <Phone className="h-4 w-4 text-slate-400" /> {d.phone}
                  </a>
                )}
                {d.email && (
                  <a href={`mailto:${d.email}`} className="flex items-center gap-2 break-all text-slate-700 hover:text-brand-700">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" /> {d.email}
                  </a>
                )}
                <Link to={`/admin/customers/${d.userId}`} className="inline-block pt-1 text-sm font-semibold text-brand-700 hover:underline">
                  Open account →
                </Link>
              </div>
            </SectionCard>
            <IdentityCard rider={d} />
            <SectionCard title="Payout account">
              {d.bankInfo && (d.bankInfo.bankName || d.bankInfo.accountNumber) ? (
                <div className="flex items-start gap-3 text-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Landmark className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{d.bankInfo.bankName || 'Bank account'}</p>
                    <p className="text-muted">{d.bankInfo.accountName}</p>
                    <p className="font-mono text-slate-700">{d.bankInfo.accountNumber}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">No bank details yet.</p>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      <CollectCashModal open={collecting} onClose={() => setCollecting(false)} cashInHand={cash} name={name} withReference onSubmit={collect} />
      <RiderEditModal open={editing} rider={d} onClose={() => setEditing(false)} />
    </>
  );
}

function RiderLocation({ rider: d, live }: { rider: AdminDriverDetail; live: { lat: number; lng: number; at: string } | null }) {
  const zonesQ = useAdminZones();
  const zone = zonesQ.data?.find((z) => z.id === d.zoneId);
  const pos: LatLngTuple | null = live ? [live.lat, live.lng] : d.lat != null && d.lng != null ? [d.lat, d.lng] : null;
  const at = live?.at || d.locationUpdatedAt;
  const icon = useMemo(() => mapIcons.rider(VEHICLE_EMOJI[d.vehicleType] || '🛵'), [d.vehicleType]);
  // Re-render every 30s so "Updated … ago" stays truthful.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <SectionCard
      title="Last known location"
      subtitle={pos ? `${live ? 'Live · updated' : 'Updated'} ${timeAgo(at)}` : undefined}
      action={
        pos && (
          <a href={`https://www.google.com/maps?q=${pos[0]},${pos[1]}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
            <Navigation className="h-4 w-4" /> Maps
          </a>
        )
      }
    >
      {pos ? (
        <MapView center={pos} zoom={15} className="h-64" scrollWheelZoom={false}>
          {zone && <Polygon positions={zone.polygon} pathOptions={{ color: '#059669', weight: 1, opacity: 0.6, fillOpacity: 0.05, dashArray: '6 6' }} />}
          <Marker position={pos} icon={icon} />
          {live && <Recenter center={pos} />}
        </MapView>
      ) : (
        <EmptyState className="py-10" icon={<MapPin />} title="No location yet" description="The rider's position appears once they go online in the rider app." />
      )}
    </SectionCard>
  );
}

function IdentityCard({ rider: d }: { rider: AdminDriverDetail }) {
  const [preview, setPreview] = useState(false);
  const isPdf = d.identityImage?.toLowerCase().endsWith('.pdf');
  return (
    <SectionCard title="Identity document">
      <KeyValue
        rows={[
          ['Type', d.identityType ? IDENTITY_LABEL[d.identityType as IdentityType] || d.identityType : '—'],
          ['Number', <span className="font-mono">{d.identityNumber || '—'}</span>],
        ]}
      />
      {d.identityImage ? (
        <button type="button" onClick={() => setPreview(true)} className="mt-3 block w-full overflow-hidden rounded-2xl border border-line bg-slate-50 text-left transition hover:border-brand-300">
          {isPdf ? (
            <span className="flex items-center gap-3 p-4 text-sm font-semibold text-ink">
              <FileText className="h-6 w-6 text-rose-500" /> View PDF document
            </span>
          ) : (
            <img src={assetUrl(d.identityImage)} alt="Identity document" className="aspect-[16/10] w-full object-cover" />
          )}
        </button>
      ) : (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-4 text-sm text-muted">
          <IdCard className="h-5 w-5 text-slate-400" /> No document uploaded
        </div>
      )}
      <ImagePreview open={preview} onClose={() => setPreview(false)} src={d.identityImage} title={`${d.name || 'Rider'} — identity document`} />
    </SectionCard>
  );
}

function RiderOrders({ riderId, counts }: { riderId: number; counts: Record<string, number> }) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['admin', 'orders', 'rider', riderId, page],
    queryFn: () => api.get<Paged<Order>>('/admin/orders', { deliveryManId: riderId, page, limit: 10 }),
    placeholderData: keepPreviousData,
  });
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  return (
    <div className="space-y-4">
      {entries.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {entries.map(([k, n]) => (
            <span key={k} className="inline-flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 text-xs font-semibold text-slate-700">
              <StatusBadge status={k} /> {num(n)}
            </span>
          ))}
        </div>
      )}
      {q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <OrdersTable orders={q.data?.data} loading={q.isLoading} show={['customer', 'store']} empty={<EmptyState icon={<Truck />} title="No deliveries yet" className="py-10" />} />
      )}
      {q.data && <Pagination page={q.data.page} pages={q.data.pages} onChange={setPage} />}
    </div>
  );
}

function RiderEditModal({ open, rider: d, onClose }: { open: boolean; rider: AdminDriverDetail; onClose: () => void }) {
  const qc = useQueryClient();
  const zonesQ = useAdminZones();
  const [form, setForm] = useState({
    zoneId: '',
    vehicleType: 'bike' as VehicleType,
    vehicleNumber: '',
    identityType: 'national_id' as IdentityType,
    identityNumber: '',
    identityImage: null as string | null,
  });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm({
      zoneId: d.zoneId ? String(d.zoneId) : '',
      vehicleType: (VEHICLES.some((v) => v.value === d.vehicleType) ? d.vehicleType : 'bike') as VehicleType,
      vehicleNumber: d.vehicleNumber || '',
      identityType: ((d.identityType as IdentityType) || 'national_id') as IdentityType,
      identityNumber: d.identityNumber || '',
      identityImage: d.identityImage || null,
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));
  const idError = form.identityNumber.trim().length > 0 && form.identityNumber.trim().length < 3 ? 'Enter the full document number' : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.zoneId || idError) return;
    setBusy(true);
    try {
      await api.put(`/admin/drivers/${d.id}`, {
        zoneId: Number(form.zoneId),
        vehicleType: form.vehicleType,
        vehicleNumber: form.vehicleNumber.trim() || null,
        identityType: form.identityType,
        // Blank keeps the number on file (the API would otherwise store an empty string).
        identityNumber: form.identityNumber.trim() || undefined,
        identityImage: form.identityImage,
      });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'drivers'] }), qc.invalidateQueries({ queryKey: ['admin', 'zones'] })]);
      toast.success('Rider details saved');
      onClose();
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Edit ${d.name || 'rider'}`}
      description="Zone, vehicle and identity details. Name, phone and email are managed by the rider."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rider-edit-form" loading={busy} disabled={!form.zoneId}>
            Save
          </Button>
        </>
      }
    >
      <form id="rider-edit-form" onSubmit={submit} className="space-y-5 pt-2">
        <Field label="Zone" required>
          <Select value={form.zoneId} onChange={(e) => set('zoneId', e.target.value)} options={(zonesQ.data || []).map((z) => ({ value: z.id, label: z.status ? z.name : `${z.name} (disabled)` }))} placeholder="Choose zone" />
        </Field>
        <Field label="Vehicle">
          <RadioCards columns={2} value={form.vehicleType} onChange={(v) => set('vehicleType', v)} options={VEHICLES.map((v) => ({ value: v.value, label: v.label, icon: v.icon }))} />
        </Field>
        <Field label="Plate number">
          <Input value={form.vehicleNumber} onChange={(e) => set('vehicleNumber', e.target.value)} maxLength={30} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Document type">
            <Select value={form.identityType} onChange={(e) => set('identityType', e.target.value as IdentityType)} options={Object.entries(IDENTITY_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field label="Document number" error={idError}>
            <Input value={form.identityNumber} onChange={(e) => set('identityNumber', e.target.value)} maxLength={40} />
          </Field>
        </div>
        <Field label="Document photo">
          <ImageUpload value={form.identityImage} onChange={(v) => set('identityImage', v)} aspect="wide" accept="image/*,application/pdf" label="Upload a photo or PDF" />
        </Field>
      </form>
    </Modal>
  );
}
