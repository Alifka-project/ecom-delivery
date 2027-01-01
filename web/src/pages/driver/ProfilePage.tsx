import { useEffect, useState, type ReactNode } from 'react';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Car, ChevronRight, Headset, IdCard, Landmark, LogOut, MapPinned, Motorbike, Pencil, Phone, Scooter, ShoppingBag, Star, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { num, plural, timeAgo, VEHICLE_LABEL } from '@/lib/format';
import type { BankInfo, DeliveryMan, Session } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { useStartChat } from '@/components/common/ChatPanel';
import { Avatar, Badge, Button, Card, confirm, EmptyState, ErrorState, Field, ImageUpload, Input, KeyValue, Modal, ProgressBar, RadioCards, Skeleton, Stars } from '@/components/ui';
import { ScreenTitle } from './components';
import { useDriverMe, useIsOnline } from './hooks';
import { driverKeys, loadLocalBank, maskAccount, sameBank, saveLocalBank, useRiderLocation, VEHICLES, type DriverMe, type DriverOrder, type DriverReview, type VehicleType } from './lib';

const VEHICLE_ICON: Record<string, ReactNode> = {
  bike: <Motorbike />,
  scooter: <Scooter />,
  bicycle: <Bike />,
  car: <Car />,
};

const ID_LABEL: Record<string, string> = { passport: 'Passport', driving_license: 'Driving licence', national_id: 'National ID' };

