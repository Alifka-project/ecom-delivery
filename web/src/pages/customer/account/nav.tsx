import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Bike, ChevronRight, CircleHelp, Gift, Headset, Heart, LayoutDashboard, LogOut, MapPin, MessageCircle, Pencil, ShieldUser,
  ShoppingBag, Sparkles, Store, TicketPercent, UserRound, Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, type Tone } from '@/lib/format';
import type { AppNotification, Paged } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { Avatar, Card } from '@/components/ui';
import { IconBadge, useAccountSummary, useUid } from './helpers';

export interface AccountLink {
  to: string;
  label: string;
  icon: ReactNode;
  tone: Tone | 'brand';
  /** Small text on the right (e.g. wallet balance). */
  hint?: string;
  /** Unread counter. */
  badge?: number;
  end?: boolean;
  /** Only listed in the desktop sidebar (the phone menu lives on the overview page itself). */
  sidebarOnly?: boolean;
}

export interface AccountGroup {
  title: string;
  links: AccountLink[];
}

type NotificationPage = Paged<AppNotification> & { unread: number };

/** Navigation of the account area, shared by the desktop sidebar and the phone menu. */
export function useAccountNav(): AccountGroup[] {
  const settings = useSettings();
  const user = useAuth((s) => s.user);
  const store = useAuth((s) => s.store);
  const deliveryMan = useAuth((s) => s.deliveryMan);
  const uid = useUid();
  const summary = useAccountSummary().data;
  // Same key and request as the header bell, so both share one cache entry.
  const bell = useQuery({
    queryKey: ['notifications', 'bell'],
    queryFn: () => api.get<NotificationPage>('/customer/notifications', { limit: 12 }),
    enabled: !!uid,
    refetchInterval: 120_000,
  });
  const chat = useQuery({ queryKey: ['chat', 'unread', uid], queryFn: () => api.get<{ count: number }>('/chat/unread'), enabled: !!uid });

  const wallet = summary?.walletBalance ?? user?.walletBalance ?? 0;
  const points = summary?.loyaltyPoints ?? user?.loyaltyPoints ?? 0;
  const running = summary?.running ?? 0;

  const rewards: AccountLink[] = [{ to: '/account/wallet', label: 'Wallet', icon: <Wallet />, tone: 'green', hint: money(wallet) }];
  if (settings.loyaltyEnabled) rewards.push({ to: '/account/loyalty', label: 'Loyalty points', icon: <Sparkles />, tone: 'violet', hint: `${num(points)} pts` });
  if (settings.referralEnabled) rewards.push({ to: '/account/referral', label: 'Refer & earn', icon: <Gift />, tone: 'orange' });
  rewards.push({ to: '/offers', label: 'Offers & coupons', icon: <TicketPercent />, tone: 'red' });

  const partner: AccountLink[] = [
    store
      ? { to: '/vendor', label: 'Seller center', icon: <Store />, tone: 'brand' }
      : { to: '/join/seller', label: 'Become a seller', icon: <Store />, tone: 'brand' },
    deliveryMan
      ? { to: '/driver', label: 'Rider app', icon: <Bike />, tone: 'orange' }
      : { to: '/join/driver', label: 'Become a delivery partner', icon: <Bike />, tone: 'orange' },
  ];
  if (user?.role === 'admin') partner.push({ to: '/admin', label: 'Admin panel', icon: <ShieldUser />, tone: 'gray' });

  return [
    {
      title: 'My account',
      links: [
        { to: '/account', label: 'Overview', icon: <LayoutDashboard />, tone: 'brand', end: true, sidebarOnly: true },
        { to: '/orders', label: 'My orders', icon: <ShoppingBag />, tone: 'blue', hint: running ? `${num(running)} active` : undefined },
        { to: '/account/profile', label: 'Profile', icon: <UserRound />, tone: 'gray' },
        { to: '/account/addresses', label: 'Addresses', icon: <MapPin />, tone: 'sky' },
        { to: '/account/wishlist', label: 'Favourites', icon: <Heart />, tone: 'red' },
        { to: '/account/notifications', label: 'Notifications', icon: <Bell />, tone: 'amber', badge: bell.data?.unread },
        { to: '/account/chat', label: 'Messages', icon: <MessageCircle />, tone: 'violet', badge: chat.data?.count },
      ],
    },
    { title: 'Wallet & rewards', links: rewards },
    { title: 'Partner with us', links: partner },
    {
      title: 'Help',
      links: [
        { to: '/faq', label: 'Help & FAQ', icon: <CircleHelp />, tone: 'sky' },
        { to: '/contact', label: 'Contact us', icon: <Headset />, tone: 'gray' },
      ],
    },
  ];
}

/** Query keys holding data of the signed-in user (dropped on sign-out). */
const USER_SCOPED = new Set(['customer', 'notifications', 'chat', 'wishlist', 'addresses', 'orders', 'order', 'parcel']);

