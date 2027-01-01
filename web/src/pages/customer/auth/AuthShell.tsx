import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Bike, ChartNoAxesCombined, Clock, MapPinned, ShieldCheck, Store, Truck, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Session } from '@/lib/types';
import { useModules, useSettings } from '@/hooks/useConfig';
import type { Portal } from '@/routes/guards';
import { Logo } from '@/components/common/Logo';

/** Only same-site relative paths are allowed as a post-login destination. */
export function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null;
  if (/^\/(login|signup|forgot-password)\b/.test(raw)) return null;
  return raw;
}

export function asPortal(raw: string | null): Portal | undefined {
  return raw === 'vendor' || raw === 'driver' || raw === 'admin' ? raw : undefined;
}

/** Where to go after signing in / up. */
export function destinationFor(session: Pick<Session, 'user' | 'store' | 'deliveryMan'>, as?: Portal, next?: string | null) {
  if (next) return next;
  if (as === 'admin') return session.user.role === 'admin' ? '/admin' : '/';
  if (as === 'vendor') return session.store ? '/vendor' : '/join/seller';
  if (as === 'driver') return session.deliveryMan ? '/driver' : '/join/driver';
  return '/';
}

/** Keeps ?next= and ?as= when moving between login / signup / forgot password. */
export function authLink(path: string, params: { next?: string | null; as?: Portal; login?: string }) {
  const sp = new URLSearchParams();
  if (params.next) sp.set('next', params.next);
  if (params.as) sp.set('as', params.as);
  if (params.login) sp.set('login', params.login);
  const q = sp.toString();
  return q ? `${path}?${q}` : path;
}

const PORTAL = {
  customer: {
    tag: null,
    headline: 'Everything you need, delivered in minutes.',
    text: 'Groceries, meals, medicine, shopping and parcels — from trusted local stores, tracked live to your door.',
    points: [
      { icon: Clock, text: 'Fast delivery with live rider tracking' },
      { icon: ShieldCheck, text: 'Secure payments, cash on delivery or wallet' },
      { icon: BadgeCheck, text: 'Exclusive coupons and loyalty rewards' },
    ],
    panel: 'from-brand-600 via-brand-700 to-emerald-900',
  },
  vendor: {
    tag: 'Seller center',
    headline: 'Grow your business with every order.',
    text: 'Manage your menu or catalog, accept orders, run promotions and track payouts — all in one place.',
    points: [
      { icon: Store, text: 'Reach new customers across your zone' },
      { icon: ChartNoAxesCombined, text: 'Real-time sales and order insights' },
      { icon: Wallet, text: 'Transparent earnings and fast withdrawals' },
    ],
    panel: 'from-brand-700 via-emerald-800 to-slate-900',
  },
  driver: {
    tag: 'Rider app',
    headline: 'Deliver on your schedule. Earn every trip.',
    text: 'Go online when it suits you, pick up nearby orders and get paid for every delivery and tip.',
    points: [
      { icon: Bike, text: 'Flexible hours — you choose when to ride' },
      { icon: MapPinned, text: 'Turn-by-turn pickup and drop-off details' },
      { icon: Wallet, text: 'Keep 100% of customer tips' },
    ],
    panel: 'from-orange-500 via-orange-600 to-amber-800',
  },
  admin: {
    tag: 'Admin panel',
    headline: 'Run the whole marketplace from one console.',
    text: 'Zones, modules, stores, riders, orders, payouts and settings — with live operations at a glance.',
    points: [
      { icon: Truck, text: 'Live dispatch and rider map' },
      { icon: ChartNoAxesCombined, text: 'Revenue and commission reports' },
      { icon: ShieldCheck, text: 'Approvals, refunds and payouts' },
    ],
    panel: 'from-slate-800 via-slate-900 to-black',
  },
} as const;

export function AuthShell({ portal, title, subtitle, children, footer }: { portal?: Portal; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const settings = useSettings();
  const modules = useModules().filter((m) => m.status !== false);
  const p = PORTAL[portal ?? 'customer'];
  return (
    <div className="flex min-h-screen bg-white">
      {/* brand panel */}
      <aside className={cn('relative hidden w-[46%] max-w-[640px] flex-col justify-between overflow-hidden bg-gradient-to-br p-10 text-white lg:flex xl:p-14', p.panel)}>
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-black/10 blur-3xl" />
        <Link to="/" className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-xl font-black backdrop-blur">{settings.businessName.slice(0, 1)}</span>
          <span>
            <span className="block text-xl font-extrabold tracking-tight">{settings.businessName}</span>
            {p.tag && <span className="block text-xs font-semibold uppercase tracking-wider text-white/70">{p.tag}</span>}
          </span>
        </Link>
        <div className="relative">
          <h2 className="max-w-md text-4xl font-extrabold leading-tight tracking-tight xl:text-[44px]">{p.headline}</h2>
          <p className="mt-4 max-w-md text-base text-white/80">{p.text}</p>
          <ul className="mt-8 space-y-3.5">
            {p.points.map((pt) => (
              <li key={pt.text} className="flex items-center gap-3 text-sm font-medium">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <pt.icon className="h-4 w-4" />
                </span>
                {pt.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative flex flex-wrap gap-2">
          {(portal ? [] : modules).slice(0, 5).map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold backdrop-blur">
              <span>{m.icon}</span> {m.name}
            </span>
          ))}
          {portal && <p className="text-xs text-white/60">© {new Date().getFullYear()} {settings.businessName}</p>}
        </div>
      </aside>

      {/* form */}
      <main className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8">
          <Logo subtitle={p.tag ?? undefined} className="lg:invisible" />
          <Link to="/" className="text-sm font-semibold text-slate-500 hover:text-ink">
            Back to {settings.businessName}
          </Link>
        </header>
        <div className="flex flex-1 items-start justify-center px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-6 sm:items-center sm:px-8 sm:pt-0">
          <div className="w-full max-w-[420px]">
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-ink">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-8 border-t border-line pt-6 text-center text-sm text-slate-600">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
