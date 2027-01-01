import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, KeyRound, Lock, MailCheck, User } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { AuthResponse } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { Button, Field, Input } from '@/components/ui';
import { asPortal, AuthShell, authLink, destinationFor, safeNext } from './AuthShell';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function ForgotPasswordPage() {
  const [sp] = useSearchParams();
  const as = asPortal(sp.get('as'));
  useDocumentTitle('Reset your password');
  const next = safeNext(sp.get('next'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [login, setLogin] = useState(sp.get('login') || '');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const requestCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ ok: boolean; message: string; devOtp?: string }>('/auth/forgot-password', { login: login.trim() });
      setDevOtp(res.devOtp ?? null);
      setStep('reset');
      setCooldown(30);
      toast.success(res.message || 'Verification code sent');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (password !== confirm) {
      setError('The passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<AuthResponse>('/auth/reset-password', { login: login.trim(), otp: otp.trim(), password });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' });
      useAuth.getState().setSession(res);
      toast.success('Password updated — you are signed in');
      navigate(destinationFor(res, as, next), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to={authLink('/login', { next, as, login: login.trim() || undefined })} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Back to sign in
    </Link>
  );

  if (step === 'request') {
    return (
      <AuthShell portal={as} title="Forgot your password?" subtitle="Enter the email or phone number on your account and we'll send you a 6-digit code to reset it." footer={back}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void requestCode();
          }}
        >
          <Field label="Email or phone number">
            <Input icon={<User />} value={login} onChange={(e) => setLogin(e.target.value)} placeholder="you@example.com or +1 555 000 0000" autoComplete="username" autoFocus required />
          </Field>
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
          <Button type="submit" size="lg" full loading={busy} disabled={login.trim().length < 3}>
            Send code
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell portal={as} title="Reset your password" subtitle={<>Enter the code we sent to <span className="font-semibold text-ink">{login.trim()}</span> and choose a new password.</>} footer={back}>
      {devOtp && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 p-4">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-amber-950">No SMS or email service is connected yet</p>
            <p className="mt-0.5 text-amber-900">
              For testing, your code is <span className="font-mono text-base font-extrabold tracking-[0.2em]">{devOtp}</span>
            </p>
          </div>
        </div>
      )}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void reset();
        }}
      >
        <Field label="6-digit code">
          <Input
            icon={<KeyRound />}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            className="font-mono text-lg tracking-[0.4em]"
            autoFocus
            required
          />
        </Field>
        <Field label="New password">
          <Input icon={<Lock />} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" required minLength={6} />
        </Field>
        <Field label="Confirm new password" error={confirm && password !== confirm ? 'The passwords do not match' : undefined}>
          <Input icon={<Lock />} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat the new password" autoComplete="new-password" required invalid={!!confirm && password !== confirm} />
        </Field>
        {error && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <Button type="submit" size="lg" full loading={busy} disabled={otp.length !== 6 || password.length < 6 || password !== confirm}>
          Update password
        </Button>
        <p className="text-center text-sm text-muted">
          Didn't get it?{' '}
          <button type="button" disabled={cooldown > 0 || busy} onClick={requestCode} className="font-semibold text-brand-700 hover:underline disabled:text-slate-400 disabled:no-underline">
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Send a new code'}
          </button>
        </p>
      </form>
    </AuthShell>
  );
}
