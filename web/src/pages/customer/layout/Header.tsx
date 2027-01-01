import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgePercent, Bike, ChevronDown, Heart, LogOut, MapPin, MessageCircle, Package, Search, ShieldCheck, ShoppingBag, Store as StoreIcon, Truck, UserRound, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import { useModules, useSettings } from '@/hooks/useConfig';
import { loginPath } from '@/routes/guards';
import { useAuth } from '@/store/auth';
import { allCarts, cartCount, useCart } from '@/store/cart';
import { useGeo } from '@/store/geo';
import { useUI } from '@/store/ui';
import { Avatar, Dropdown, LinkButton, MenuItem } from '@/components/ui';
import { Logo } from '@/components/common/Logo';
import { NotificationBell } from '@/components/common/NotificationBell';
import { shortAddress } from '@/components/shop';
import { HeaderSearch } from './HeaderSearch';

/** Pages where the shopper is browsing a module (search is scoped, module tab highlighted). */
export const BROWSING_RE = /^\/(m|store|item|category|campaign|search)\b/;

export function useCartCount() {
  const carts = useCart((s) => s.carts);
  return allCarts(carts).reduce((s, c) => s + cartCount(c), 0);
}

export function LocationButton({ className }: { className?: string }) {
  const location = useGeo((s) => s.location);
  const open = useUI((s) => s.openLocation);
  const named = location?.label && !['Pinned location', 'Current location'].includes(location.label);
  return (
    <button onClick={open} className={cn('group flex min-w-0 items-center gap-2.5 rounded-xl py-1.5 pl-1 pr-2 text-left transition hover:bg-slate-100', className)}>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
        <MapPin className="h-[18px] w-[18px]" />
        {location && !location.zoneId && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" title="Outside delivery area" />}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
          {named ? `Deliver to · ${location!.label}` : 'Deliver to'}
          <ChevronDown className="h-3 w-3 transition group-hover:translate-y-px" />
        </span>
        <span className="block truncate text-sm font-bold text-ink">{location ? shortAddress(location.address) : 'Set your location'}</span>
      </span>
    </button>
  );
}

function ModuleNav() {
  const modules = useModules();
  const current = useUI((s) => s.currentModuleId);
  const { pathname } = useLocation();
  const browsing = BROWSING_RE.test(pathname);
  const pill = (active: boolean) =>
    cn('inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition', active ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-ink');
  return (
    <div className="hidden border-t border-line/70 lg:block">
      <nav className="page-container no-scrollbar flex h-12 items-center gap-1 overflow-x-auto">
        <Link to="/" className={pill(pathname === '/')}>
          <span className="text-base leading-none">🏠</span> Home
        </Link>
        {modules.map((m) => {
          const parcel = m.type === 'parcel';
          const active = parcel ? pathname === '/parcel' : browsing && current === m.id;
          return (
            <Link key={m.id} to={parcel ? '/parcel' : `/m/${m.slug}`} className={pill(active)}>
              <span className="text-base leading-none">{m.icon}</span>
              {m.name}
            </Link>
          );
        })}
        <span className="flex-1" />
        <Link to="/offers" className={pill(pathname === '/offers')}>
          <BadgePercent className="h-4 w-4 text-rose-500" /> Offers
        </Link>
      </nav>
    </div>
  );
}

function AccountMenu() {
  const { user, store, deliveryMan, logout } = useAuth();
  const navigate = useNavigate();
  const settings = useSettings();
  if (!user) return null;
  return (
    <Dropdown
      className="w-64"
      trigger={
        <button className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-slate-100 lg:pr-2.5" aria-label="Account menu">
          <Avatar src={user.avatar} name={user.name} size={34} />
          <span className="hidden max-w-[110px] truncate text-sm font-semibold xl:block">{user.name.split(' ')[0]}</span>
          <ChevronDown className="hidden h-4 w-4 text-slate-400 lg:block" />
        </button>
      }
    >
      {(close) => {
        const go = (to: string) => {
          close();
          navigate(to);
        };
        return (
          <>
            <div className="px-3 py-2">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-muted">{user.email || user.phone}</p>
            </div>
            <div className="mx-1.5 mb-1.5 grid grid-cols-2 gap-1.5">
              <button onClick={() => go('/account/wallet')} className="rounded-xl bg-brand-50 px-2.5 py-2 text-left">
                <span className="block text-[11px] font-medium text-brand-700">Wallet</span>
                <span className="block text-sm font-bold text-brand-900">{money(user.walletBalance)}</span>
              </button>
              {settings.loyaltyEnabled ? (
                <button onClick={() => go('/account/loyalty')} className="rounded-xl bg-amber-50 px-2.5 py-2 text-left">
                  <span className="block text-[11px] font-medium text-amber-700">Points</span>
                  <span className="block text-sm font-bold text-amber-900">{user.loyaltyPoints}</span>
                </button>
              ) : (
                <button onClick={() => go('/offers')} className="rounded-xl bg-rose-50 px-2.5 py-2 text-left">
                  <span className="block text-[11px] font-medium text-rose-700">Offers</span>
                  <span className="block text-sm font-bold text-rose-900">Coupons</span>
                </button>
              )}
            </div>
            <div className="my-1 border-t border-line" />
            <MenuItem icon={<Package />} onClick={() => go('/orders')}>
              My orders
            </MenuItem>
            <MenuItem icon={<UserRound />} onClick={() => go('/account')}>
              My account
            </MenuItem>
            <MenuItem icon={<Heart />} onClick={() => go('/account/wishlist')}>
              Favourites
            </MenuItem>
            <MenuItem icon={<Wallet />} onClick={() => go('/account/wallet')}>
              Wallet
            </MenuItem>
            <MenuItem icon={<MessageCircle />} onClick={() => go('/account/chat')}>
              Messages
            </MenuItem>
            <div className="my-1 border-t border-line" />
            <MenuItem icon={<StoreIcon />} onClick={() => go(store ? '/vendor' : '/join/seller')}>
              {store ? 'Seller center' : 'Become a seller'}
            </MenuItem>
            <MenuItem icon={<Bike />} onClick={() => go(deliveryMan ? '/driver' : '/join/driver')}>
              {deliveryMan ? 'Rider app' : 'Deliver with us'}
            </MenuItem>
            {user.role === 'admin' && (
              <MenuItem icon={<ShieldCheck />} onClick={() => go('/admin')}>
                Admin panel
              </MenuItem>
            )}
            <div className="my-1 border-t border-line" />
            <MenuItem
              danger
              icon={<LogOut />}
              onClick={() => {
                close();
                logout();
                navigate('/');
                toast.success('You have been signed out');
              }}
            >
              Sign out
            </MenuItem>
          </>
        );
      }}
    </Dropdown>
  );
}

export function Header() {
  const token = useAuth((s) => s.token);
  const settings = useSettings();
  const openCart = useUI((s) => s.openCart);
  const count = useCartCount();
  const loc = useLocation();
  const showMobileSearch = loc.pathname === '/' || /^\/(m|category|campaign|offers)\b/.test(loc.pathname);
  const next = loc.pathname + loc.search;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur-md pt-safe">
      <div className="hidden border-b border-line/70 lg:block">
        <div className="page-container flex h-9 items-center justify-between gap-4 text-xs text-muted">
          <p className="flex min-w-0 items-center gap-1.5 truncate">
            <Truck className="h-3.5 w-3.5 shrink-0 text-brand-600" />
            {settings.freeDeliveryOver > 0 ? `Free delivery on orders over ${money(settings.freeDeliveryOver)}` : settings.businessTagline}
          </p>
          <nav className="flex shrink-0 items-center gap-5 font-medium">
            <Link to="/join/seller" className="hover:text-ink">
              Become a seller
            </Link>
            <Link to="/join/driver" className="hover:text-ink">
              Deliver with us
            </Link>
            <Link to="/faq" className="hover:text-ink">
              Help center
            </Link>
          </nav>
        </div>
      </div>
      <div className="page-container flex h-16 items-center gap-2 lg:h-[72px] lg:gap-6">
        <Logo className="hidden lg:flex" />
        <Logo compact className="lg:hidden" />
        <LocationButton className="flex-1 lg:max-w-[250px] lg:flex-none" />
        <HeaderSearch className="hidden flex-1 lg:block" />
        <div className="flex shrink-0 items-center gap-1">
          {token && <NotificationBell orderPath={(id) => `/orders/${id}`} allPath="/account/notifications" />}
          <button
            onClick={openCart}
            className="relative hidden h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 lg:flex"
            aria-label="Open cart"
          >
            <ShoppingBag className="h-5 w-5" />
            Cart
            {count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">{count}</span>}
          </button>
          {token ? (
            <span className="hidden lg:block">
              <AccountMenu />
            </span>
          ) : (
            <LinkButton to={loginPath(next)} size="sm" className="ml-1">
              Sign in
            </LinkButton>
          )}
        </div>
      </div>
      {showMobileSearch && (
        <div className="page-container pb-3 lg:hidden">
          <Link to="/search" className="flex h-11 items-center gap-2.5 rounded-2xl border border-line bg-slate-50 px-3.5 text-sm text-slate-400">
            <Search className="h-4 w-4" />
            Search stores, groceries, meals…
          </Link>
        </div>
      )}
      <ModuleNav />
    </header>
  );
}
