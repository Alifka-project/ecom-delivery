import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, Gift, Heart, MapPin, Package, Pencil, ShoppingBag, Sparkles, TicketPercent, Truck, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { money, num, plural, timeAgo, type Tone } from '@/lib/format';
import type { Order, Paged } from '@/lib/types';
import { useAppConfig } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { Card, ErrorState, Img, LinkButton, Skeleton, StatusBadge } from '@/components/ui';
import { IconBadge, useAccountSummary, useUid } from './helpers';
import { AccountMenu, ProfileCard } from './nav';

interface Tile {
  to: string;
  label: string;
  value: string;
  icon: ReactNode;
  tone: Tone;
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function AccountHomePage() {
  const user = useAuth((s) => s.user);
  const { settings, modules } = useAppConfig();
  const uid = useUid();
  const summary = useAccountSummary();
  const s = summary.data;
  const firstName = (user?.name || '').split(' ')[0];
  const parcelEnabled = modules.some((m) => m.type === 'parcel');

  const tiles: Tile[] = s
    ? [
        { to: '/orders', label: 'Orders', value: num(s.orders), icon: <ShoppingBag />, tone: 'blue' },
        { to: '/orders', label: 'In progress', value: num(s.running), icon: <Truck />, tone: 'orange' },
        { to: '/account/wishlist', label: 'Favourites', value: num(s.wishlist), icon: <Heart />, tone: 'red' },
        { to: '/account/addresses', label: 'Addresses', value: num(s.addresses), icon: <MapPin />, tone: 'sky' },
        { to: '/account/wallet', label: 'Wallet', value: money(s.walletBalance), icon: <Wallet />, tone: 'green' },
        ...(settings.loyaltyEnabled ? [{ to: '/account/loyalty', label: 'Points', value: num(s.loyaltyPoints), icon: <Sparkles />, tone: 'violet' as Tone }] : []),
      ]
    : [];

  return (
    <div className="space-y-6">
      <ProfileCard className="lg:hidden" />

      <div className="hidden items-end justify-between gap-4 lg:flex">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-sm text-muted">Here's a quick look at your orders, wallet and rewards.</p>
        </div>
        <LinkButton to="/account/profile" variant="outline" size="sm" leftIcon={<Pencil className="h-4 w-4" />}>
          Edit profile
        </LinkButton>
      </div>

      {summary.isError && !s ? (
        <Card>
          <ErrorState error={summary.error} onRetry={() => summary.refetch()} className="py-8" />
        </Card>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 xl:grid-cols-6">
          {!s
            ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[104px] rounded-2xl sm:h-[116px]" />)
            : tiles.map((t) => (
                <Link
                  key={t.label}
                  to={t.to}
                  className="group min-w-0 rounded-2xl border border-line bg-white p-3 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift sm:p-4"
                >
                  <IconBadge tone={t.tone} size="sm">
                    {t.icon}
                  </IconBadge>
                  <p className="mt-3 truncate text-lg font-bold tracking-tight text-ink sm:text-xl">{t.value}</p>
                  <p className="truncate text-xs font-medium text-muted group-hover:text-slate-700">{t.label}</p>
                </Link>
              ))}
        </div>
      )}

      <RunningOrders uid={uid} count={s?.running ?? 0} />

      <div className="hidden gap-4 lg:grid lg:grid-cols-2">
        {parcelEnabled && (
          <PromoCard to="/parcel" tone="sky" icon={<Package />} title="Send a parcel" text="Door-to-door delivery across the city, with live rider tracking." />
        )}
        {settings.referralEnabled ? (
          <PromoCard
            to="/account/referral"
            tone="orange"
            icon={<Gift />}
            title={`Invite friends, earn ${money(settings.referralBonus)}`}
            text="Share your code — you get wallet credit when a friend completes their first order."
          />
        ) : (
          <PromoCard to="/offers" tone="red" icon={<TicketPercent />} title="Offers & coupons" text="Grab today's deals and save on your next order." />
        )}
        {!parcelEnabled && settings.referralEnabled && (
          <PromoCard to="/offers" tone="red" icon={<TicketPercent />} title="Offers & coupons" text="Grab today's deals and save on your next order." />
        )}
      </div>

      <AccountMenu className="lg:hidden" />
    </div>
  );
}

function RunningOrders({ uid, count }: { uid: number; count: number }) {
  const q = useQuery({
    queryKey: ['customer', 'orders', 'running', uid],
    queryFn: () => api.get<Paged<Order>>('/orders', { scope: 'running', limit: 3 }),
    enabled: !!uid,
  });
  const orders = q.data?.data ?? [];
  const total = Math.max(count, q.data?.total ?? 0);
  if (!orders.length) return null;
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-r from-brand-600 to-brand-700 px-4 py-4 text-white sm:px-5">
        <span aria-hidden className="pointer-events-none absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/10" />
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <Truck className="h-5 w-5" />
          <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-300 ring-2 ring-brand-600" />
          </span>
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="font-bold leading-tight">{plural(total, 'order')} in progress</p>
          <p className="mt-0.5 truncate text-sm text-white/80">Follow every step live, right up to your door.</p>
        </div>
        <LinkButton to="/orders" variant="white" size="sm" className="relative" rightIcon={<ArrowRight className="h-4 w-4" />}>
          Track
        </LinkButton>
      </div>
      <ul className="divide-y divide-line">
        {orders.map((o) => {
          const parcel = o.orderType === 'parcel';
          const title = o.store?.name ?? (parcel ? `Parcel · ${o.parcelCategory?.name ?? 'Delivery'}` : `Order #${o.code}`);
          return (
            <li key={o.id}>
              <Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 sm:px-5">
                {o.store?.logo ? (
                  <Img src={o.store.logo} alt="" className="h-10 w-10 shrink-0 rounded-xl border border-line" />
                ) : (
                  <IconBadge tone={parcel ? 'amber' : 'gray'}>
                    <Package />
                  </IconBadge>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{title}</p>
                  <p className="truncate text-xs text-muted">
                    #{o.code} · {money(o.total)} · {timeAgo(o.createdAt)}
                  </p>
                  <div className="mt-1.5 sm:hidden">
                    <StatusBadge status={o.status} />
                  </div>
                </div>
                <span className="hidden shrink-0 sm:block">
                  <StatusBadge status={o.status} />
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function PromoCard({ to, icon, title, text, tone }: { to: string; icon: ReactNode; title: string; text: string; tone: Tone }) {
  return (
    <Link to={to} className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
      <IconBadge tone={tone} size="lg">
        {icon}
      </IconBadge>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink group-hover:text-brand-700">{title}</p>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
    </Link>
  );
}
