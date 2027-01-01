import { useState, type FormEvent } from 'react';
import { CalendarDays, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateOnly } from '@/lib/format';
import type { User } from '@/lib/types';
import { reloadSession } from '@/hooks/useSession';
import { useAuth } from '@/store/auth';
import { Button, Card, CardHeader, Field, ImageUpload, Input, PageHeader } from '@/components/ui';
import { apiFieldErrors, cleanErrorMessage, isEmail, type FieldErrors } from './forms';

export default function ProfilePage() {
  const user = useAuth((s) => s.user);
  if (!user) return null;
  return (
    <>
      <PageHeader title="Profile" subtitle="Keep your details up to date so stores and riders can reach you." />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-5">
        <DetailsCard key={user.id} user={user} />
        <div className="space-y-5 xl:col-span-2">
          <PasswordCard />
          <Card>
            <CardHeader title="Account" />
            <dl className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                <dt className="text-muted">Member since</dt>
                <dd className="ml-auto font-semibold text-ink">{dateOnly(user.createdAt)}</dd>
              </div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
                <dt className="text-muted">Referral code</dt>
                <dd className="ml-auto font-mono font-semibold tracking-wider text-ink">{user.referralCode}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}

interface DetailsForm {
  name: string;
  email: string;
  phone: string;
  avatar: string | null;
}

const fromUser = (u: User): DetailsForm => ({ name: u.name, email: u.email ?? '', phone: u.phone ?? '', avatar: u.avatar });

function DetailsCard({ user }: { user: User }) {
  const [form, setForm] = useState<DetailsForm>(() => fromUser(user));
  const [base, setBase] = useState<DetailsForm>(() => fromUser(user));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const dirty = (Object.keys(form) as Array<keyof DetailsForm>).some((k) => (form[k] ?? '') !== (base[k] ?? ''));

  const set = <K extends keyof DetailsForm>(k: K, v: DetailsForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: '' }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};
    if (form.name.trim().length < 2) errs.name = 'Enter your full name';
    if (form.email.trim() && !isEmail(form.email)) errs.email = 'Enter a valid email address';
    if (form.phone.replace(/[^\d]/g, '').length < 6) errs.phone = 'Enter a valid phone number';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSaving(true);
    try {
      await api.put('/auth/me', { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), avatar: form.avatar });
      const s = await reloadSession();
      setForm(fromUser(s.user));
      setBase(fromUser(s.user));
      toast.success('Profile updated');
    } catch (err) {
      setErrors(apiFieldErrors(err, [[/email/i, 'email'], [/phone/i, 'phone']]));
      toast.error(cleanErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card as="section" className="xl:col-span-3">
      <CardHeader title="Personal details" subtitle="Your name and contact details are shared with stores and riders for your orders." />
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="flex items-center gap-4">
          <ImageUpload value={form.avatar} onChange={(url) => set('avatar', url)} label="Add photo" className="w-24 shrink-0 sm:w-28" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-ink">Profile photo</p>
            <p className="mt-0.5 text-muted">A clear photo helps riders recognise you at the door. JPG, PNG or WEBP up to 5 MB.</p>
          </div>
        </div>
        <Field label="Full name" required error={errors.name} htmlFor="profile-name">
          <Input id="profile-name" icon={<UserRound />} value={form.name} onChange={(e) => set('name', e.target.value)} invalid={!!errors.name} autoComplete="name" maxLength={80} />
        </Field>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Email" error={errors.email} hint="Used for receipts and account recovery" htmlFor="profile-email">
            <Input
              id="profile-email"
              type="email"
              icon={<Mail />}
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              invalid={!!errors.email}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Phone number" required error={errors.phone} htmlFor="profile-phone">
            <Input
              id="profile-phone"
              type="tel"
              icon={<Phone />}
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              invalid={!!errors.phone}
              autoComplete="tel"
              maxLength={20}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {dirty && (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setForm(base);
                setErrors({});
              }}
            >
              Discard
            </Button>
          )}
          <Button type="submit" loading={saving} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordInput({ id, value, onChange, invalid, autoComplete, placeholder }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Input
      id={id}
      type={show ? 'text' : 'password'}
      icon={<LockKeyhole />}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      invalid={invalid}
      autoComplete={autoComplete}
      placeholder={placeholder}
      maxLength={100}
      suffix={
        <button type="button" onClick={() => setShow((s) => !s)} className="rounded-lg p-1 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}

function PasswordCard() {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: '' }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};
    if (!form.current) errs.current = 'Enter your current password';
    if (form.next.length < 6) errs.next = 'Use at least 6 characters';
    else if (form.next === form.current) errs.next = 'Choose a password different from the current one';
    if (form.confirm !== form.next) errs.confirm = "Passwords don't match";
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSaving(true);
    try {
      await api.put('/auth/me/password', { currentPassword: form.current, newPassword: form.next });
      setForm({ current: '', next: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) {
      const fe = apiFieldErrors(err, [[/current password/i, 'current']]);
      setErrors({ current: fe.current || fe.currentPassword || '', next: fe.newPassword || '' });
      toast.error(cleanErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card as="section">
      <CardHeader title="Change password" subtitle="Use at least 6 characters. You'll stay signed in on this device." />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Current password" required error={errors.current} htmlFor="pw-current">
          <PasswordInput id="pw-current" value={form.current} onChange={(v) => set('current', v)} invalid={!!errors.current} autoComplete="current-password" />
        </Field>
        <Field label="New password" required error={errors.next} htmlFor="pw-next">
          <PasswordInput id="pw-next" value={form.next} onChange={(v) => set('next', v)} invalid={!!errors.next} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" required error={errors.confirm} htmlFor="pw-confirm">
          <PasswordInput id="pw-confirm" value={form.confirm} onChange={(v) => set('confirm', v)} invalid={!!errors.confirm} autoComplete="new-password" />
        </Field>
        <Button type="submit" variant="secondary" full loading={saving} leftIcon={<KeyRound className="h-4 w-4" />} disabled={!form.current || !form.next || !form.confirm}>
          Update password
        </Button>
      </form>
    </Card>
  );
}