/** Keeps the session store and the dashboard cache in sync after the rider profile changes. */
function useApplyDriver() {
  const qc = useQueryClient();
  return (dm: DeliveryMan) => {
    useAuth.getState().setSession({ deliveryMan: dm });
    qc.setQueryData<DriverMe>(driverKeys.me, (old) => (old ? { ...old, profile: dm } : old));
  };
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const sessionDm = useAuth((s) => s.deliveryMan);
  const logout = useAuth((s) => s.logout);
  const me = useDriverMe();
  const isOnline = useIsOnline();
  const startChat = useStartChat('/driver/chat');
  const [sheet, setSheet] = useState<'profile' | 'vehicle' | 'bank' | null>(null);
  const [localBank, setLocalBank] = useState<BankInfo | null>(() => loadLocalBank());
  const dm = me.data?.profile ?? sessionDm;

  const signOut = async () => {
    const active = qc.getQueryData<DriverOrder[]>(driverKeys.active)?.length ?? me.data?.stats.activeOrders ?? 0;
    const ok = await confirm({
      title: 'Sign out?',
      message: active
        ? `You still have ${plural(active, 'active delivery', 'active deliveries')} — they stay assigned to you, so sign back in to finish them.`
        : isOnline
          ? "You'll go offline and stop receiving delivery requests."
          : 'You can sign back in any time.',
      confirmText: 'Sign out',
      tone: 'danger',
    });
    if (!ok) return;
    if (isOnline) await api.post('/driver/online', { isOnline: false }).catch(() => {});
    // Leave the rider area first so its guard doesn't bounce to the login page.
    navigate('/', { replace: true });
    useRiderLocation.setState({ pos: null, accuracy: null, at: null, error: null, watching: false });
    logout();
    for (const key of [['driver'], ['chat'], ['notifications']]) qc.removeQueries({ queryKey: key });
    toast.success('Signed out');
  };

  if (!user || !dm) {
    return me.isError ? (
      <Card padded={false}>
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      </Card>
    ) : (
      <div className="space-y-4">
        <Skeleton className="h-64 rounded-2xl!" />
        <Skeleton className="h-24 rounded-2xl!" />
        <Skeleton className="h-24 rounded-2xl!" />
      </div>
    );
  }

  const bank = localBank && !sameBank(localBank, dm.bankInfo) ? localBank : dm.bankInfo;
  const bankIsLocal = !!localBank && !sameBank(localBank, dm.bankInfo);

  return (
    <div className="space-y-4">
      <ScreenTitle title="Profile" subtitle="Your account, vehicle and payouts" />

      <Card padded={false} className="overflow-hidden">
        <div className="h-20 bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800" />
        <div className="-mt-10 px-4 pb-4">
          <div className="flex items-end justify-between gap-3">
            <Avatar src={user.avatar} name={user.name} size={84} className="ring-4 ring-white" />
            <Button variant="outline" onClick={() => setSheet('profile')} leftIcon={<Pencil className="h-4 w-4" />}>
              Edit
            </Button>
          </div>
          <p className="mt-3 text-xl font-extrabold tracking-tight text-ink">{user.name}</p>
          <p className="truncate text-sm text-muted">{[user.phone, user.email].filter(Boolean).join(' · ')}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="green" dot>
              Verified rider
            </Badge>
            {dm.zone && <Badge tone="gray">{dm.zone.name}</Badge>}
            <Badge tone={isOnline ? 'green' : 'gray'}>{isOnline ? 'Online' : 'Offline'}</Badge>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line border-t border-line py-3 text-center">
          <div className="min-w-0 px-2">
            <p className="text-lg font-extrabold text-ink">{num(dm.orderCount)}</p>
            <p className="text-[11px] font-medium text-muted">Deliveries</p>
          </div>
          <div className="min-w-0 px-2">
            <p className="flex items-center justify-center gap-1 text-lg font-extrabold text-ink">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {dm.rating ? dm.rating.toFixed(1) : 'New'}
            </p>
            <p className="text-[11px] font-medium text-muted">{plural(dm.ratingCount, 'rating')}</p>
          </div>
          <div className="min-w-0 px-2">
            <p className="text-lg font-extrabold text-ink">{dayjs(dm.createdAt).format('MMM YYYY')}</p>
            <p className="text-[11px] font-medium text-muted">Member since</p>
          </div>
        </div>
      </Card>

      <SettingRow
        icon={VEHICLE_ICON[dm.vehicleType] || <Motorbike />}
        title="Vehicle"
        value={[VEHICLE_LABEL[dm.vehicleType] || dm.vehicleType, dm.vehicleNumber].filter(Boolean).join(' · ')}
        onClick={() => setSheet('vehicle')}
      />
      <SettingRow
        icon={<Landmark />}
        title="Bank account"
        value={bank?.bankName ? `${bank.bankName} ${maskAccount(bank.accountNumber)}` : 'Add your bank details'}
        hint={bankIsLocal ? 'Saved on this device · used for your next withdrawal' : bank?.accountName || 'Where your withdrawals are sent'}
        onClick={() => setSheet('bank')}
      />

      <Card padded={false} className="px-4 py-1">
        <KeyValue
          rows={[
            [
              <span className="flex items-center gap-2">
                <MapPinned className="h-4 w-4" /> Zone
              </span>,
              dm.zone?.name || '—',
            ],
            [
              <span className="flex items-center gap-2">
                <Phone className="h-4 w-4" /> Phone
              </span>,
              user.phone || '—',
            ],
            !!dm.identityType && [
              <span className="flex items-center gap-2">
                <IdCard className="h-4 w-4" /> {ID_LABEL[dm.identityType] || 'ID'}
              </span>,
              maskAccount(dm.identityNumber || '') || '—',
            ],
          ]}
        />
      </Card>

      <ReviewsCard rating={dm.rating} count={dm.ratingCount} />

      <Card padded={false} className="divide-y divide-line overflow-hidden">
        <MenuRow icon={<Headset />} label="Help & support" onClick={() => startChat({ support: true })} />
        <MenuRow icon={<ShoppingBag />} label="Go to the storefront" onClick={() => navigate('/')} />
        <MenuRow icon={<LogOut />} label="Sign out" danger onClick={signOut} />
      </Card>

      <EditProfileSheet open={sheet === 'profile'} onClose={() => setSheet(null)} name={user.name} phone={user.phone || ''} avatar={user.avatar} />
      <VehicleSheet open={sheet === 'vehicle'} onClose={() => setSheet(null)} dm={dm} />
      <BankSheet open={sheet === 'bank'} onClose={() => setSheet(null)} initial={bank} onLocal={setLocalBank} />
    </div>
  );
}

function SettingRow({ icon, title, value, hint, onClick }: { icon: ReactNode; title: string; value: ReactNode; hint?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-4 text-left shadow-soft transition active:scale-[0.99]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-muted">{title}</span>
        <span className="block truncate text-[15px] font-semibold text-ink">{value}</span>
        {hint && <span className="block truncate text-xs text-muted">{hint}</span>}
      </span>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400">
        <Pencil className="h-4 w-4" />
      </span>
    </button>
  );
}

