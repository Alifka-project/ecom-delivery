import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Banknote, Check, Circle, Clock, CreditCard, LockKeyhole, Navigation, Package, PackageCheck, Phone, RefreshCw, ShieldCheck, TriangleAlert, UserRound,
  Wallet, Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { km, money } from '@/lib/format';
import { invalidateOrderData } from '@/lib/queryClient';
import type { PaymentMethod, PlaceOrderResponse } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useDebounce } from '@/hooks/useUtils';
import { loginPath } from '@/routes/guards';
import { useAuth } from '@/store/auth';
import { useGeo } from '@/store/geo';
import { shortAddress, useAddresses } from '@/components/shop';
import { Button, Card, Chip, EmptyState, Field, Input, LinkButton, RadioCards, Skeleton, Textarea, type RadioCardOption } from '@/components/ui';
import { cleanErrorMessage, focusFirstError, type FieldErrors } from '../account/forms';
import { HeroDecor, redirectToPayment, useAccountSummary } from '../account/helpers';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  CategoryGrid, FieldError, PointField, PointPickerModal, RouteMap, SavedAddressChips, StepCard, pointFromAddress, pointFromLocation, type ParcelPoint,
} from './parts';

type Role = 'sender' | 'receiver';
type Payer = 'sender' | 'receiver';

interface Party {
  name: string;
  phone: string;
  details: string;
  point: ParcelPoint | null;
}

interface Draft {
  categoryId: number | null;
  sender: Party;
  receiver: Party;
  chargePayer: Payer;
  note: string;
  tip: number;
  paymentMethod: PaymentMethod | null;
}

interface ParcelQuote {
  distanceKm: number;
  deliveryFee: number;
  tip: number;
  total: number;
  paymentMethods: Record<PaymentMethod, boolean>;
  zone: { id: number; name: string } | null;
  errors: string[];
}

const DRAFT_KEY = 'martly-parcel-draft';
const TIP_PRESETS = [0, 1, 2, 3, 5];
const FIELD_ORDER = ['category', 'sender.point', 'sender.name', 'sender.phone', 'receiver.point', 'receiver.name', 'receiver.phone', 'payment'];

const emptyParty = (): Party => ({ name: '', phone: '', details: '', point: null });
const freshDraft = (): Draft => ({ categoryId: null, sender: emptyParty(), receiver: emptyParty(), chargePayer: 'sender', note: '', tip: 0, paymentMethod: null });

/** The draft survives the sign-in round trip (guests can fill the form, then sign in to book). */
function loadDraft(): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return freshDraft();
    const d = JSON.parse(raw) as Partial<Draft>;
    const base = freshDraft();
    return { ...base, ...d, sender: { ...base.sender, ...d.sender }, receiver: { ...base.receiver, ...d.receiver } };
  } catch {
    return freshDraft();
  }
}
const clearDraft = () => {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable */
  }
};

