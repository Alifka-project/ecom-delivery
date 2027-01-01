import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bike, Clock, HandCoins, LayoutDashboard, Mail, Phone, Store as StoreIcon, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Session } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { reloadSession } from '@/hooks/useSession';
import { useAuth } from '@/store/auth';
import { useGeo } from '@/store/geo';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button, Card, Checkbox, Field, ImageUpload, Img, Input, RadioCards, Textarea } from '@/components/ui';
import { apiFieldErrors, cleanErrorMessage, fieldId, focusFirstError, isEmail, type FieldErrors } from '../account/forms';
import {
  ACCOUNT_FIELDS, ACCOUNT_MATCHERS, AccountFields, AlreadyPartnerCard, FormSection, HelpCard, JoinHero, SignInHint, StepsCard, SuccessCard, accountBody, emptyAccount,
  validateAccount, type AccountForm,
} from './shared';

interface StoreForm {
  name: string;
  moduleId: string;
  phone: string;
  email: string;
  address: string;
  lat: number | null;
  lng: number | null;
  zoneId: number | null;
  logo: string | null;
  cover: string | null;
  description: string;
  cuisine: string;
  minDeliveryTime: string;
  maxDeliveryTime: string;
}

const FIELD_ORDER = [
  ...ACCOUNT_FIELDS,
  'store.name',
  'store.moduleId',
  'store.phone',
  'store.email',
  'store.description',
  'store.cuisine',
  'store.minDeliveryTime',
  'store.maxDeliveryTime',
  'store.location',
  'store.address',
  'agree',
];

