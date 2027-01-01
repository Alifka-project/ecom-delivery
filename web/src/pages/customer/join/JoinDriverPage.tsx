import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bike, Car, Clock, Hash, IdCard, MapPin, MessageCircle, Motorbike, Scooter, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Session } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { reloadSession } from '@/hooks/useSession';
import { useAuth } from '@/store/auth';
import { useGeo } from '@/store/geo';
import { Avatar, Button, Card, Checkbox, Field, ImageUpload, Input, RadioCards, Select } from '@/components/ui';
import { apiFieldErrors, cleanErrorMessage, fieldId, focusFirstError, type FieldErrors } from '../account/forms';
import {
  ACCOUNT_FIELDS, ACCOUNT_MATCHERS, AccountFields, AlreadyPartnerCard, FormSection, HelpCard, JoinHero, SignInHint, StepsCard, SuccessCard, accountBody, emptyAccount,
  validateAccount, type AccountForm,
} from './shared';

type VehicleType = 'bicycle' | 'bike' | 'scooter' | 'car';
type IdentityType = 'national_id' | 'driving_license' | 'passport';

interface RiderForm {
  zoneId: string;
  vehicleType: VehicleType | '';
  vehicleNumber: string;
  identityType: IdentityType;
  identityNumber: string;
  identityImage: string | null;
}

const VEHICLES: Array<{ value: VehicleType; label: string; description: string; icon: ReactNode }> = [
  { value: 'bicycle', label: 'Bicycle', description: 'Short trips, no licence needed', icon: <Bike className="h-5 w-5" /> },
  { value: 'scooter', label: 'Scooter', description: 'Quick city deliveries', icon: <Scooter className="h-5 w-5" /> },
  { value: 'bike', label: 'Motorbike', description: 'Longer distances, faster trips', icon: <Motorbike className="h-5 w-5" /> },
  { value: 'car', label: 'Car', description: 'Large or bulky orders', icon: <Car className="h-5 w-5" /> },
];

const IDENTITY_TYPES: Array<{ value: IdentityType; label: string }> = [
  { value: 'national_id', label: 'National ID card' },
  { value: 'driving_license', label: 'Driving licence' },
  { value: 'passport', label: 'Passport' },
];

const FIELD_ORDER = [
  ...ACCOUNT_FIELDS,
  'driver.zoneId',
  'driver.vehicleType',
  'driver.vehicleNumber',
  'driver.identityType',
  'driver.identityNumber',
  'driver.identityImage',
  'agree',
];

