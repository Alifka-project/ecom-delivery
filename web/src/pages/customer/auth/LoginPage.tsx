import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Bike, Eye, EyeOff, Lock, Shield, Store, User } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { AuthResponse } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { Button, Field, Input } from '@/components/ui';
import { asPortal, AuthShell, authLink, destinationFor, safeNext } from './AuthShell';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/** Seeded demo logins — only offered in development builds. */
const DEMO = import.meta.env.DEV
  ? [
      { label: 'Customer', icon: User, login: 'customer@martly.app', password: 'password123', as: undefined },
      { label: 'Seller', icon: Store, login: 'vendor@martly.app', password: 'password123', as: 'vendor' as const },
      { label: 'Rider', icon: Bike, login: 'rider@martly.app', password: 'password123', as: 'driver' as const },
      { label: 'Admin', icon: Shield, login: 'admin@martly.app', password: 'admin123', as: 'admin' as const },
    ]
  : [];

export default function LoginPage() {
  const [sp] = useSearchParams();
  const as = asPortal(sp.get('as'));
  useDocumentTitle(as === 'vendor' ? 'Seller sign in' : as === 'driver' ? 'Rider sign in' : as === 'admin' ? 'Admin sign in' : 'Sign in');
  const next = safeNext(sp.get('next'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const settings = useSettings();
  const auth = useAuth();
  const [login, setLogin] = useState(sp.get('login') || '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (auth.token && auth.user) return <Navigate to={destinationFor({ user: auth.user, store: auth.store, deliveryMan: auth.deliveryMan }, as, next)} replace />;

  const signIn = async (l: string, pw: string, portal = as) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<AuthResponse>('/auth/login', { login: l.trim(), password: pw });
      // drop the previous account's cached data (orders, wallet …) but keep public config
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' });
      useAuth.getState().setSession(res);
      toast.success(`Welcome back, ${res.user.name.split(' ')[0]}!`);
      navigate(destinationFor(res, portal, next), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const titles = {
    vendor: ['Sign in to Seller center', 'Manage your store, orders and payouts.'],
    driver: ['Sign in to the Rider app', 'Go online, pick up orders and track your earnings.'],
    admin: ['Admin sign in', `Manage ${settings.businessName} operations.`],
  } as const;
  const [title, subtitle] = as ? titles[as] : ['Welcome back', `Sign in to order, track deliveries and manage your ${settings.businessName} account.`];

  return (
    <AuthShell
      portal={as}
      title={title}
      subtitle={subtitle}
      footer={
        as === 'vendor' ? (
          <>
            Don't have a store yet?{' '}
            <Link to="/join/seller" className="font-semibold text-brand-700 hover:underline">
              Apply to sell on {settings.businessName}
            </Link>
          </>
        ) : as === 'driver' ? (
          <>
            Want to deliver with us?{' '}
            <Link to="/join/driver" className="font-semibold text-brand-700 hover:underline">
              Apply as a rider
            </Link>
          </>
        ) : as === 'admin' ? null : (
          <>
            New to {settings.businessName}?{' '}
            <Link to={authLink('/signup', { next, as })} className="font-semibold text-brand-700 hover:underline">
              Create an account
            </Link>
          </>
        )
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn(login, password);
        }}
      >
        <Field label="Email or phone number">
          <Input icon={<User />} value={login} onChange={(e) => setLogin(e.target.value)} placeholder="you@example.com or +1 555 000 0000" autoComplete="username" autoFocus required />
        </Field>
        <Field
          label={
            <span className="flex w-full items-center justify-between">
              Password
              <Link to={authLink('/forgot-password', { next, as, login: login.trim() || undefined })} className="text-xs font-semibold text-brand-700 hover:underline">
                Forgot password?
              </Link>
            </span>
          }
        >
          <Input
            icon={<Lock />}
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            autoComplete="current-password"
            required
            suffix={
              <button type="button" onClick={() => setShow((v) => !v)} className="rounded-md p-1 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
        </Field>
        {error && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <Button type="submit" size="lg" full loading={busy} disabled={!login.trim() || !password}>
          Sign in
        </Button>
      </form>

      {!as && (
        <div className="mt-6 grid grid-cols-2 gap-2 text-xs">
          <Link to="/login?as=vendor" className="flex items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2.5 font-semibold text-slate-600 transition hover:border-brand-300 hover:text-brand-700">
            <Store className="h-4 w-4" /> Seller sign in
          </Link>
          <Link to="/login?as=driver" className="flex items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2.5 font-semibold text-slate-600 transition hover:border-orange-300 hover:text-orange-700">
            <Bike className="h-4 w-4" /> Rider sign in
          </Link>
        </div>
      )}

      {DEMO.length > 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Demo accounts · development only</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO.map((d) => (
              <button
                key={d.label}
                type="button"
                disabled={busy}
                onClick={() => {
                  setLogin(d.login);
                  setPassword(d.password);
                  void signIn(d.login, d.password, as ?? d.as);
                }}
                className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow-soft transition hover:text-brand-700 disabled:opacity-60"
              >
                <d.icon className="h-4 w-4 shrink-0 text-amber-600" />
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
