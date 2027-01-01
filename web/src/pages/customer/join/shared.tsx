import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleCheckBig, Eye, EyeOff, Headset, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/format';
import { useSettings } from '@/hooks/useConfig';
import { loginPath } from '@/routes/guards';
import { Badge, Card, Field, Input, LinkButton } from '@/components/ui';
import { fieldId, isEmail, type FieldErrors } from '../account/forms';
import { HeroDecor, IconBadge } from '../account/helpers';

// ---------------------------------------------------------------- account (guests)

export interface AccountForm {
  name: string;
  phone: string;
  email: string;
  password: string;
  confirm: string;
}

export const emptyAccount = (): AccountForm => ({ name: '', phone: '', email: '', password: '', confirm: '' });

export function validateAccount(a: AccountForm): FieldErrors {
  const e: FieldErrors = {};
  if (a.name.trim().length < 2) e['account.name'] = 'Enter your full name';
  if (a.phone.replace(/\D/g, '').length < 6) e['account.phone'] = 'Enter a valid phone number';
  if (a.email.trim() && !isEmail(a.email)) e['account.email'] = 'Enter a valid email address';
  if (a.password.length < 6) e['account.password'] = 'Use at least 6 characters';
  if (a.confirm !== a.password) e['account.confirm'] = "Passwords don't match";
  return e;
}

export const accountBody = (a: AccountForm) => ({ name: a.name.trim(), phone: a.phone.trim(), email: a.email.trim(), password: a.password });

/** API messages that belong to an account field. */
export const ACCOUNT_MATCHERS: Array<[RegExp, string]> = [
  [/phone number is already/i, 'account.phone'],
  [/email is already/i, 'account.email'],
];

export const ACCOUNT_FIELDS = ['account.name', 'account.phone', 'account.email', 'account.password', 'account.confirm'];