export default function JoinSellerPage() {
  const { settings, modules, zones } = useAppConfig();
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const store = useAuth((s) => s.store);
  const location = useGeo((s) => s.location);
  const qc = useQueryClient();
  const businessTypes = modules.filter((m) => m.type !== 'parcel');
  useDocumentTitle('Become a seller');

  const [account, setAccount] = useState<AccountForm>(emptyAccount);
  const [form, setForm] = useState<StoreForm>(() => ({
    name: '',
    moduleId: businessTypes.length === 1 ? String(businessTypes[0].id) : '',
    phone: user?.phone ?? '',
    email: user?.email ?? '',
    address: '',
    lat: null,
    lng: null,
    zoneId: null,
    logo: null,
    cover: null,
    description: '',
    cuisine: '',
    minDeliveryTime: '20',
    maxDeliveryTime: '40',
  }));
  const [addressTouched, setAddressTouched] = useState(false);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const module = businessTypes.find((m) => String(m.id) === form.moduleId);
  const isFood = module?.type === 'food';

  const clear = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? { ...e, ...Object.fromEntries(keys.map((k) => [k, ''])) } : e));
  const set = <K extends keyof StoreForm>(k: K, v: StoreForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    clear(`store.${k}`);
  };
  const setAcc = (patch: Partial<AccountForm>) => {
    setAccount((a) => ({ ...a, ...patch }));
    clear(...Object.keys(patch).map((k) => `account.${k}`));
  };

  const onPick = (p: PickedLocation) => {
    setForm((f) => ({ ...f, lat: p.lat, lng: p.lng, zoneId: p.zone?.id ?? null, address: addressTouched || !p.address ? f.address : p.address }));
    clear('store.location', ...(addressTouched ? [] : ['store.address']));
  };

  const validate = (): FieldErrors => {
    const e: FieldErrors = token ? {} : validateAccount(account);
    if (form.name.trim().length < 2) e['store.name'] = 'Enter your store name';
    if (!module) e['store.moduleId'] = 'Choose your business type';
    if (form.phone.replace(/\D/g, '').length < 6) e['store.phone'] = 'Enter the store phone number';
    if (form.email.trim() && !isEmail(form.email)) e['store.email'] = 'Enter a valid email address';
    if (form.description.length > 500) e['store.description'] = 'Keep it under 500 characters';
    if (isFood && form.cuisine.length > 120) e['store.cuisine'] = 'Keep it under 120 characters';
    const min = Number(form.minDeliveryTime);
    const max = Number(form.maxDeliveryTime);
    if (!Number.isInteger(min) || min < 5 || min > 240) e['store.minDeliveryTime'] = 'Between 5 and 240 minutes';
    if (!Number.isInteger(max) || max < 5 || max > 300) e['store.maxDeliveryTime'] = 'Between 5 and 300 minutes';
    else if (Number.isInteger(min) && max < min) e['store.maxDeliveryTime'] = 'Must be at least the minimum time';
    if (form.lat === null || form.lng === null) e['store.location'] = 'Move the map so the pin sits on your store';
    else if (!form.zoneId) e['store.location'] = 'Your store must be inside one of our delivery zones';
    if (form.address.trim().length < 3) e['store.address'] = 'Enter the store address';
    if (!agree) e.agree = 'Please accept the terms to continue';
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean)) {
      focusFirstError(e, FIELD_ORDER);
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<Partial<Session> & { token?: string }>('/join/seller', {
        ...(token ? {} : { account: accountBody(account) }),
        store: {
          name: form.name.trim(),
          moduleId: Number(form.moduleId),
          address: form.address.trim(),
          lat: form.lat,
          lng: form.lng,
          phone: form.phone.trim(),
          email: form.email.trim(),
          logo: form.logo,
          cover: form.cover,
          description: form.description.trim() || null,
          cuisine: isFood ? form.cuisine.trim() || null : null,
          minDeliveryTime: Number(form.minDeliveryTime),
          maxDeliveryTime: Number(form.maxDeliveryTime),
        },
      });
      useAuth.getState().setSession(res);
      void qc.invalidateQueries({ queryKey: ['me'] });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const fe = apiFieldErrors(err, [...ACCOUNT_MATCHERS, [/service (zone|area)/i, 'store.location'], [/business type/i, 'store.moduleId']]);
      if (fe['store.lat'] || fe['store.lng']) fe['store.location'] = fe['store.lat'] || fe['store.lng'];
      setErrors(fe);
      focusFirstError(fe, FIELD_ORDER);
      toast.error(cleanErrorMessage(err));
      if (/already have a store/i.test(cleanErrorMessage(err))) void reloadSession().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container py-6 lg:py-8">
      <JoinHero
        eyebrow="Become a seller"
        icon={<StoreIcon />}
        title={`Grow your business with ${settings.businessName}`}
        text="Open your online store in minutes. Sell groceries, meals, medicine or anything you make — we bring the customers and the riders."
        benefits={[
          { icon: <Users />, title: 'Reach new customers', text: `Get discovered by shoppers across ${zones.length > 1 ? `${zones.length} delivery zones` : 'the city'}.` },
          { icon: <Bike />, title: 'Delivery handled', text: 'Our rider network picks up and delivers your orders.' },
          { icon: <HandCoins />, title: 'Clear earnings', text: 'Every order is settled to your store wallet — withdraw any time.' },
          { icon: <LayoutDashboard />, title: 'Simple seller center', text: 'Manage items, stock, orders and offers from one dashboard.' },
        ]}
      />

      {done ? (
        <SuccessCard
          title="Application submitted"
          text="Thanks for applying! We'll review your store within 24 hours and notify you as soon as it's approved. Then you can add your products in the seller center and start selling."
          to="/vendor"
          cta="Check application status"
        />
      ) : store ? (
        <AlreadyPartnerCard
          icon={store.logo ? <Img src={store.logo} alt="" className="h-full w-full" /> : <StoreIcon />}
          title={store.name}
          status={store.status}
          reason={store.rejectReason}
          to="/vendor"
          cta="Open seller center"
        />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <form onSubmit={submit} noValidate className="min-w-0 space-y-5">
            {!token && (
              <FormSection title="Your account" subtitle="You'll use it to sign in to your seller center." aside={<SignInHint next="/join/seller" />}>
                <AccountFields value={account} onChange={setAcc} errors={errors} />
              </FormSection>
            )}

            <FormSection title="Store details" subtitle="This is what customers see on your store page.">
              <div className="space-y-4">
                <Field label="Store name" required error={errors['store.name']} htmlFor={fieldId('store.name')}>
                  <Input
                    id={fieldId('store.name')}
                    icon={<StoreIcon />}
                    value={form.name}
                    maxLength={80}
                    onChange={(e) => set('name', e.target.value)}
                    invalid={!!errors['store.name']}
                    placeholder="e.g. Green Basket Market"
                  />
                </Field>
                <Field label="Business type" required error={errors['store.moduleId']}>
                  <div id={fieldId('store.moduleId')} className="scroll-mt-24">
                    <RadioCards<string>
                      value={form.moduleId}
                      onChange={(v) => set('moduleId', v)}
                      columns={2}
                      options={businessTypes.map((m) => ({
                        value: String(m.id),
                        label: m.name,
                        description: m.description || undefined,
                        icon: m.icon ? <span className="text-xl leading-none">{m.icon}</span> : <StoreIcon className="h-5 w-5" />,
                      }))}
                    />
                  </div>
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Store phone" required error={errors['store.phone']} htmlFor={fieldId('store.phone')}>
                    <Input
                      id={fieldId('store.phone')}
                      type="tel"
                      icon={<Phone />}
                      value={form.phone}
                      maxLength={20}
                      onChange={(e) => set('phone', e.target.value)}
                      invalid={!!errors['store.phone']}
                      placeholder="+1 555 000 0000"
                    />
                  </Field>
                  <Field label="Store email" error={errors['store.email']} hint="Optional" htmlFor={fieldId('store.email')}>
                    <Input
                      id={fieldId('store.email')}
                      type="email"
                      icon={<Mail />}
                      value={form.email}
                      onChange={(e) => set('email', e.target.value)}
                      invalid={!!errors['store.email']}
                      placeholder="orders@yourstore.com"
                    />
                  </Field>
                </div>
                <Field
                  label="About your store"
                  error={errors['store.description']}
                  hint={`${form.description.length}/500 · What makes you special?`}
                  htmlFor={fieldId('store.description')}
                >
                  <Textarea
                    id={fieldId('store.description')}
                    value={form.description}
                    maxLength={500}
                    rows={3}
                    onChange={(e) => set('description', e.target.value)}
                    invalid={!!errors['store.description']}
                    placeholder="Fresh local produce, delivered the same day."
                  />
                </Field>
                {isFood && (
                  <Field label="Cuisine" error={errors['store.cuisine']} hint="Comma-separated, e.g. Italian, Pizza, Pasta" htmlFor={fieldId('store.cuisine')}>
                    <Input
                      id={fieldId('store.cuisine')}
                      value={form.cuisine}
                      maxLength={120}
                      onChange={(e) => set('cuisine', e.target.value)}
                      invalid={!!errors['store.cuisine']}
                      placeholder="Italian, Pizza"
                    />
                  </Field>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Min. delivery time" required error={errors['store.minDeliveryTime']} htmlFor={fieldId('store.minDeliveryTime')}>
                    <Input
                      id={fieldId('store.minDeliveryTime')}
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={240}
                      icon={<Clock />}
                      suffix="min"
                      value={form.minDeliveryTime}
                      onChange={(e) => set('minDeliveryTime', e.target.value)}
                      invalid={!!errors['store.minDeliveryTime']}
                    />
                  </Field>
                  <Field label="Max. delivery time" required error={errors['store.maxDeliveryTime']} htmlFor={fieldId('store.maxDeliveryTime')}>
                    <Input
                      id={fieldId('store.maxDeliveryTime')}
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={300}
                      icon={<Clock />}
                      suffix="min"
                      value={form.maxDeliveryTime}
                      onChange={(e) => set('maxDeliveryTime', e.target.value)}
                      invalid={!!errors['store.maxDeliveryTime']}
                    />
                  </Field>
                </div>
              </div>
            </FormSection>

            <FormSection id={fieldId('store.location')} title="Store location" subtitle="Drag the map so the pin sits on your entrance. It must be inside a highlighted delivery zone.">
              <LocationPicker value={location ? { lat: location.lat, lng: location.lng } : null} onChange={onPick} mapClassName="h-64! sm:h-80!" />
              {errors['store.location'] && <p className="mt-2 text-xs font-medium text-rose-600">{errors['store.location']}</p>}
              <Field label="Store address" required error={errors['store.address']} hint="As customers and riders should read it" htmlFor={fieldId('store.address')} className="mt-4">
                <Input
                  id={fieldId('store.address')}
                  value={form.address}
                  onChange={(e) => {
                    setAddressTouched(true);
                    set('address', e.target.value);
                  }}
                  invalid={!!errors['store.address']}
                  placeholder="Street, number, city"
                />
              </Field>
            </FormSection>

            <FormSection title="Branding" subtitle="Optional, but stores with a logo and cover get noticeably more orders.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold text-slate-700">Logo</p>
                  <ImageUpload value={form.logo} onChange={(v) => set('logo', v)} label="Upload logo" className="w-32 sm:w-full" />
                  <p className="mt-1.5 text-xs text-muted">Square, at least 300 × 300</p>
                </div>
                <div className="min-w-0">
                  <p className="mb-1.5 text-[13px] font-semibold text-slate-700">Cover image</p>
                  <ImageUpload value={form.cover} onChange={(v) => set('cover', v)} label="Upload cover" aspect="wide" />
                  <p className="mt-1.5 text-xs text-muted">Wide photo of your shop or best products · 1600 × 900</p>
                </div>
              </div>
            </FormSection>

            <Card>
              <div id="agree" className="scroll-mt-24">
                <Checkbox
                  checked={agree}
                  onChange={(v) => {
                    setAgree(v);
                    clear('agree');
                  }}
                  label={
                    <>
                      I agree to the{' '}
                      <Link to="/terms" target="_blank" className="font-semibold text-brand-700 hover:underline">
                        terms & conditions
                      </Link>{' '}
                      for sellers
                    </>
                  }
                  description="Your application is reviewed by our team before your store goes live."
                />
                {errors.agree && <p className="mt-2 text-xs font-medium text-rose-600">{errors.agree}</p>}
              </div>
              <Button type="submit" size="lg" full loading={saving} className="mt-5">
                Submit application
              </Button>
            </Card>
          </form>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
            <StepsCard
              title="How it works"
              steps={[
                { title: 'Apply in minutes', text: 'Tell us about your store and drop a pin on the map.' },
                { title: 'We review within 24 hours', text: "Our team checks your details — you'll be notified as soon as you're approved." },
                { title: 'Add your products', text: 'Set up your catalogue, prices and opening hours in the seller center.' },
                { title: 'Start selling', text: 'Accept orders, and our riders take care of delivery.' },
              ]}
            />
            <HelpCard />
          </aside>
        </div>
      )}
    </div>
  );
}
