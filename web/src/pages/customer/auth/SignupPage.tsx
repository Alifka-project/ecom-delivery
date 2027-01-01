import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, EyeOff, Gift, Lock, Mail, Phone, User } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { AuthResponse } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { Button, Checkbox, Field, Input } from '@/components/ui';
import { asPortal, AuthShell, authLink, destinationFor, safeNext } from './AuthShell';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}
const STRENGTH = [
  { label: 'Too short', tone: 'bg-rose-400' },
  { label: 'Weak', tone: 'bg-rose-400' },
  { label: 'Fair', tone: 'bg-amber-400' },
  { label: 'Good', tone: 'bg-brand-500' },
  { label: 'Strong', tone: 'bg-brand-600' },
];

export default function SignupPage() {
  const [sp] = useSearchParams();
  const as = asPortal(sp.get('as'));
  useDocumentTitle(as === 'vendor' ? 'Create your seller account' : as === 'driver' ? 'Create your rider account' : 'Create your account');
  const next = safeNext(sp.get('next'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const settings = useSettings();
  const auth = useAuth();
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', referralCode: (sp.get('ref') || '').toUpperCase() });
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (auth.token && auth.user) return <Navigate to={destinationFor({ user: auth.user, store: auth.store, deliveryMan: auth.deliveryMan }, as, next)} replace />;

  const pwScore = strength(form.password);
  const valid = form.name.trim().length >= 2 && form.phone.trim().length >= 6 && form.password.length >= 6 && agree;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<AuthResponse>('/auth/register', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        password: form.password,
        referralCode: settings.referralEnabled && form.referralCode.trim() ? form.referralCode.trim() : undefined,
      });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' });
      useAuth.getState().setSession(res);
      toast.success(`Welcome to ${settings.businessName}, ${res.user.name.split(' ')[0]}!`, {
        description: form.referralCode && settings.referralEnabled ? 'Your friend gets their referral reward once your first order is delivered.' : undefined,
      });
      navigate(destinationFor(res, as, next), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      portal={as === 'admin' ? undefined : as}
      title={as === 'vendor' ? 'Create your seller account' : as === 'driver' ? 'Create your rider account' : 'Create your account'}
      subtitle={
        as === 'vendor'
          ? 'Start with a personal account — you will add your store details next.'
          : as === 'driver'
            ? 'Start with a personal account — you will add your vehicle and ID next.'
            : `Join ${settings.businessName} to order from local stores and track deliveries live.`
      }
      footer={
        <>
          Already have an account?{' '}
          <Link to={authLink('/login', { next, as })} className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void submit();
        }}
      >
        <Field label="Full name" required>
          <Input icon={<User />} value={form.name} onChange={set('name')} placeholder="Jane Cooper" autoComplete="name" autoFocus required minLength={2} />
        </Field>
        <Field label="Phone number" required hint="Riders and stores use it to reach you about your orders.">
          <Input icon={<Phone />} type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="+1 555 000 0000" autoComplete="tel" required minLength={6} />
        </Field>
        <Field label="Email (optional)">
          <Input icon={<Mail />} type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" />
        </Field>
        <Field label="Password" required>
          <Input
            icon={<Lock />}
            type={show ? 'text' : 'password'}
            value={form.password}
            onChange={set('password')}
            placeholder="At least 6 characters"
            autoComplete="new-password"
            required
            minLength={6}
            suffix={
              <button type="button" onClick={() => setShow((v) => !v)} className="rounded-md p-1 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
          {form.password && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= pwScore ? STRENGTH[pwScore].tone : 'bg-slate-200')} />
                ))}
              </div>
              <span className="text-[11px] font-semibold text-muted">{STRENGTH[pwScore].label}</span>
            </div>
          )}
        </Field>
        {settings.referralEnabled && (
          <Field label="Referral code (optional)" hint={settings.referralBonus > 0 ? `Got a code from a friend? They earn ${money(settings.referralBonus)} when your first order is delivered.` : undefined}>
            <Input icon={<Gift />} value={form.referralCode} onChange={(e) => setForm((f) => ({ ...f, referralCode: e.target.value.toUpperCase() }))} placeholder="FRIEND123" className="font-mono uppercase" />
          </Field>
        )}
        <Checkbox
          checked={agree}
          onChange={setAgree}
          label={
            <span className="text-sm text-slate-600">
              I agree to the{' '}
              <Link to="/terms" target="_blank" className="font-semibold text-brand-700 hover:underline">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" target="_blank" className="font-semibold text-brand-700 hover:underline">
                Privacy policy
              </Link>
            </span>
          }
        />
        {error && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <Button type="submit" size="lg" full loading={busy} disabled={!valid}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
