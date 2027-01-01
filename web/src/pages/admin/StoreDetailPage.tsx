import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Marker, Polygon } from 'react-leaflet';
import {
  ArrowLeft,
  Banknote,
  Boxes,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleX,
  Clock,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Star,
  Store as StoreIcon,
  TrendingUp,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, money, num, plural, timeAgo } from '@/lib/format';
import type { AdminSettings, Order, Paged } from '@/lib/types';
import { useStartChat } from '@/components/common/ChatPanel';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { MapView, mapIcons } from '@/components/map/MapView';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  ImageUpload,
  Img,
  Input,
  LinkButton,
  Modal,
  Pagination,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/ui';
import { PayoutsList, ReviewsList } from './catalog/detail';
import { numOrNull, str, useAdminZones, useUrlState } from './catalog/hooks';
import { usePartnerStatus } from './catalog/partners';
import type { AdminStoreDetail } from './catalog/types';
import { CollectCashModal, FormSection, ModuleBadge, MoneyInput, NumberInput, OrdersTable, PartnerStatusBadge, SectionCard, SwitchRow, TextareaField } from './catalog/ui';

export default function StoreDetailPage() {
  const id = Number(useParams().id);
  const [{ tab }, setUrl] = useUrlState({ tab: 'details' });
  const q = useQuery({
    queryKey: ['admin', 'stores', 'detail', id, 'orders'],
    queryFn: () => api.get<AdminStoreDetail>(`/admin/stores/${id}`),
    enabled: id > 0,
  });
  const qc = useQueryClient();
  const setStatus = usePartnerStatus('stores');
  const startChat = useStartChat('/admin/chat');
  const [collecting, setCollecting] = useState(false);

  const back = (
    <Link to="/admin/stores" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Stores
    </Link>
  );

  if (q.isLoading) {
    return (
      <>
        {back}
        <Skeleton className="h-64 rounded-2xl" />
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
          <ErrorState error={q.error || new Error('Store not found')} onRetry={() => q.refetch()} />
        </Card>
      </>
    );
  }

  const s = q.data;
  const counts = s.stats.orders;
  const totalOrders = Object.entries(counts)
    .filter(([k]) => k !== 'awaiting_payment')
    .reduce((sum, [, n]) => sum + n, 0);
  const delivered = counts.delivered || 0;
  const canceled = (counts.canceled || 0) + (counts.failed || 0);

  const collect = async (amount: number) => {
    await api.post(`/admin/stores/${s.id}/collect-cash`, { amount });
    await qc.invalidateQueries({ queryKey: ['admin', 'stores'] });
  };

  return (
    <>
      {back}
      {/* ------------------------------------------------ header */}
      <Card padded={false} className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-br from-brand-50 via-slate-100 to-slate-200 sm:h-44">
          {s.cover && <Img src={s.cover} alt="" className="h-full w-full" />}
        </div>
        <div className="px-5 pb-5">
          <Avatar src={s.logo} name={s.name} size={84} rounded="xl" className="relative -mt-11 shadow-soft ring-4 ring-white" />
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-ink">{s.name}</h1>
              {s.tagline && <p className="mt-0.5 text-sm text-muted">{s.tagline}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <PartnerStatusBadge status={s.status} />
                {s.status === 'approved' && (
                  <Badge tone={s.open ? 'green' : 'gray'}>
                    <Clock className="h-3 w-3" /> {s.open ? 'Open now' : 'Closed'}
                  </Badge>
                )}
                {s.featured && <Badge tone="violet">Featured</Badge>}
                <ModuleBadge module={s.module} />
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> {s.zone?.name || 'No zone'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {s.rating ? s.rating.toFixed(1) : 'New'} ({num(s.ratingCount)})
                </span>
                <span className="text-xs text-muted">Joined {dateOnly(s.createdAt)}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {s.status === 'pending' && (
                <>
                  <Button variant="danger-soft" leftIcon={<CircleX className="h-4 w-4" />} onClick={() => setStatus(s, 'rejected')}>
                    Reject
                  </Button>
                  <Button leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => setStatus(s, 'approved')}>
                    Approve store
                  </Button>
                </>
              )}
              {s.status === 'approved' && (
                <Button variant="danger-soft" leftIcon={<CirclePause className="h-4 w-4" />} onClick={() => setStatus(s, 'suspended')}>
                  Suspend
                </Button>
              )}
              {s.status === 'suspended' && (
                <Button leftIcon={<CirclePlay className="h-4 w-4" />} onClick={() => setStatus(s, 'approved')}>
                  Reactivate
                </Button>
              )}
              {s.status === 'rejected' && (
                <Button variant="outline" leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => setStatus(s, 'approved')}>
                  Approve anyway
                </Button>
              )}
              <Button variant="outline" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => startChat({ storeId: s.id })}>
                Message
              </Button>
              <LinkButton variant="outline" to={`/admin/items?storeId=${s.id}`} leftIcon={<Boxes className="h-4 w-4" />}>
                {plural(s.stats.items, 'item')}
              </LinkButton>
            </div>
          </div>
          {(s.status === 'rejected' || s.status === 'suspended') && s.rejectReason && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <b>{s.status === 'rejected' ? 'Rejected' : 'Suspended'}:</b> {s.rejectReason}
              </p>
            </div>
          )}
          {s.status === 'pending' && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>This store applied {timeAgo(s.createdAt)} and is waiting for review. Check the details and location below before approving.</p>
            </div>
          )}
        </div>
      </Card>

      {/* ------------------------------------------------ stats */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Orders" value={num(totalOrders)} icon={<ShoppingBag />} tone="blue" hint={`${num(delivered)} delivered · ${num(canceled)} canceled`} />
        <StatCard label="Sales" value={money(s.stats.sales)} icon={<TrendingUp />} tone="green" hint="Value of delivered orders" />
        <StatCard label="Store earnings" value={money(s.totalEarning)} icon={<StoreIcon />} tone="violet" hint={`Platform commission ${money(s.stats.commission)}`} />
        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-muted">Wallet balance</p>
              <p className="mt-1 truncate text-2xl font-bold tracking-tight text-ink">{money(s.walletBalance)}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Cash in hand</p>
              <p className={cn('text-sm font-bold', s.cashInHand > 0 ? 'text-amber-700' : 'text-ink')}>{money(s.cashInHand)}</p>
            </div>
            <Button size="xs" variant={s.cashInHand > 0 ? 'primary' : 'outline'} disabled={s.cashInHand <= 0} leftIcon={<Banknote className="h-3.5 w-3.5" />} onClick={() => setCollecting(true)}>
              Collect
            </Button>
          </div>
        </Card>
      </div>

      {/* ------------------------------------------------ tabs */}
      <Tabs
        className="mb-4 mt-6"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        items={[
          { value: 'details', label: 'Details' },
          { value: 'orders', label: 'Orders', count: totalOrders },
          { value: 'reviews', label: 'Reviews', count: s.ratingCount },
          { value: 'payouts', label: 'Payouts' },
        ]}
      />

      {tab === 'orders' ? (
        <StoreOrders storeId={s.id} counts={counts} />
      ) : tab === 'reviews' ? (
        <ReviewsList reviews={s.reviews} rating={s.rating} count={s.ratingCount} />
      ) : tab === 'payouts' ? (
        <PayoutsList withdrawals={s.withdrawals} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <StoreSettingsForm store={s} />
          <div className="min-w-0 space-y-4">
            <LocationCard store={s} />
            <SectionCard
              title="Owner"
              action={
                <Link to={`/admin/customers/${s.owner.id}`} className="text-sm font-semibold text-brand-700 hover:underline">
                  Open account
                </Link>
              }
            >
              <div className="flex items-center gap-3">
                <Avatar src={s.owner.avatar} name={s.owner.name} size={44} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{s.owner.name}</p>
                  <p className="text-xs text-muted">Member since {dateOnly(s.owner.createdAt)}</p>
                </div>
                {s.owner.status === 'blocked' && <PartnerStatusBadge status="blocked" className="ml-auto" />}
              </div>
              <div className="mt-4 space-y-2 text-sm">
                {s.owner.phone && (
                  <a href={`tel:${s.owner.phone}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700">
                    <Phone className="h-4 w-4 text-slate-400" /> {s.owner.phone}
                  </a>
                )}
                {s.owner.email && (
                  <a href={`mailto:${s.owner.email}`} className="flex items-center gap-2 break-all text-slate-700 hover:text-brand-700">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" /> {s.owner.email}
                  </a>
                )}
              </div>
            </SectionCard>
            <SectionCard title="Payout account">
              {s.bankInfo && (s.bankInfo.bankName || s.bankInfo.accountNumber) ? (
                <div className="flex items-start gap-3 text-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Landmark className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{s.bankInfo.bankName || 'Bank account'}</p>
                    <p className="text-muted">{s.bankInfo.accountName}</p>
                    <p className="font-mono text-slate-700">{s.bankInfo.accountNumber}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">The seller hasn't added bank details yet.</p>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      <CollectCashModal open={collecting} onClose={() => setCollecting(false)} cashInHand={s.cashInHand} name={s.name} onSubmit={collect} />
    </>
  );
}

// ---------------------------------------------------------------- details form

const HHMM = /^\d{2}:\d{2}$/;

function StoreSettingsForm({ store: s }: { store: AdminStoreDetail }) {
  const qc = useQueryClient();
  const settingsQ = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<AdminSettings>('/admin/settings'), staleTime: 5 * 60_000 });
  const snapshot = {
      name: s.name,
      tagline: s.tagline || '',
      description: s.description || '',
      cuisine: s.cuisine || '',
      phone: s.phone || '',
      email: s.email || '',
      logo: s.logo,
      cover: s.cover,
      opensAt: s.opensAt,
      closesAt: s.closesAt,
      isOpen: s.isOpen,
      delivery: s.delivery,
      takeaway: s.takeaway,
      freeDelivery: s.freeDelivery,
      featured: s.featured,
      minDeliveryTime: str(s.minDeliveryTime),
      maxDeliveryTime: str(s.maxDeliveryTime),
      minimumOrder: str(s.minimumOrder),
      commissionRate: str(s.commissionRate),
  };
  const snapshotKey = JSON.stringify(snapshot);
  // Re-sync only when the saved store fields change (the detail refetches on every order event).
  const initial = useMemo(() => snapshot, [snapshotKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const minT = numOrNull(form.minDeliveryTime);
  const maxT = numOrNull(form.maxDeliveryTime);
  const minOrder = numOrNull(form.minimumOrder);
  const commission = numOrNull(form.commissionRate);
  const errors = {
    name: form.name.trim().length < 2 ? 'Use at least 2 characters' : undefined,
    times: minT === null || maxT === null || !Number.isInteger(minT) || !Number.isInteger(maxT) || minT < 1 || minT > maxT ? 'Whole minutes, minimum first' : undefined,
    minimumOrder: minOrder === null || minOrder < 0 ? 'Enter 0 or more' : undefined,
    commission: commission !== null && (commission < 0 || commission > 100) ? 'Between 0 and 100' : undefined,
    hours: !HHMM.test(form.opensAt) || !HHMM.test(form.closesAt) ? 'Set both opening and closing times' : undefined,
    modes: !form.delivery && !form.takeaway ? 'Keep delivery or takeaway on' : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) {
      toast.error('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/admin/stores/${s.id}`, {
        name: form.name.trim(),
        tagline: form.tagline.trim() || null,
        description: form.description.trim() || null,
        cuisine: form.cuisine.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        logo: form.logo,
        cover: form.cover,
        opensAt: form.opensAt,
        closesAt: form.closesAt,
        isOpen: form.isOpen,
        delivery: form.delivery,
        takeaway: form.takeaway,
        freeDelivery: form.freeDelivery,
        featured: form.featured,
        minDeliveryTime: minT,
        maxDeliveryTime: maxT,
        minimumOrder: minOrder,
        commissionRate: commission,
      });
      await qc.invalidateQueries({ queryKey: ['admin', 'stores'] });
      toast.success('Store details saved');
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  const defaultCommission = settingsQ.data?.defaultCommission;

  return (
    <Card className="min-w-0">
      <form onSubmit={submit} className="space-y-7">
        <FormSection title="Profile">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[110px_1fr]">
            <Field label="Logo">
              <ImageUpload value={form.logo} onChange={(v) => set('logo', v)} label="Logo" />
            </Field>
            <Field label="Cover">
              <ImageUpload value={form.cover} onChange={(v) => set('cover', v)} aspect="banner" label="Cover photo" />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Store name" required error={err('name')}>
              <Input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
            </Field>
            <Field label="Tagline">
              <Input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={120} placeholder="Short line under the name" />
            </Field>
          </div>
          {s.module?.type === 'food' && (
            <Field label="Cuisine" hint="Comma separated">
              <Input value={form.cuisine} onChange={(e) => set('cuisine', e.target.value)} maxLength={120} />
            </Field>
          )}
          <TextareaField label="About" value={form.description} onChange={(v) => set('description', v)} max={1000} rows={3} />
        </FormSection>

        <FormSection title="Contact">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Phone">
              <Input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} icon={<Phone />} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} icon={<Mail />} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Operations">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Opening hours" error={err('hours')}>
              <div className="flex items-center gap-2">
                <Input type="time" value={form.opensAt} onChange={(e) => set('opensAt', e.target.value)} />
                <span className="text-sm text-muted">to</span>
                <Input type="time" value={form.closesAt} onChange={(e) => set('closesAt', e.target.value)} />
              </div>
            </Field>
            <Field label="Delivery time (minutes)" error={err('times')}>
              <div className="flex items-center gap-2">
                <NumberInput value={form.minDeliveryTime} onChange={(e) => set('minDeliveryTime', e.target.value)} min={1} step={1} />
                <span className="text-sm text-muted">to</span>
                <NumberInput value={form.maxDeliveryTime} onChange={(e) => set('maxDeliveryTime', e.target.value)} min={1} step={1} />
              </div>
            </Field>
            <Field label="Minimum order" error={err('minimumOrder')}>
              <MoneyInput value={form.minimumOrder} onChange={(e) => set('minimumOrder', e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SwitchRow label="Accepting orders" description="Seller's open/closed switch" checked={form.isOpen} onChange={(v) => set('isOpen', v)} />
            <SwitchRow label="Free delivery" description="Store pays the delivery fee" checked={form.freeDelivery} onChange={(v) => set('freeDelivery', v)} />
            <SwitchRow label="Delivery" checked={form.delivery} onChange={(v) => set('delivery', v)} />
            <SwitchRow label="Takeaway / pickup" checked={form.takeaway} onChange={(v) => set('takeaway', v)} />
          </div>
          {err('modes') && <p className="text-xs font-medium text-rose-600">{err('modes')}</p>}
        </FormSection>

        <FormSection title="Platform" description="Settings only admins can change.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Commission"
              error={err('commission')}
              hint={defaultCommission !== undefined ? `Empty uses the default ${defaultCommission}%` : 'Empty uses the platform default'}
            >
              <NumberInput value={form.commissionRate} onChange={(e) => set('commissionRate', e.target.value)} min={0} max={100} step="0.5" suffix="%" placeholder={defaultCommission !== undefined ? String(defaultCommission) : 'Default'} />
            </Field>
            <div className="sm:pt-7">
              <SwitchRow label="Featured store" description="Promoted on home screens" checked={form.featured} onChange={(v) => set('featured', v)} />
            </div>
          </div>
        </FormSection>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          {dirty && (
            <Button variant="ghost" onClick={() => setForm(initial)}>
              Discard
            </Button>
          )}
          <Button type="submit" loading={busy} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- location

function LocationCard({ store: s }: { store: AdminStoreDetail }) {
  const qc = useQueryClient();
  const zonesQ = useAdminZones();
  const zone = zonesQ.data?.find((z) => z.id === s.zoneId);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setPicked(null);
      setAddress(s.address);
    }
  }, [open, s.address]);

  const save = async () => {
    if (!picked?.zone) return;
    setBusy(true);
    try {
      await api.put(`/admin/stores/${s.id}`, { lat: picked.lat, lng: picked.lng, address: address.trim() || picked.address });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'stores'] }), qc.invalidateQueries({ queryKey: ['admin', 'zones'] })]);
      toast.success(`Location updated · ${picked.zone.name}`);
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="Location"
      action={
        <Button variant="link" size="sm" onClick={() => setOpen(true)}>
          Change
        </Button>
      }
    >
      <MapView center={[s.lat, s.lng]} zoom={15} className="h-44" scrollWheelZoom={false}>
        {zone && <Polygon positions={zone.polygon} pathOptions={{ color: '#059669', weight: 1, opacity: 0.6, fillOpacity: 0.05, dashArray: '6 6' }} />}
        <Marker position={[s.lat, s.lng]} icon={mapIcons.store('🏪')} />
      </MapView>
      <p className="mt-3 flex items-start gap-2 text-sm text-slate-700">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <span>
          {s.address}
          <span className="block text-xs text-muted">
            {s.zone?.name || 'No zone'} · {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
          </span>
        </span>
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Move store location"
        description="The delivery zone is detected from the new pin."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy} disabled={!picked?.zone}>
              Save location
            </Button>
          </>
        }
      >
        <div className="space-y-4 pt-2">
          <LocationPicker
            value={{ lat: s.lat, lng: s.lng }}
            onChange={(p) => {
              setPicked(p);
              setAddress(p.address);
            }}
          />
          <Field label="Street address">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </SectionCard>
  );
}

// ---------------------------------------------------------------- tabs

function StoreOrders({ storeId, counts }: { storeId: number; counts: Record<string, number> }) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['admin', 'orders', 'store', storeId, page],
    queryFn: () => api.get<Paged<Order>>('/admin/orders', { storeId, page, limit: 10 }),
    placeholderData: keepPreviousData,
  });
  const entries = Object.entries(counts).filter(([k, n]) => n > 0 && k !== 'awaiting_payment');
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
        <OrdersTable orders={q.data?.data} loading={q.isLoading} show={['customer']} />
      )}
      {q.data && <Pagination page={q.data.page} pages={q.data.pages} onChange={setPage} />}
    </div>
  );
}
