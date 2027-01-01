import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, CalendarClock, Clock, Info, Landmark, Leaf, MapPin, Percent, Save, ShoppingBag, Store as StoreIcon, Truck, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import {
  Avatar, Badge, Button, Card, CardHeader, confirm, ErrorState, Field, ImageUpload, Img, Input, LinkButton, PageHeader, Skeleton, Switch, Tabs, Textarea,
} from '@/components/ui';
import { useSettings } from '@/hooks/useConfig';
import { reloadSession } from '@/hooks/useSession';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { currencySymbol, money } from '@/lib/format';
import type { PrivateStore } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { hhmmLabel, useStoreModule } from './helpers';
import { storeState } from './components/StoreStatus';

type Tab = 'profile' | 'location' | 'operations' | 'bank';
const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'profile', label: 'Profile' },
  { value: 'location', label: 'Location' },
  { value: 'operations', label: 'Operations' },
  { value: 'bank', label: 'Bank account' },
];

/** PUT /vendor/store, then refresh every copy of the store (query cache + session). */
function useSaveStore() {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const save = async (body: Record<string, unknown>, success = 'Store settings saved') => {
    setSaving(true);
    try {
      const s = await api.put<PrivateStore>('/vendor/store', body);
      qc.setQueryData(['vendor', 'store'], s);
      useAuth.getState().setSession({ store: s });
      await reloadSession().catch(() => undefined);
      toast.success(success);
      return s;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { save, saving };
}

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'profile') as Tab;
  const q = useQuery({ queryKey: ['vendor', 'store'], queryFn: () => api.get<PrivateStore>('/vendor/store') });
  const s = q.data;

  return (
    <div>
      <PageHeader
        title="Store settings"
        subtitle={s ? <StoreMeta store={s} /> : 'Manage how your store appears and operates.'}
      />
      <Tabs value={tab} onChange={(v) => setParams(v === 'profile' ? {} : { tab: v }, { replace: true })} items={TABS} className="mb-5" />
      {q.isError && !s ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !s ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Skeleton className="h-[480px] rounded-2xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : tab === 'profile' ? (
        <ProfileTab store={s} />
      ) : tab === 'location' ? (
        <LocationTab store={s} />
      ) : tab === 'operations' ? (
        <OperationsTab store={s} />
      ) : (
        <BankTab store={s} />
      )}
    </div>
  );
}

function StoreMeta({ store: s }: { store: PrivateStore }) {
  const st = storeState(s);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone={st.tone === 'open' ? 'green' : st.tone === 'hours' ? 'amber' : 'gray'} dot>
        {st.label}
      </Badge>
      {s.module && <Badge tone="gray">{s.module.name}</Badge>}
      {s.zone && (
        <Badge tone="gray">
          <MapPin className="h-3 w-3" /> {s.zone.name}
        </Badge>
      )}
    </span>
  );
}

function SaveBar({ dirty, saving, onSave, onReset, disabled }: { dirty: boolean; saving: boolean; onSave: () => void; onReset: () => void; disabled?: boolean }) {
  return (
    <div className="mt-5 flex items-center justify-end gap-2 border-t border-line pt-4">
      {dirty && (
        <Button variant="ghost" onClick={onReset} disabled={saving}>
          Discard
        </Button>
      )}
      <Button onClick={onSave} loading={saving} disabled={!dirty || disabled} leftIcon={<Save className="h-4 w-4" />}>
        Save changes
      </Button>
    </div>
  );
}

function ToggleCard({ icon, title, description, checked, onChange, disabled }: { icon: ReactNode; title: string; description: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border p-4 transition', checked ? 'border-brand-200 bg-brand-50/40' : 'border-line bg-white', disabled && 'opacity-60')}>
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl [&_svg]:h-4 [&_svg]:w-4', checked ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500')}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-muted">{description}</p>
      </div>
      <Switch checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

const same = <T,>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- profile

