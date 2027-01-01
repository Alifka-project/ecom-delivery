import { useState } from 'react';
import { Eye, EyeOff, Mail, Phone, Shuffle, UserRound } from 'lucide-react';
import { Field, Input } from '@/components/ui';
import { EMAIL_RE, tempPassword } from './partners';

export interface AccountForm {
  name: string;
  phone: string;
  email: string;
  password: string;
}

export const blankAccount = (): AccountForm => ({ name: '', phone: '', email: '', password: tempPassword() });

export function accountErrors(a: AccountForm) {
  return {
    name: a.name.trim().length < 2 ? 'Enter the full name' : undefined,
    phone: a.phone.replace(/[^\d+]/g, '').length < 6 ? 'Enter a valid phone number' : undefined,
    email: a.email.trim() && !EMAIL_RE.test(a.email.trim()) ? 'Enter a valid email or leave it empty' : undefined,
    password: a.password.length < 6 ? 'At least 6 characters' : undefined,
  };
}

export const accountBody = (a: AccountForm) => ({ name: a.name.trim(), phone: a.phone.trim(), email: a.email.trim().toLowerCase(), password: a.password });

/** Name / phone / email / password inputs for accounts the admin creates on someone's behalf. */
export function AccountFields({ value, onChange, showErrors }: { value: AccountForm; onChange: (v: AccountForm) => void; showErrors?: boolean }) {
  const [show, setShow] = useState(true);
  const errors = accountErrors(value);
  const e = (k: keyof typeof errors) => (showErrors ? errors[k] : undefined);
  const set = (k: keyof AccountForm, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Full name" required error={e('name')} className="sm:col-span-2">
        <Input value={value.name} onChange={(ev) => set('name', ev.target.value)} maxLength={80} icon={<UserRound />} autoComplete="off" />
      </Field>
      <Field label="Phone" required error={e('phone')} hint="Used to sign in">
        <Input type="tel" value={value.phone} onChange={(ev) => set('phone', ev.target.value)} maxLength={20} icon={<Phone />} placeholder="+1 555 010 2030" autoComplete="off" />
      </Field>
      <Field label="Email" error={e('email')} hint="Optional, also works for sign in">
        <Input type="email" value={value.email} onChange={(ev) => set('email', ev.target.value)} icon={<Mail />} autoComplete="off" />
      </Field>
      <Field label="Temporary password" required error={e('password')} hint="Share it with them privately — they can change it after signing in." className="sm:col-span-2">
        <div className="flex gap-2">
          <Input
            type={show ? 'text' : 'password'}
            value={value.password}
            onChange={(ev) => set('password', ev.target.value)}
            maxLength={100}
            autoComplete="new-password"
            className="font-mono"
            suffix={
              <button type="button" onClick={() => setShow((s) => !s)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
          <button
            type="button"
            onClick={() => set('password', tempPassword())}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            title="Generate a new password"
          >
            <Shuffle className="h-4 w-4" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </Field>
    </div>
  );
}