export function useSignOut() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  return async () => {
    // Leave the protected area first so the auth guard doesn't bounce to the login page.
    await navigate('/', { replace: true });
    useAuth.getState().logout();
    qc.removeQueries({ predicate: (q) => q.queryKey.some((k) => typeof k === 'string' && USER_SCOPED.has(k)) });
    toast.success("You've been signed out");
  };
}

function LinkMeta({ link }: { link: AccountLink }) {
  if (link.badge) {
    return (
      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
        {link.badge > 99 ? '99+' : link.badge}
      </span>
    );
  }
  if (link.hint) return <span className="shrink-0 text-xs font-semibold text-muted">{link.hint}</span>;
  return null;
}

/** Compact vertical navigation for the desktop sidebar. */
export function AccountSidebar() {
  const groups = useAccountNav();
  const signOut = useSignOut();
  return (
    <nav className="space-y-4" aria-label="Account">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{g.title}</p>
          <div className="space-y-0.5">
            {g.links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:shrink-0',
                    isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-ink',
                  )
                }
              >
                {l.icon}
                <span className="min-w-0 flex-1 truncate">{l.label}</span>
                <LinkMeta link={l} />
              </NavLink>
            ))}
          </div>
        </div>
      ))}
      <div className="border-t border-line pt-3">
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Sign out
        </button>
      </div>
    </nav>
  );
}

const LEGAL = [
  { to: '/about', label: 'About us' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/refund-policy', label: 'Refund policy' },
];

/** Full-width grouped menu shown on the account overview page on phones. */
export function AccountMenu({ className }: { className?: string }) {
  const groups = useAccountNav();
  const signOut = useSignOut();
  return (
    <div className={cn('space-y-5', className)}>
      {groups.map((g) => {
        const links = g.links.filter((l) => !l.sidebarOnly);
        if (!links.length) return null;
        return (
          <section key={g.title}>
            <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</h2>
            <Card padded={false} className="divide-y divide-line overflow-hidden">
              {links.map((l) => (
                <Link key={l.to} to={l.to} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 active:bg-slate-100">
                  <IconBadge tone={l.tone} size="sm">
                    {l.icon}
                  </IconBadge>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{l.label}</span>
                  <LinkMeta link={l} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                </Link>
              ))}
            </Card>
          </section>
        );
      })}
      <Card padded={false} className="overflow-hidden">
        <button type="button" onClick={signOut} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-rose-50 active:bg-rose-100">
          <IconBadge tone="red" size="sm">
            <LogOut />
          </IconBadge>
          <span className="flex-1 text-sm font-semibold text-rose-600">Sign out</span>
        </button>
      </Card>
      <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 pb-2 text-xs font-medium text-muted" aria-label="Policies">
        {LEGAL.map((l) => (
          <Link key={l.to} to={l.to} className="hover:text-brand-700">
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Avatar, name and contact with wallet balance & points. */
export function ProfileCard({ className }: { className?: string }) {
  const user = useAuth((s) => s.user);
  const settings = useSettings();
  const summary = useAccountSummary().data;
  if (!user) return null;
  const wallet = summary?.walletBalance ?? user.walletBalance;
  const points = summary?.loyaltyPoints ?? user.loyaltyPoints;
  return (
    <Card padded={false} className={cn('overflow-hidden', className)}>
      <div className="relative overflow-hidden bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white">
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-12 h-32 w-32 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -bottom-14 right-14 h-24 w-24 rounded-full bg-white/[0.06]" />
        <div className="relative flex items-center gap-3.5">
          <Avatar src={user.avatar} name={user.name} size={56} className="ring-4 ring-white/20" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold leading-tight">{user.name}</p>
            {user.phone && <p className="mt-0.5 truncate text-xs text-white/80">{user.phone}</p>}
            {user.email && <p className="truncate text-xs text-white/80">{user.email}</p>}
          </div>
          <Link
            to="/account/profile"
            aria-label="Edit profile"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 transition hover:bg-white/25"
          >
            <Pencil className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <div className={cn('grid divide-x divide-line', settings.loyaltyEnabled ? 'grid-cols-2' : 'grid-cols-1')}>
        <Link to="/account/wallet" className="min-w-0 px-4 py-3 transition hover:bg-slate-50">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Wallet className="h-3.5 w-3.5" /> Wallet
          </p>
          <p className="mt-0.5 truncate text-base font-bold text-ink">{money(wallet)}</p>
        </Link>
        {settings.loyaltyEnabled && (
          <Link to="/account/loyalty" className="min-w-0 px-4 py-3 transition hover:bg-slate-50">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Sparkles className="h-3.5 w-3.5" /> Points
            </p>
            <p className="mt-0.5 truncate text-base font-bold text-ink">{num(points)}</p>
          </Link>
        )}
      </div>
    </Card>
  );
}