export default function ParcelPage() {
  const { settings, parcelCategories, modules } = useAppConfig();
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  useDocumentTitle('Send a parcel');
  const location = useGeo((s) => s.location);
  const addresses = useAddresses();
  const summary = useAccountSummary();
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [picking, setPicking] = useState<Role | null>(null);
  const [customTip, setCustomTip] = useState(() => !TIP_PRESETS.includes(draft.tip));
  const [placing, setPlacing] = useState(false);
  const parcelModule = modules.find((m) => m.type === 'parcel');
  const savedAddresses = addresses.data ?? [];

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setParty = (role: Role, patch: Partial<Party>) => setDraft((d) => ({ ...d, [role]: { ...d[role], ...patch } }));
  const clearError = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? { ...e, ...Object.fromEntries(keys.map((k) => [k, ''])) } : e));

  // Persist the draft for this browser session.
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage unavailable */
    }
  }, [draft]);

  // Drop a stored category that's no longer offered.
  useEffect(() => {
    if (draft.categoryId && !parcelCategories.some((c) => c.id === draft.categoryId)) set({ categoryId: null });
  }, [parcelCategories]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sender contact defaults to the signed-in user.
  useEffect(() => {
    if (!user) return;
    setDraft((d) =>
      d.sender.name && d.sender.phone ? d : { ...d, sender: { ...d.sender, name: d.sender.name || user.name, phone: d.sender.phone || user.phone || '' } },
    );
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pickup defaults to the current delivery location, else the default saved address.
  const pickupPrefilled = useRef(false);
  useEffect(() => {
    if (pickupPrefilled.current) return;
    if (draft.sender.point) {
      pickupPrefilled.current = true;
      return;
    }
    if (token && !addresses.isFetched) return;
    pickupPrefilled.current = true;
    const list = addresses.data ?? [];
    const saved = location ? list.find((a) => a.id === location.addressId) : list.find((a) => a.isDefault) ?? list[0];
    if (saved) setParty('sender', { point: pointFromAddress(saved), details: saved.details ?? '' });
    else if (location) setParty('sender', { point: pointFromLocation(location) });
  }, [token, addresses.isFetched, addresses.data, location, draft.sender.point]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ live quote
  const { categoryId, sender, receiver, tip, chargePayer } = draft;
  const quoteInput = useMemo(
    () =>
      categoryId && sender.point && receiver.point
        ? {
            parcelCategoryId: categoryId,
            sender: { lat: sender.point.lat, lng: sender.point.lng },
            receiver: { lat: receiver.point.lat, lng: receiver.point.lng },
            tip: settings.tipsEnabled ? tip : 0,
          }
        : null,
    [categoryId, sender.point, receiver.point, tip, settings.tipsEnabled],
  );
  const debounced = useDebounce(quoteInput, 350);
  const quoteQ = useQuery({
    queryKey: ['parcel', 'quote', debounced],
    queryFn: () => api.post<ParcelQuote>('/parcel/preview', debounced),
    enabled: !!token && !!debounced,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const quote = quoteInput && token ? quoteQ.data : undefined;
  const quoteUpdating = !!quoteInput && !!token && (quoteInput !== debounced || quoteQ.isFetching);

  // ------------------------------------------------------------------ payment
  const receiverPays = chargePayer === 'receiver';
  const pm = quote?.paymentMethods;
  const total = quote?.total ?? 0;
  const balance = summary.data?.walletBalance ?? user?.walletBalance ?? 0;
  const enabledBySettings: Record<PaymentMethod, boolean> = { cod: settings.codEnabled, wallet: settings.walletEnabled, digital: settings.digitalPaymentEnabled };
  const methodOk = (m: PaymentMethod) => {
    if (!enabledBySettings[m]) return false;
    if (receiverPays && m !== 'cod') return false;
    if (pm && !pm[m]) return false;
    if (m === 'wallet' && (!token || (quote && balance + 1e-9 < total))) return false;
    return true;
  };

  useEffect(() => {
    if (receiverPays) {
      const next = methodOk('cod') ? 'cod' : null;
      if (draft.paymentMethod !== next) set({ paymentMethod: next });
    } else if (draft.paymentMethod && !methodOk(draft.paymentMethod)) {
      set({ paymentMethod: null });
    }
  }, [receiverPays, pm?.cod, pm?.wallet, pm?.digital, balance, total, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const paymentOptions: RadioCardOption<PaymentMethod>[] = [];
  if (settings.codEnabled) {
    paymentOptions.push({
      value: 'cod',
      label: receiverPays ? 'Cash on delivery' : 'Cash',
      description: receiverPays ? 'The receiver pays the rider in cash at drop-off' : 'Pay the rider in cash',
      icon: <Banknote className="h-5 w-5" />,
      disabled: !methodOk('cod'),
    });
  }
  const walletShort = settings.walletEnabled && !receiverPays && !!token && !!quote && balance + 1e-9 < total;
  if (settings.walletEnabled) {
    const short = quote && balance < total;
    paymentOptions.push({
      value: 'wallet',
      label: 'Wallet',
      description: receiverPays
        ? 'Not available when the receiver pays'
        : !token
          ? 'Sign in to pay with your wallet'
          : `Balance ${money(balance)}${short ? ` · ${money(total - balance)} short` : ''}`,
      icon: <Wallet className="h-5 w-5" />,
      disabled: !methodOk('wallet'),
    });
  }
  if (settings.digitalPaymentEnabled) {
    paymentOptions.push({
      value: 'digital',
      label: 'Card / online',
      description: receiverPays ? 'Not available when the receiver pays' : 'Pay securely online before pickup',
      icon: <CreditCard className="h-5 w-5" />,
      disabled: !methodOk('digital'),
    });
  }

  // ------------------------------------------------------------------ actions
  const selectSaved = (role: Role, a: (typeof savedAddresses)[number]) => {
    setDraft((d) => {
      const p = d[role];
      return {
        ...d,
        [role]: {
          ...p,
          point: pointFromAddress(a),
          details: a.details ?? '',
          name: p.name || a.contactName,
          phone: p.phone || a.contactPhone,
        },
      };
    });
    clearError(`${role}.point`, `${role}.name`, `${role}.phone`);
  };

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    if (!draft.categoryId) e.category = 'Choose what you are sending';
    for (const role of ['sender', 'receiver'] as const) {
      const p = draft[role];
      if (!p.point) e[`${role}.point`] = role === 'sender' ? 'Set the pickup location' : 'Set the drop-off location';
      if (p.name.trim().length < 2) e[`${role}.name`] = `Enter the ${role}'s name`;
      if (p.phone.replace(/\D/g, '').length < 6) e[`${role}.phone`] = `Enter the ${role}'s phone number`;
    }
    if (!draft.paymentMethod) e.payment = receiverPays && !methodOk('cod') ? 'Cash on delivery isn’t available here, so the receiver can’t pay' : 'Choose how to pay';
    return e;
  };

  const place = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e, FIELD_ORDER);
      toast.error('Please complete the highlighted details');
      return;
    }
    if (!quote || quoteUpdating) return;
    if (quote.errors.length) {
      toast.error(quote.errors[0]);
      return;
    }
    const point = (p: Party) => ({
      name: p.name.trim(),
      phone: p.phone.trim(),
      address: p.point!.address.trim().slice(0, 300),
      details: p.details.trim() || null,
      lat: p.point!.lat,
      lng: p.point!.lng,
    });
    setPlacing(true);
    try {
      const res = await api.post<PlaceOrderResponse>('/parcel', {
        parcelCategoryId: draft.categoryId,
        sender: point(draft.sender),
        receiver: point(draft.receiver),
        chargePayer: draft.chargePayer,
        paymentMethod: draft.paymentMethod,
        note: draft.note.trim() || null,
        tip: settings.tipsEnabled ? draft.tip : 0,
      });
      clearDraft();
      void invalidateOrderData();
      if (res.payment) {
        redirectToPayment(res.payment, navigate);
        return;
      }
      toast.success(`Parcel #${res.order.code} booked`, { description: "We're finding a rider near the pickup point." });
      navigate(`/orders/${res.order.id}`);
    } catch (err) {
      const msg = cleanErrorMessage(err);
      if (/wallet|payment|cash/i.test(msg)) setErrors((x) => ({ ...x, payment: msg }));
      toast.error(msg);
      setPlacing(false);
    }
  };

  if (!parcelModule || !parcelCategories.length) {
    return (
      <div className="page-container py-6 lg:py-8">
        <Card>
          <EmptyState
            icon={<Package />}
            title="Parcel delivery isn't available right now"
            description="We're not taking parcel bookings at the moment. Please check back soon."
            action={<LinkButton to="/">Back to shopping</LinkButton>}
          />
        </Card>
      </div>
    );
  }

  const category = parcelCategories.find((c) => c.id === categoryId) ?? null;
  const partyDone = (p: Party) => !!p.point && p.name.trim().length >= 2 && p.phone.replace(/\D/g, '').length >= 6;
  const minCharge = category?.minCharge ?? settings.parcelMinCharge;
  const perKm = category?.perKmCharge ?? settings.parcelPerKmCharge;

  return (
    <div className="page-container py-6 lg:py-8">
      <Hero minCharge={Math.min(...parcelCategories.map((c) => c.minCharge ?? settings.parcelMinCharge))} verification={settings.deliveryVerification} />

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          <StepCard id="category" n={1} title="What are you sending?" subtitle="Pick the closest match — it helps the rider come prepared." done={!!categoryId}>
            <CategoryGrid
              categories={parcelCategories}
              value={categoryId}
              settings={settings}
              onChange={(id) => {
                set({ categoryId: id });
                clearError('category');
              }}
            />
            <FieldError>{errors.category}</FieldError>
          </StepCard>

          {(['sender', 'receiver'] as const).map((role, i) => {
            const p = draft[role];
            const isSender = role === 'sender';
            return (
              <StepCard
                key={role}
                id={isSender ? 'pickup' : 'dropoff'}
                n={i + 2}
                title={isSender ? 'Pickup' : 'Drop-off'}
                subtitle={isSender ? 'Where should the rider collect the parcel?' : 'Where is it going, and who receives it?'}
                done={partyDone(p)}
                aside={
                  !isSender &&
                  user && (
                    <button
                      type="button"
                      onClick={() => {
                        setParty('receiver', { name: user.name, phone: user.phone ?? '' });
                        clearError('receiver.name', 'receiver.phone');
                      }}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      It's for me
                    </button>
                  )
                }
              >
                {token && savedAddresses.length > 0 && (
                  <SavedAddressChips addresses={savedAddresses} activeId={p.point?.addressId} onSelect={(a) => selectSaved(role, a)} onMap={() => setPicking(role)} />
                )}
                <PointField
                  id={`${role}-point`}
                  point={p.point}
                  placeholder={isSender ? 'Set the pickup location' : 'Set the drop-off location'}
                  requireZone={isSender}
                  error={errors[`${role}.point`]}
                  onPick={() => setPicking(role)}
                />
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label={isSender ? 'Sender name' : 'Receiver name'} required error={errors[`${role}.name`]} htmlFor={`${role}-name`}>
                    <Input
                      id={`${role}-name`}
                      icon={<UserRound />}
                      value={p.name}
                      maxLength={80}
                      autoComplete={isSender ? 'name' : 'off'}
                      invalid={!!errors[`${role}.name`]}
                      onChange={(e) => {
                        setParty(role, { name: e.target.value });
                        clearError(`${role}.name`);
                      }}
                      placeholder={isSender ? 'Your name' : "Receiver's full name"}
                    />
                  </Field>
                  <Field label={isSender ? 'Sender phone' : 'Receiver phone'} required error={errors[`${role}.phone`]} htmlFor={`${role}-phone`}>
                    <Input
                      id={`${role}-phone`}
                      type="tel"
                      icon={<Phone />}
                      value={p.phone}
                      maxLength={20}
                      autoComplete={isSender ? 'tel' : 'off'}
                      invalid={!!errors[`${role}.phone`]}
                      onChange={(e) => {
                        setParty(role, { phone: e.target.value });
                        clearError(`${role}.phone`);
                      }}
                      placeholder="+1 555 000 0000"
                    />
                  </Field>
                  <Field label="Floor, apartment or landmark" className="sm:col-span-2" hint={isSender ? 'Helps the rider find you quickly' : 'Helps the rider find the receiver'}>
                    <Input value={p.details} maxLength={200} onChange={(e) => setParty(role, { details: e.target.value })} placeholder="e.g. 3rd floor, blue door, reception desk" />
                  </Field>
                </div>
              </StepCard>
            );
          })}

          <StepCard id="payer" n={4} title="Who pays for the delivery?" done>
            <RadioCards<Payer>
              value={chargePayer}
              onChange={(v) => set({ chargePayer: v })}
              columns={2}
              options={[
                { value: 'sender', label: 'I pay (sender)', description: 'Cash, wallet or card', icon: <UserRound className="h-5 w-5" /> },
                {
                  value: 'receiver',
                  label: 'Receiver pays',
                  description: settings.codEnabled ? 'Cash on delivery only' : 'Needs cash on delivery, unavailable now',
                  icon: <PackageCheck className="h-5 w-5" />,
                  disabled: !settings.codEnabled,
                },
              ]}
            />
          </StepCard>

          <StepCard id="extras" n={5} title="Notes for the rider" subtitle="Optional — anything that makes the handover smoother." done={!!draft.note.trim() || draft.tip > 0}>
            <Textarea
              value={draft.note}
              maxLength={500}
              rows={3}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="e.g. Fragile — keep it upright. Call the receiver on arrival."
            />
            {settings.tipsEnabled && (
              <div className="mt-4">
                <p className="mb-2 text-[13px] font-semibold text-slate-700">
                  Tip your rider <span className="font-normal text-muted">· 100% goes to them</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {TIP_PRESETS.map((v) => (
                    <Chip
                      key={v}
                      active={!customTip && draft.tip === v}
                      onClick={() => {
                        setCustomTip(false);
                        set({ tip: v });
                      }}
                    >
                      {v === 0 ? 'No tip' : money(v)}
                    </Chip>
                  ))}
                  <Chip
                    active={customTip}
                    onClick={() => {
                      if (customTip) return;
                      setCustomTip(true);
                      set({ tip: 0 });
                    }}
                  >
                    Other
                  </Chip>
                </div>
                {customTip && <CustomTipInput value={draft.tip} onChange={(v) => set({ tip: v })} />}
              </div>
            )}
          </StepCard>

          <StepCard id="payment" n={6} title="Payment method" subtitle={receiverPays ? 'The receiver settles the delivery fee in cash.' : 'Choose how you want to pay for this delivery.'} done={!!draft.paymentMethod}>
            {paymentOptions.length ? (
              <RadioCards<PaymentMethod>
                value={draft.paymentMethod}
                onChange={(m) => {
                  set({ paymentMethod: m });
                  clearError('payment');
                }}
                options={paymentOptions}
              />
            ) : (
              <p className="text-sm text-muted">No payment methods are available right now.</p>
            )}
            {walletShort && (
              <p className="mt-2.5 text-xs text-muted">
                Not enough in your wallet for this delivery.{' '}
                <Link to="/account/wallet" className="font-semibold text-brand-700 hover:underline">
                  Top up your wallet
                </Link>
              </p>
            )}
            <FieldError>{errors.payment}</FieldError>
          </StepCard>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="text-base font-bold text-ink">Delivery summary</h2>
              {category && <span className="truncate text-xs font-semibold text-muted">{category.name}</span>}
            </div>
            {sender.point && receiver.point && <RouteMap from={sender.point} to={receiver.point} className="h-40! rounded-none!" />}
            <div className="space-y-4 p-5">
              <RouteLine from={sender.point} to={receiver.point} />

              {!token ? (
                <div className="rounded-2xl bg-brand-50 p-4 text-center">
                  <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-700 shadow-soft">
                    <LockKeyhole className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-sm font-bold text-ink">Sign in to see your price and book</p>
                  <p className="mt-1 text-xs text-muted">
                    {category ? `${category.name}: from ${money(minCharge)}, then ${money(perKm)}/km.` : `Deliveries start from ${money(settings.parcelMinCharge)}.`} We'll keep
                    what you've entered.
                  </p>
                  <LinkButton to={loginPath('/parcel')} full className="mt-4">
                    Sign in to book
                  </LinkButton>
                  <Link to={`/signup?next=${encodeURIComponent('/parcel')}`} className="mt-2.5 inline-block text-sm font-semibold text-brand-700 hover:underline">
                    New here? Create an account
                  </Link>
                </div>
              ) : !quoteInput ? (
                <div className="rounded-2xl border border-dashed border-line p-4">
                  <ul className="space-y-2.5 text-sm">
                    <ChecklistItem done={!!categoryId}>Choose a parcel type</ChecklistItem>
                    <ChecklistItem done={!!sender.point}>Set the pickup location</ChecklistItem>
                    <ChecklistItem done={!!receiver.point}>Set the drop-off location</ChecklistItem>
                  </ul>
                  <p className="mt-3 text-xs text-muted">Your price appears here as soon as these are set.</p>
                </div>
              ) : quoteQ.isError && !quote ? (
                <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
                  <p className="font-semibold">Couldn't get a price</p>
                  <p className="mt-0.5 text-rose-600">{cleanErrorMessage(quoteQ.error)}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => quoteQ.refetch()} leftIcon={<RefreshCw className="h-4 w-4" />}>
                    Try again
                  </Button>
                </div>
              ) : !quote ? (
                <div className="space-y-3">
                  <Skeleton className="h-4" />
                  <Skeleton className="h-4" />
                  <Skeleton className="h-6" />
                </div>
              ) : (
                <div className={cn('space-y-4 transition-opacity', quoteUpdating && 'opacity-60')}>
                  <dl className="space-y-2.5 text-sm">
                    <Row label="Distance">{km(quote.distanceKm)}</Row>
                    <Row label="Delivery fee">{money(quote.deliveryFee)}</Row>
                    {quote.tip > 0 && <Row label="Rider tip">{money(quote.tip)}</Row>}
                    <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
                      <dt className="font-bold text-ink">Total</dt>
                      <dd className="text-xl font-extrabold tracking-tight text-ink">{money(quote.total)}</dd>
                    </div>
                    <p className="text-xs text-muted">
                      {receiverPays
                        ? 'Paid by the receiver in cash at drop-off.'
                        : draft.paymentMethod === 'cod'
                          ? 'You pay the rider in cash.'
                          : draft.paymentMethod === 'wallet'
                            ? 'Paid from your wallet balance.'
                            : draft.paymentMethod === 'digital'
                              ? "You'll pay online before the rider is dispatched."
                              : 'Choose a payment method to continue.'}
                    </p>
                  </dl>
                  {quote.errors.length > 0 && (
                    <div className="flex gap-2.5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <ul className="space-y-1">
                        {quote.errors.map((er) => (
                          <li key={er}>{er}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {token && (
                <>
                  <Button
                    full
                    size="lg"
                    onClick={place}
                    loading={placing}
                    disabled={quoteUpdating || !!quote?.errors.length || (!!quoteInput && !quote)}
                  >
                    {quoteUpdating ? 'Updating price…' : quote ? `Book delivery · ${money(quote.total)}` : 'Book delivery'}
                  </Button>
                  <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
                    <Navigation className="h-3.5 w-3.5" />
                    Track your rider live once they accept.
                  </p>
                </>
              )}
            </div>
          </Card>
        </aside>
      </div>

      {picking && (
        <PointPickerModal
          key={picking}
          title={picking === 'sender' ? 'Pickup location' : 'Drop-off location'}
          description={picking === 'sender' ? 'Place the pin where the rider should collect the parcel.' : 'Place the pin where the parcel should be delivered.'}
          initial={draft[picking].point ?? (picking === 'receiver' ? draft.sender.point : null)}
          autoLocate={picking === 'sender'}
          onClose={() => setPicking(null)}
          onConfirm={(pt) => {
            setParty(picking, { point: pt });
            clearError(`${picking}.point`);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

function Hero({ minCharge, verification }: { minCharge: number; verification: boolean }) {
  const features: Array<{ icon: ReactNode; label: string }> = [
    { icon: <Navigation className="h-3.5 w-3.5" />, label: 'Live tracking' },
    { icon: <Zap className="h-3.5 w-3.5" />, label: 'Fast pickup' },
    { icon: <ShieldCheck className="h-3.5 w-3.5" />, label: verification ? 'Code-verified handover' : 'Careful handling' },
    { icon: <Banknote className="h-3.5 w-3.5" />, label: `From ${money(minCharge)}` },
  ];
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 px-5 py-8 text-white shadow-lift sm:px-8 sm:py-10">
      <HeroDecor />
      <div className="relative grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Package className="h-3.5 w-3.5" /> Parcel delivery
          </span>
          <h1 className="mt-3 text-balance text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">Send anything across town — picked up in minutes</h1>
          <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
            Documents, gifts, groceries or gadgets. A nearby rider collects your parcel and you follow the whole trip live until it's handed over.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {features.map((f) => (
              <span key={f.label} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-white/15">
                {f.icon}
                {f.label}
              </span>
            ))}
          </div>
        </div>
        <div className="hidden md:block">
          <div className="relative h-36 w-36">
            <span className="absolute inset-0 rounded-[2rem] bg-white/10 ring-1 ring-inset ring-white/20" />
            <span className="absolute inset-4 flex items-center justify-center rounded-3xl bg-white text-brand-700 shadow-lift">
              <Package className="h-12 w-12" strokeWidth={1.6} />
            </span>
            <span className="absolute -bottom-3 -left-5 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink shadow-lift">
              <Clock className="h-3.5 w-3.5 text-brand-600" /> On the way
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function RouteLine({ from, to }: { from: ParcelPoint | null; to: ParcelPoint | null }) {
  return (
    <ol className="relative space-y-3 pl-6">
      <span aria-hidden className="absolute bottom-3 left-[6px] top-3 border-l-2 border-dotted border-slate-300" />
      <li className="relative min-w-0">
        <span aria-hidden className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-[3px] border-ink bg-white" />
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Pickup</p>
        <p className={cn('truncate text-sm font-semibold', from ? 'text-ink' : 'text-slate-400')}>{from ? shortAddress(from.address) : 'Not set yet'}</p>
      </li>
      <li className="relative min-w-0">
        <span aria-hidden className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-[3px] border-brand-600 bg-white" />
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Drop-off</p>
        <p className={cn('truncate text-sm font-semibold', to ? 'text-ink' : 'text-slate-400')}>{to ? shortAddress(to.address) : 'Not set yet'}</p>
      </li>
    </ol>
  );
}

function ChecklistItem({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className={cn('flex items-center gap-2.5', done ? 'text-ink' : 'text-muted')}>
      {done ? (
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      ) : (
        <Circle className="h-5 w-5 text-slate-300" />
      )}
      <span className={cn(done && 'line-through decoration-slate-300')}>{children}</span>
    </li>
  );
}

function CustomTipInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(value && !TIP_PRESETS.includes(value) ? String(value) : '');
  return (
    <div className="mt-3 max-w-[180px]">
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        max={1000}
        step="0.5"
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(Math.min(1000, Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100)));
        }}
        placeholder="Tip amount"
        aria-label="Tip amount"
      />
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{children}</dd>
    </div>
  );
}