export default function JoinDriverPage() {
  const { settings, zones } = useAppConfig();
  const token = useAuth((s) => s.token);
  const deliveryMan = useAuth((s) => s.deliveryMan);
  const user = useAuth((s) => s.user);
  const here = useGeo((s) => s.location);
  const qc = useQueryClient();
  useDocumentTitle('Become a delivery partner');

  const [account, setAccount] = useState<AccountForm>(emptyAccount);
  const [form, setForm] = useState<RiderForm>(() => {
    const zone = zones.find((z) => z.id === here?.zoneId) ?? (zones.length === 1 ? zones[0] : undefined);
    return { zoneId: zone ? String(zone.id) : '', vehicleType: '', vehicleNumber: '', identityType: 'national_id', identityNumber: '', identityImage: null };
  });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const motorised = form.vehicleType !== '' && form.vehicleType !== 'bicycle';

  const clear = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? { ...e, ...Object.fromEntries(keys.map((k) => [k, ''])) } : e));
  const set = <K extends keyof RiderForm>(k: K, v: RiderForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    clear(`driver.${k}`);
  };
  const setAcc = (patch: Partial<AccountForm>) => {
    setAccount((a) => ({ ...a, ...patch }));
    clear(...Object.keys(patch).map((k) => `account.${k}`));
  };

  const validate = (): FieldErrors => {
    const e: FieldErrors = token ? {} : validateAccount(account);
    if (!zones.some((z) => String(z.id) === form.zoneId)) e['driver.zoneId'] = 'Choose the zone you want to ride in';
    if (!form.vehicleType) e['driver.vehicleType'] = 'Choose your vehicle';
    if (motorised && form.vehicleNumber.trim().length < 2) e['driver.vehicleNumber'] = 'Enter your licence plate number';
    if (form.identityNumber.trim().length < 3) e['driver.identityNumber'] = 'Enter the number shown on your document';
    if (!form.identityImage) e['driver.identityImage'] = 'Upload a clear photo of your document';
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
      const res = await api.post<Partial<Session> & { token?: string }>('/join/driver', {
        ...(token ? {} : { account: accountBody(account) }),
        driver: {
          zoneId: Number(form.zoneId),
          vehicleType: form.vehicleType,
          vehicleNumber: motorised ? form.vehicleNumber.trim().toUpperCase() : form.vehicleNumber.trim() || null,
          identityType: form.identityType,
          identityNumber: form.identityNumber.trim(),
          identityImage: form.identityImage,
        },
      });
      useAuth.getState().setSession(res);
      void qc.invalidateQueries({ queryKey: ['me'] });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message = cleanErrorMessage(err);
      const fe = apiFieldErrors(err, [...ACCOUNT_MATCHERS, [/valid zone/i, 'driver.zoneId']]);
      setErrors(fe);
      focusFirstError(fe, FIELD_ORDER);
      toast.error(message);
      if (/already registered as a rider/i.test(message)) void reloadSession().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container py-6 lg:py-8">
      <JoinHero
        eyebrow="Become a delivery partner"
        icon={<Motorbike />}
        title={`Ride with ${settings.businessName} and earn on your schedule`}
        text="Deliver groceries, meals, medicine and parcels in your neighbourhood. Go online when it suits you and get paid for every trip."
        benefits={[
          { icon: <Clock />, title: 'Work when you want', text: 'Switch online whenever it suits you — no shifts and no minimum hours.' },
          { icon: <Wallet />, title: 'Paid for every trip', text: 'Delivery earnings and all of your tips land in your rider wallet.' },
          { icon: <MapPin />, title: 'Trips near you', text: 'Requests come from your own zone, with the route on the map.' },
          { icon: <MessageCircle />, title: 'Support on every trip', text: 'Chat with customers, stores and our support team in the app.' },
        ]}
      />

      {done ? (
        <SuccessCard
          title="Application submitted"
          text="Thanks for applying! We'll check your documents — usually within 24 hours — and notify you as soon as you're approved. Then open the rider app and go online to start earning."
          to="/driver"
          cta="Check application status"
        />
      ) : deliveryMan ? (
        <AlreadyPartnerCard
          icon={<Avatar src={deliveryMan.avatar ?? user?.avatar ?? null} name={user?.name ?? 'Rider'} size={64} />}
          title={user?.name ?? 'Your rider account'}
          status={deliveryMan.status}
          reason={deliveryMan.rejectReason}
          to="/driver"
          cta="Open the rider app"
        />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <form onSubmit={submit} noValidate className="min-w-0 space-y-5">
            {!token && (
              <FormSection title="Your account" subtitle="You'll use it to sign in to the rider app." aside={<SignInHint next="/join/driver" />}>
                <AccountFields value={account} onChange={setAcc} errors={errors} />
              </FormSection>
            )}

            <FormSection title="Where and how you'll ride" subtitle="You'll receive delivery requests in this zone.">
              <div className="space-y-4">
                <Field label="Delivery zone" required error={errors['driver.zoneId']} htmlFor={fieldId('driver.zoneId')}>
                  <Select
                    id={fieldId('driver.zoneId')}
                    value={form.zoneId}
                    onChange={(e) => set('zoneId', e.target.value)}
                    invalid={!!errors['driver.zoneId']}
                    placeholder="Choose a zone"
                    options={zones.map((z) => ({ value: String(z.id), label: z.name }))}
                  />
                </Field>
                <Field label="Vehicle" required error={errors['driver.vehicleType']}>
                  <div id={fieldId('driver.vehicleType')} className="scroll-mt-24">
                    <RadioCards<VehicleType>
                      value={form.vehicleType || null}
                      onChange={(v) => {
                        set('vehicleType', v);
                        if (v === 'bicycle') clear('driver.vehicleNumber');
                      }}
                      columns={2}
                      options={VEHICLES}
                    />
                  </div>
                </Field>
                {form.vehicleType !== '' && (
                  <Field
                    label={motorised ? 'Licence plate number' : 'Bike or frame number'}
                    required={motorised}
                    hint={motorised ? undefined : 'Optional'}
                    error={errors['driver.vehicleNumber']}
                    htmlFor={fieldId('driver.vehicleNumber')}
                  >
                    <Input
                      id={fieldId('driver.vehicleNumber')}
                      icon={<Hash />}
                      value={form.vehicleNumber}
                      maxLength={30}
                      onChange={(e) => set('vehicleNumber', e.target.value)}
                      invalid={!!errors['driver.vehicleNumber']}
                      placeholder={motorised ? 'e.g. NY-4821' : 'Leave empty if you don’t know it'}
                      className={motorised ? 'uppercase' : undefined}
                    />
                  </Field>
                )}
              </div>
            </FormSection>

            <FormSection title="Identity verification" subtitle="Only our team sees this. We use it to verify riders before their first trip.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Document type" required htmlFor={fieldId('driver.identityType')}>
                  <Select
                    id={fieldId('driver.identityType')}
                    value={form.identityType}
                    onChange={(e) => set('identityType', e.target.value as IdentityType)}
                    options={IDENTITY_TYPES}
                  />
                </Field>
                <Field label="Document number" required error={errors['driver.identityNumber']} htmlFor={fieldId('driver.identityNumber')}>
                  <Input
                    id={fieldId('driver.identityNumber')}
                    icon={<IdCard />}
                    value={form.identityNumber}
                    maxLength={40}
                    onChange={(e) => set('identityNumber', e.target.value)}
                    invalid={!!errors['driver.identityNumber']}
                    placeholder="As printed on the document"
                    autoComplete="off"
                  />
                </Field>
                <div id={fieldId('driver.identityImage')} className="scroll-mt-24 sm:col-span-2">
                  <p className="mb-1.5 text-[13px] font-semibold text-slate-700">
                    Photo of your document<span className="ml-0.5 text-rose-500">*</span>
                  </p>
                  <ImageUpload
                    value={form.identityImage}
                    onChange={(v) => set('identityImage', v)}
                    label="Upload a photo or PDF"
                    accept="image/*,application/pdf"
                    aspect="wide"
                    className="max-w-md"
                  />
                  {errors['driver.identityImage'] ? (
                    <p className="mt-1.5 text-xs font-medium text-rose-600">{errors['driver.identityImage']}</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-muted">The front side, with all four corners visible and the text readable. JPG, PNG or PDF up to 5 MB.</p>
                  )}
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
                      for delivery partners
                    </>
                  }
                  description="I confirm my documents are genuine and I'm allowed to ride the vehicle I chose."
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
                { title: 'Apply in two minutes', text: 'Tell us your zone, your vehicle and upload your ID.' },
                { title: 'Quick verification', text: 'Our team checks your documents, usually within 24 hours.' },
                { title: 'Go online', text: 'Open the rider app, switch online and accept your first request.' },
                { title: 'Get paid', text: 'Earnings reach your wallet after every delivery — withdraw any time.' },
              ]}
            />
            <HelpCard />
          </aside>
        </div>
      )}
    </div>
  );
}