function PasswordField({ id, value, onChange, invalid, placeholder }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Input
      id={id}
      type={show ? 'text' : 'password'}
      icon={<LockKeyhole />}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      invalid={invalid}
      autoComplete="new-password"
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

/** Name, phone, email and password for applicants who don't have an account yet. */
export function AccountFields({ value, onChange, errors }: { value: AccountForm; onChange: (patch: Partial<AccountForm>) => void; errors: FieldErrors }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Full name" required error={errors['account.name']} htmlFor={fieldId('account.name')} className="sm:col-span-2">
        <Input
          id={fieldId('account.name')}
          icon={<UserRound />}
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
          invalid={!!errors['account.name']}
          autoComplete="name"
          maxLength={80}
          placeholder="Your full name"
        />
      </Field>
      <Field label="Phone number" required error={errors['account.phone']} htmlFor={fieldId('account.phone')}>
        <Input
          id={fieldId('account.phone')}
          type="tel"
          icon={<Phone />}
          value={value.phone}
          onChange={(e) => onChange({ phone: e.target.value })}
          invalid={!!errors['account.phone']}
          autoComplete="tel"
          maxLength={20}
          placeholder="+1 555 000 0000"
        />
      </Field>
      <Field label="Email" error={errors['account.email']} hint="Optional" htmlFor={fieldId('account.email')}>
        <Input
          id={fieldId('account.email')}
          type="email"
          icon={<Mail />}
          value={value.email}
          onChange={(e) => onChange({ email: e.target.value })}
          invalid={!!errors['account.email']}
          autoComplete="email"
          placeholder="you@example.com"
        />
      </Field>
      <Field label="Password" required error={errors['account.password']} hint="At least 6 characters" htmlFor={fieldId('account.password')}>
        <PasswordField id={fieldId('account.password')} value={value.password} onChange={(password) => onChange({ password })} invalid={!!errors['account.password']} />
      </Field>
      <Field label="Confirm password" required error={errors['account.confirm']} htmlFor={fieldId('account.confirm')}>
        <PasswordField id={fieldId('account.confirm')} value={value.confirm} onChange={(confirm) => onChange({ confirm })} invalid={!!errors['account.confirm']} />
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------- layout pieces

export interface Benefit {
  icon: ReactNode;
  title: string;
  text: string;
}

export function JoinHero({ eyebrow, icon, title, text, benefits, footer }: { eyebrow: string; icon: ReactNode; title: string; text: string; benefits: Benefit[]; footer?: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900 px-5 py-8 text-white shadow-lift sm:px-8 sm:py-10">
      <HeroDecor />
      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold [&_svg]:h-3.5 [&_svg]:w-3.5">
          {icon}
          {eyebrow}
        </span>
        <h1 className="mt-3 max-w-2xl text-balance text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">{text}</p>
        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((b) => (
            <div key={b.title} className="rounded-2xl bg-white/[0.08] p-4 ring-1 ring-inset ring-white/10">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 [&_svg]:h-[18px] [&_svg]:w-[18px]">{b.icon}</span>
              <p className="mt-3 text-sm font-bold">{b.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-white/75">{b.text}</p>
            </div>
          ))}
        </div>
        {footer && <div className="mt-5">{footer}</div>}
      </div>
    </section>
  );
}

/** Form card with a title row. */
export function FormSection({ id, title, subtitle, aside, children }: { id?: string; title: ReactNode; subtitle?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-soft sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function SignInHint({ next }: { next: string }) {
  return (
    <Link to={loginPath(next)} className="text-sm font-semibold text-brand-700 hover:underline">
      Already have an account? Sign in
    </Link>
  );
}

export function StepsCard({ title, steps }: { title: string; steps: Array<{ title: string; text: string }> }) {
  return (
    <Card>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <ol className="mt-4 space-y-4">
        {steps.map((s, i) => (
          <li key={s.title} className="relative flex gap-3">
            {i < steps.length - 1 && <span aria-hidden className="absolute left-[13px] top-8 h-[calc(100%-1rem)] w-px bg-line" />}
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 ring-4 ring-white">{i + 1}</span>
            <div className="min-w-0 pb-1">
              <p className="text-sm font-semibold text-ink">{s.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function HelpCard() {
  const s = useSettings();
  return (
    <Card className="flex items-start gap-3">
      <IconBadge tone="sky" size="sm">
        <Headset />
      </IconBadge>
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-ink">Questions before you apply?</p>
        <p className="mt-0.5 text-muted">
          Our partner team is happy to help.{' '}
          {s.businessEmail && (
            <a href={`mailto:${s.businessEmail}`} className="break-all font-semibold text-brand-700 hover:underline">
              {s.businessEmail}
            </a>
          )}
        </p>
        <Link to="/contact" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          More ways to reach us <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Card>
  );
}

const STATUS: Record<string, { label: string; tone: Tone; text: string }> = {
  pending: { label: 'Under review', tone: 'amber', text: "We're reviewing your application — usually within 24 hours. We'll notify you as soon as it's approved." },
  approved: { label: 'Approved', tone: 'green', text: "You're all set. Head over and get started." },
  rejected: { label: 'Not approved', tone: 'red', text: 'Your application was not approved. Contact support if you have questions.' },
  suspended: { label: 'Suspended', tone: 'red', text: 'This account is suspended. Please contact support.' },
};

/** Shown instead of the form when the user already applied. */
export function AlreadyPartnerCard({ icon, title, status, reason, to, cta }: { icon: ReactNode; title: string; status: string; reason?: string | null; to: string; cta: string }) {
  const st = STATUS[status] ?? STATUS.pending;
  return (
    <Card padded={false} className="mx-auto mt-6 max-w-xl p-6 text-center sm:p-8">
      <span className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-3xl bg-brand-50 text-brand-700 [&_svg]:h-7 [&_svg]:w-7">{icon}</span>
      <h2 className="mt-4 text-xl font-bold text-ink">{title}</h2>
      <div className="mt-2">
        <Badge tone={st.tone} dot>
          {st.label}
        </Badge>
      </div>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">{status === 'rejected' && reason ? `Reason: ${reason}` : st.text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <LinkButton to={to} rightIcon={<ArrowRight className="h-4 w-4" />}>
          {cta}
        </LinkButton>
        <LinkButton to="/" variant="ghost">
          Back to shopping
        </LinkButton>
      </div>
    </Card>
  );
}

export function SuccessCard({ title, text, to, cta, className }: { title: string; text: ReactNode; to: string; cta: string; className?: string }) {
  return (
    <Card padded={false} className={cn('mx-auto mt-6 max-w-xl p-6 text-center sm:p-10', className)}>
      <span className="relative mx-auto flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-brand-200 opacity-40 [animation-iteration-count:2]" />
        <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-700/30">
          <CircleCheckBig className="h-10 w-10" />
        </span>
      </span>
      <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{text}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <LinkButton to={to} size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
          {cta}
        </LinkButton>
        <LinkButton to="/" size="lg" variant="ghost">
          Back to shopping
        </LinkButton>
      </div>
    </Card>
  );
}