function MenuRow({ icon, label, onClick, danger }: { icon: ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex h-14 w-full items-center gap-3 px-4 text-left text-[15px] font-semibold transition hover:bg-slate-50 active:bg-slate-50', danger ? 'text-rose-600' : 'text-ink')}
    >
      <span className={cn('[&_svg]:h-5 [&_svg]:w-5', danger ? 'text-rose-500' : 'text-slate-500')}>{icon}</span>
      <span className="flex-1">{label}</span>
      {!danger && <ChevronRight className="h-5 w-5 text-slate-300" />}
    </button>
  );
}

function ReviewsCard({ rating, count }: { rating: number; count: number }) {
  const q = useQuery({ queryKey: driverKeys.reviews, queryFn: () => api.get<DriverReview[]>('/driver/reviews') });
  const [all, setAll] = useState(false);
  const list = q.data || [];
  const shown = all ? list : list.slice(0, 4);
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: list.filter((r) => Math.round(r.rating) === s).length }));
  return (
    <Card padded={false} className="p-4" as="section">
      <div id="reviews" className="flex items-center gap-4">
        <div className="shrink-0 text-center">
          <p className="text-4xl font-extrabold tracking-tight text-ink">{rating ? rating.toFixed(1) : '–'}</p>
          <Stars value={rating} size={13} />
          <p className="mt-0.5 text-[11px] text-muted">{plural(count, 'rating')}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          {dist.map((d) => (
            <div key={d.s} className="flex items-center gap-2 text-[11px] text-muted">
              <span className="w-2 text-right font-semibold">{d.s}</span>
              <ProgressBar value={list.length ? (d.n / list.length) * 100 : 0} tone="amber" className="h-1.5!" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-2">
        <p className="py-2 text-sm font-bold text-ink">Customer reviews</p>
        {q.isLoading ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} className="py-6!" />
        ) : list.length === 0 ? (
          <EmptyState icon={<Star />} title="No reviews yet" description="Customers can rate you after each delivery." className="py-8!" />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <Stars value={r.rating} size={13} />
                    <span className="text-[11px] text-muted">{timeAgo(r.createdAt)}</span>
                  </div>
                  {r.comment ? <p className="mt-1.5 text-sm text-slate-700">“{r.comment}”</p> : <p className="mt-1.5 text-sm italic text-slate-400">No written comment</p>}
                  <p className="mt-1 text-xs text-muted">
                    {r.user.name} · Order #{r.orderCode}
                  </p>
                </li>
              ))}
            </ul>
            {list.length > 4 && (
              <Button variant="ghost" full onClick={() => setAll((v) => !v)} className="mt-1">
                {all ? 'Show less' : `Show all ${list.length} reviews`}
              </Button>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function EditProfileSheet({ open, onClose, name, phone, avatar }: { open: boolean; onClose: () => void; name: string; phone: string; avatar: string | null }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name, phone, avatar });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setForm({ name, phone, avatar });
      setTouched(false);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = {
    name: form.name.trim().length < 2 ? 'Enter your full name' : null,
    phone: form.phone.trim() && form.phone.trim().length < 6 ? 'Enter a valid phone number' : null,
  };
  const m = useMutation({
    mutationFn: () =>
      api.put<Session>('/auth/me', {
        name: form.name.trim(),
        avatar: form.avatar,
        ...(form.phone.trim() && form.phone.trim() !== phone ? { phone: form.phone.trim() } : {}),
      }),
    onSuccess: (s) => {
      useAuth.getState().setSession(s);
      qc.invalidateQueries({ queryKey: driverKeys.me });
      toast.success('Profile updated');
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Modal open={open} onClose={m.isPending ? () => {} : onClose} size="sm" title="Edit profile">
      <form
        className="space-y-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!errors.name && !errors.phone) m.mutate();
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <ImageUpload value={form.avatar} onChange={(url) => setForm((f) => ({ ...f, avatar: url }))} label="Add photo" className="w-28" />
          <p className="text-xs text-muted">A clear face photo helps customers recognise you.</p>
        </div>
        <Field label="Full name" required error={touched && errors.name}>
          <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} icon={<UserRound />} autoComplete="name" invalid={touched && !!errors.name} />
        </Field>
        <Field label="Phone" error={touched && errors.phone} hint="Customers and stores use this number to reach you during a delivery.">
          <Input
            type="tel"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            icon={<Phone />}
            autoComplete="tel"
            invalid={touched && !!errors.phone}
          />
        </Field>
        <Button type="submit" size="lg" full loading={m.isPending}>
          Save changes
        </Button>
      </form>
    </Modal>
  );
}

function VehicleSheet({ open, onClose, dm }: { open: boolean; onClose: () => void; dm: DeliveryMan }) {
  const apply = useApplyDriver();
  const [type, setType] = useState<VehicleType>('bike');
  const [number, setNumber] = useState('');
  useEffect(() => {
    if (open) {
      setType((VEHICLES.some((v) => v.value === dm.vehicleType) ? dm.vehicleType : 'bike') as VehicleType);
      setNumber(dm.vehicleNumber || '');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMutation({
    mutationFn: () => api.put<DeliveryMan>('/driver/profile', { vehicleType: type, vehicleNumber: number.trim() || null }),
    onSuccess: (res) => {
      apply(res);
      toast.success('Vehicle updated');
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Modal open={open} onClose={m.isPending ? () => {} : onClose} size="sm" title="Your vehicle" description="Customers see this so they can spot you.">
      <form
        className="space-y-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          m.mutate();
        }}
      >
        <RadioCards<VehicleType>
          value={type}
          onChange={setType}
          columns={2}
          options={VEHICLES.map((v) => ({ value: v.value, label: v.label, icon: VEHICLE_ICON[v.value] }))}
        />
        <Field label="Plate / vehicle number" hint={type === 'bicycle' ? 'Optional for bicycles.' : undefined}>
          <Input value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} maxLength={30} placeholder="e.g. NY-4821" autoComplete="off" />
        </Field>
        <Button type="submit" size="lg" full loading={m.isPending}>
          Save vehicle
        </Button>
      </form>
    </Modal>
  );
}

function BankSheet({ open, onClose, initial, onLocal }: { open: boolean; onClose: () => void; initial: BankInfo | null | undefined; onLocal: (b: BankInfo | null) => void }) {
  const apply = useApplyDriver();
  const [form, setForm] = useState({ bankName: '', accountName: '', accountNumber: '' });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setForm({ bankName: initial?.bankName || '', accountName: initial?.accountName || '', accountNumber: initial?.accountNumber || '' });
      setTouched(false);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = {
    bankName: form.bankName.trim().length < 2 ? 'Enter your bank name' : null,
    accountName: form.accountName.trim().length < 2 ? 'Enter the account holder name' : null,
    accountNumber: form.accountNumber.trim().length < 4 ? 'Enter a valid account number' : null,
  };
  const valid = !Object.values(errors).some(Boolean);
  const m = useMutation({
    mutationFn: async () => {
      const bankInfo = { bankName: form.bankName.trim(), accountName: form.accountName.trim(), accountNumber: form.accountNumber.trim() };
      const res = await api.put<DeliveryMan>('/driver/profile', { bankInfo });
      return { res, bankInfo };
    },
    onSuccess: ({ res, bankInfo }) => {
      apply(res);
      if (sameBank(res.bankInfo, bankInfo)) {
        saveLocalBank(null);
        onLocal(null);
        toast.success('Bank details saved');
      } else {
        // The API only stores bank details with a withdrawal request — keep them for the next one.
        saveLocalBank(bankInfo);
        onLocal(bankInfo);
        toast.success('Bank details saved', { description: "They'll be used for your next withdrawal request." });
      }
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <Modal open={open} onClose={m.isPending ? () => {} : onClose} size="sm" title="Bank account" description="Withdrawals from your wallet are paid to this account.">
      <form
        className="space-y-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (valid) m.mutate();
        }}
      >
        <Field label="Bank name" required error={touched && errors.bankName}>
          <Input value={form.bankName} onChange={set('bankName')} placeholder="e.g. Chase" invalid={touched && !!errors.bankName} />
        </Field>
        <Field label="Account holder" required error={touched && errors.accountName}>
          <Input value={form.accountName} onChange={set('accountName')} placeholder="Name on the account" autoComplete="name" invalid={touched && !!errors.accountName} />
        </Field>
        <Field label="Account number" required error={touched && errors.accountNumber}>
          <Input value={form.accountNumber} onChange={set('accountNumber')} placeholder="Account number or IBAN" autoComplete="off" invalid={touched && !!errors.accountNumber} />
        </Field>
        <Button type="submit" size="lg" full loading={m.isPending} leftIcon={<Landmark className="h-5 w-5" />}>
          Save bank details
        </Button>
      </form>
    </Modal>
  );
}