function ProfileTab({ store }: { store: PrivateStore }) {
  const mod = useStoreModule();
  const { save, saving } = useSaveStore();
  const initial = useMemo(
    () => ({
      name: store.name,
      tagline: store.tagline || '',
      description: store.description || '',
      phone: store.phone || '',
      email: store.email || '',
      cuisine: store.cuisine || '',
      logo: store.logo,
      cover: store.cover,
    }),
    [store],
  );
  const [f, setF] = useState(initial);
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const errors: Record<string, string> = {};
  if (f.name.trim().length < 2) errors.name = 'Enter at least 2 characters';
  if (f.name.trim().length > 80) errors.name = 'Keep it under 80 characters';
  if (f.tagline.trim().length > 120) errors.tagline = 'Keep it under 120 characters';
  if (f.description.trim().length > 1000) errors.description = 'Keep it under 1000 characters';
  if (f.phone.trim().length > 20) errors.phone = 'Use at most 20 characters';
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errors.email = 'Enter a valid email';
  if (f.cuisine.trim().length > 120) errors.cuisine = 'Keep it under 120 characters';
  const err = (k: string) => (touched ? errors[k] : undefined);
  const isFood = mod.type === 'food';

  const onSave = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    await save({
      name: f.name.trim(),
      tagline: f.tagline.trim() || null,
      description: f.description.trim() || null,
      phone: f.phone.trim() || null,
      email: f.email.trim() || null,
      logo: f.logo || null,
      cover: f.cover || null,
      ...(isFood ? { cuisine: f.cuisine.trim() || null } : {}),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Store profile" subtitle="This is how customers see your store." />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
          <Field label="Logo">
            <ImageUpload value={f.logo} onChange={(v) => set('logo', v)} label="Upload logo" />
          </Field>
          <Field label="Cover image" hint="Wide image, at least 1200×400 px">
            <ImageUpload value={f.cover} onChange={(v) => set('cover', v)} aspect="banner" label="Upload cover" />
          </Field>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Store name" required error={err('name')} className="sm:col-span-2">
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} invalid={!!err('name')} />
          </Field>
          <Field label="Tagline" error={err('tagline')} hint="A short line under your name" className="sm:col-span-2">
            <Input value={f.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={120} placeholder="e.g. Wood-fired pizza since 1998" invalid={!!err('tagline')} />
          </Field>
          <Field label="About the store" error={err('description')} hint={`${f.description.length}/1000`} className="sm:col-span-2">
            <Textarea value={f.description} onChange={(e) => set('description', e.target.value)} rows={4} maxLength={1000} placeholder="What makes your store special?" invalid={!!err('description')} />
          </Field>
          <Field label="Phone" error={err('phone')}>
            <Input type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} placeholder="+1 555 010 0000" invalid={!!err('phone')} />
          </Field>
          <Field label="Email" error={err('email')}>
            <Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="store@example.com" invalid={!!err('email')} />
          </Field>
          {isFood && (
            <Field label="Cuisine" error={err('cuisine')} hint="Comma separated, e.g. Italian, Pizza, Pasta" className="sm:col-span-2">
              <Input value={f.cuisine} onChange={(e) => set('cuisine', e.target.value)} maxLength={120} icon={<Utensils />} invalid={!!err('cuisine')} />
            </Field>
          )}
        </div>
        <SaveBar
          dirty={!same(f, initial)}
          saving={saving}
          onSave={onSave}
          onReset={() => {
            setF(initial);
            setTouched(false);
          }}
        />
      </Card>

      <div className="space-y-5">
        <Card padded={false} className="overflow-hidden">
          <p className="px-5 pb-3 pt-5 text-xs font-semibold uppercase tracking-wide text-muted">Preview</p>
          <div className="relative">
            <Img src={f.cover} alt="" className="aspect-[3/1] w-full" />
            <div className="absolute -bottom-7 left-5">
              <Avatar src={f.logo} name={f.name} size={60} rounded="xl" className="ring-4 ring-white" />
            </div>
          </div>
          <div className="px-5 pb-5 pt-9">
            <p className="truncate text-lg font-bold text-ink">{f.name || 'Your store'}</p>
            {f.tagline && <p className="text-sm text-muted">{f.tagline}</p>}
            {isFood && f.cuisine && <p className="mt-1 text-xs text-slate-500">{f.cuisine}</p>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Commission" />
          <p className="flex items-center gap-3 text-sm text-slate-700">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Percent className="h-5 w-5" />
            </span>
            <span>
              {store.commissionRate !== null ? (
                <>
                  The platform keeps <span className="font-bold text-ink">{store.commissionRate}%</span> of your item sales.
                </>
              ) : (
                'The platform’s standard commission rate applies to your item sales.'
              )}
            </span>
          </p>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- location

function LocationTab({ store }: { store: PrivateStore }) {
  const { save, saving } = useSaveStore();
  const [address, setAddress] = useState(store.address);
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const moved = !!picked && (Math.abs(picked.lat - store.lat) > 1e-6 || Math.abs(picked.lng - store.lng) > 1e-6);
  const outside = !!picked && moved && !picked.zone;
  const dirty = moved || address.trim() !== store.address;
  const addressError = address.trim().length < 3 ? 'Enter the street address' : undefined;

  const onPick = (loc: PickedLocation) => {
    setPicked(loc);
    const changed = Math.abs(loc.lat - store.lat) > 1e-6 || Math.abs(loc.lng - store.lng) > 1e-6;
    if (changed && loc.address) setAddress(loc.address);
  };

  const onSave = async () => {
    if (addressError || outside) return;
    const body: Record<string, unknown> = { address: address.trim() };
    if (moved && picked) {
      body.lat = picked.lat;
      body.lng = picked.lng;
    }
    const s = await save(body, 'Store location updated');
    if (s) setPicked(null);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Store location" subtitle="Drag the map so the pin sits on your entrance. Riders and takeaway customers use it to find you." />
        <LocationPicker value={{ lat: store.lat, lng: store.lng }} onChange={onPick} mapClassName="h-80" />
        <Field label="Address shown to customers" required error={addressError} className="mt-4">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} icon={<MapPin />} invalid={!!addressError} />
        </Field>
        {outside && <p className="mt-2 text-sm font-medium text-amber-700">Move the pin inside a delivery zone to save the new location.</p>}
        <SaveBar
          dirty={dirty}
          saving={saving}
          onSave={onSave}
          disabled={!!addressError || outside}
          onReset={() => {
            setAddress(store.address);
            setPicked(null);
          }}
        />
      </Card>
      <Card className="h-fit">
        <CardHeader title="Current location" />
        <div className="space-y-3 text-sm">
          <p className="flex items-start gap-2.5 text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            {store.address}
          </p>
          {store.zone && (
            <p className="flex items-center gap-2.5 text-slate-700">
              <StoreIcon className="h-4 w-4 shrink-0 text-slate-400" /> Delivery zone: <span className="font-semibold text-ink">{store.zone.name}</span>
            </p>
          )}
          <p className="flex items-start gap-2.5 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Moving to another zone changes which customers and riders can see your store.
          </p>
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- operations

function OperationsTab({ store }: { store: PrivateStore }) {
  const settings = useSettings();
  const mod = useStoreModule();
  const { save, saving } = useSaveStore();
  const initial = useMemo(
    () => ({
      opensAt: store.opensAt,
      closesAt: store.closesAt,
      delivery: store.delivery,
      takeaway: store.takeaway,
      scheduleOrder: store.scheduleOrder,
      freeDelivery: store.freeDelivery,
      minimumOrder: String(store.minimumOrder ?? 0),
      minDeliveryTime: String(store.minDeliveryTime),
      maxDeliveryTime: String(store.maxDeliveryTime),
      veg: store.veg,
      nonVeg: store.nonVeg,
    }),
    [store],
  );
  const [f, setF] = useState(initial);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const isFood = mod.type === 'food';

  const errors: Record<string, string> = {};
  const hhmm = /^\d{2}:\d{2}$/;
  if (!hhmm.test(f.opensAt)) errors.opensAt = 'Pick an opening time';
  if (!hhmm.test(f.closesAt)) errors.closesAt = 'Pick a closing time';
  const minN = Number(f.minDeliveryTime);
  const maxN = Number(f.maxDeliveryTime);
  if (!Number.isInteger(minN) || minN < 5 || minN > 240) errors.minDeliveryTime = '5–240 minutes';
  if (!Number.isInteger(maxN) || maxN < 5 || maxN > 300) errors.maxDeliveryTime = '5–300 minutes';
  else if (!errors.minDeliveryTime && maxN < minN) errors.maxDeliveryTime = 'Must be at least the minimum';
  const minOrder = Number(f.minimumOrder || 0);
  if (!Number.isFinite(minOrder) || minOrder < 0) errors.minimumOrder = 'Enter 0 or more';
  if (!f.delivery && !f.takeaway) errors.types = 'Turn on delivery, takeaway or both';
  if (isFood && !f.veg && !f.nonVeg) errors.food = 'Choose at least one';

  const onSave = async () => {
    if (Object.keys(errors).length) {
      toast.error(Object.values(errors)[0]);
      return;
    }
    await save({
      opensAt: f.opensAt,
      closesAt: f.closesAt,
      delivery: f.delivery,
      takeaway: f.takeaway,
      scheduleOrder: f.scheduleOrder,
      freeDelivery: f.freeDelivery,
      minimumOrder: minOrder,
      minDeliveryTime: minN,
      maxDeliveryTime: maxN,
      ...(isFood ? { veg: f.veg, nonVeg: f.nonVeg } : {}),
    });
  };

  const allDay = f.opensAt === f.closesAt;

  return (
    <Card>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <h3 className="flex items-center gap-2 text-base font-bold text-ink">
            <Clock className="h-4 w-4 text-brand-600" /> Business hours
          </h3>
          <p className="mt-0.5 text-sm text-muted">Customers can order only while you’re open. Use the open/closed switch at the top for breaks.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Opens at" error={errors.opensAt}>
              <Input type="time" value={f.opensAt} onChange={(e) => set('opensAt', e.target.value)} invalid={!!errors.opensAt} />
            </Field>
            <Field label="Closes at" error={errors.closesAt}>
              <Input type="time" value={f.closesAt} onChange={(e) => set('closesAt', e.target.value)} invalid={!!errors.closesAt} />
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted">
            {allDay
              ? 'Same opening and closing time — open 24 hours.'
              : `Open ${hhmmLabel(f.opensAt)} – ${hhmmLabel(f.closesAt)}${f.closesAt < f.opensAt ? ' (past midnight)' : ''}. Set both to the same time to stay open 24 hours.`}
          </p>

          <h3 className="mt-8 flex items-center gap-2 text-base font-bold text-ink">
            <Truck className="h-4 w-4 text-brand-600" /> Delivery
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Fastest delivery" error={errors.minDeliveryTime}>
              <Input type="number" inputMode="numeric" min={5} max={240} value={f.minDeliveryTime} onChange={(e) => set('minDeliveryTime', e.target.value)} suffix="min" invalid={!!errors.minDeliveryTime} />
            </Field>
            <Field label="Slowest delivery" error={errors.maxDeliveryTime}>
              <Input type="number" inputMode="numeric" min={5} max={300} value={f.maxDeliveryTime} onChange={(e) => set('maxDeliveryTime', e.target.value)} suffix="min" invalid={!!errors.maxDeliveryTime} />
            </Field>
            <Field label="Minimum order" error={errors.minimumOrder} hint="0 = no minimum" className="sm:col-span-2">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={f.minimumOrder}
                onChange={(e) => set('minimumOrder', e.target.value)}
                icon={<span className="text-sm font-semibold">{currencySymbol()}</span>}
                invalid={!!errors.minimumOrder}
              />
            </Field>
          </div>
        </section>

        <section>
          <h3 className="flex items-center gap-2 text-base font-bold text-ink">
            <ShoppingBag className="h-4 w-4 text-brand-600" /> Order types
          </h3>
          <p className="mt-0.5 text-sm text-muted">Choose how customers can receive their orders.</p>
          <div className="mt-4 space-y-3">
            <ToggleCard icon={<Bike />} title="Home delivery" description="Riders pick up orders from your store" checked={f.delivery} onChange={(v) => set('delivery', v)} />
            <ToggleCard icon={<ShoppingBag />} title="Takeaway" description="Customers collect orders at your store" checked={f.takeaway} onChange={(v) => set('takeaway', v)} />
            <ToggleCard
              icon={<CalendarClock />}
              title="Scheduled orders"
              description={settings.scheduleOrderEnabled ? 'Let customers order ahead for a later time' : 'Scheduled ordering is currently turned off for the platform'}
              checked={f.scheduleOrder}
              onChange={(v) => set('scheduleOrder', v)}
              disabled={!settings.scheduleOrderEnabled && !f.scheduleOrder}
            />
            <ToggleCard
              icon={<Truck />}
              title="Free delivery"
              description="Customers pay no delivery fee — it’s deducted from your earnings instead"
              checked={f.freeDelivery}
              onChange={(v) => set('freeDelivery', v)}
            />
            {errors.types && <p className="text-xs font-medium text-rose-600">{errors.types}</p>}
          </div>

          {isFood && (
            <>
              <h3 className="mt-8 flex items-center gap-2 text-base font-bold text-ink">
                <Leaf className="h-4 w-4 text-brand-600" /> Food type
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ToggleCard icon={<Leaf />} title="Veg" description="You serve vegetarian dishes" checked={f.veg} onChange={(v) => set('veg', v)} />
                <ToggleCard icon={<Utensils />} title="Non-veg" description="You serve meat, fish or eggs" checked={f.nonVeg} onChange={(v) => set('nonVeg', v)} />
              </div>
              {errors.food && <p className="mt-2 text-xs font-medium text-rose-600">{errors.food}</p>}
            </>
          )}
        </section>
      </div>
      <SaveBar dirty={!same(f, initial)} saving={saving} onSave={onSave} onReset={() => setF(initial)} />
    </Card>
  );
}

// ---------------------------------------------------------------- bank

function BankTab({ store }: { store: PrivateStore }) {
  const { save, saving } = useSaveStore();
  const initial = useMemo(
    () => ({ bankName: store.bankInfo?.bankName || '', accountName: store.bankInfo?.accountName || '', accountNumber: store.bankInfo?.accountNumber || '' }),
    [store],
  );
  const [f, setF] = useState(initial);
  const [touched, setTouched] = useState(false);
  const errors: Record<string, string> = {};
  if (f.bankName.trim().length < 2) errors.bankName = 'Enter your bank name';
  if (f.accountName.trim().length < 2) errors.accountName = 'Enter the account holder’s name';
  if (f.accountNumber.trim().length < 4) errors.accountNumber = 'Enter the account number';
  const err = (k: string) => (touched ? errors[k] : undefined);

  const onSave = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    await save({ bankInfo: { bankName: f.bankName.trim(), accountName: f.accountName.trim(), accountNumber: f.accountNumber.trim() } }, 'Bank account saved');
  };
  const onRemove = async () => {
    const ok = await confirm({
      title: 'Remove bank account?',
      message: 'You’ll need to add it again before requesting a withdrawal.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    const s = await save({ bankInfo: null }, 'Bank account removed');
    if (s) {
      setF({ bankName: '', accountName: '', accountNumber: '' });
      setTouched(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader
          title="Payout account"
          subtitle="Withdrawals from your wallet are paid to this account."
          action={
            store.bankInfo && (
              <Button variant="danger-soft" size="sm" onClick={onRemove} disabled={saving}>
                Remove
              </Button>
            )
          }
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Bank name" required error={err('bankName')} className="sm:col-span-2">
            <Input value={f.bankName} onChange={(e) => setF((p) => ({ ...p, bankName: e.target.value }))} icon={<Landmark />} placeholder="e.g. Chase Bank" invalid={!!err('bankName')} />
          </Field>
          <Field label="Account holder" required error={err('accountName')}>
            <Input value={f.accountName} onChange={(e) => setF((p) => ({ ...p, accountName: e.target.value }))} placeholder="Name on the account" invalid={!!err('accountName')} />
          </Field>
          <Field label="Account number" required error={err('accountNumber')}>
            <Input value={f.accountNumber} onChange={(e) => setF((p) => ({ ...p, accountNumber: e.target.value }))} placeholder="Account number / IBAN" invalid={!!err('accountNumber')} />
          </Field>
        </div>
        <SaveBar
          dirty={!same(f, initial)}
          saving={saving}
          onSave={onSave}
          onReset={() => {
            setF(initial);
            setTouched(false);
          }}
        />
      </Card>
      <Card className="h-fit">
        <CardHeader title="Wallet" />
        <p className="text-sm text-muted">Current balance</p>
        <p className="text-2xl font-bold text-ink">{money(store.walletBalance)}</p>
        <p className="mt-3 text-xs text-muted">Request a payout once your bank account is set up.</p>
        <LinkButton to="/vendor/wallet" variant="outline" size="sm" className="mt-4">
          Go to wallet
        </LinkButton>
      </Card>
    </div>
  );
}
