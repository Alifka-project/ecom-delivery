import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home, Package, Search, ShoppingBag, UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import { cartCount, cartSubtotal, useCart } from '@/store/cart';
import { useUI } from '@/store/ui';
import { useCartCount } from './Header';

/** App-style bottom tab bar (phones / Android). */
export function BottomNav() {
  const { pathname } = useLocation();
  const openCart = useUI((s) => s.openCart);
  const count = useCartCount();
  const tab = 'relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition [&_svg]:h-[22px] [&_svg]:w-[22px]';
  const color = (active: boolean) => (active ? 'text-brand-700' : 'text-slate-400 hover:text-slate-600');
  const links = [
    { to: '/', label: 'Home', icon: <Home />, active: pathname === '/' || pathname.startsWith('/m/') },
    { to: '/search', label: 'Search', icon: <Search />, active: pathname.startsWith('/search') },
  ];
  const right = [
    { to: '/orders', label: 'Orders', icon: <Package />, active: pathname.startsWith('/orders') },
    { to: '/account', label: 'Account', icon: <UserRound />, active: pathname.startsWith('/account') },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur pb-safe lg:hidden" aria-label="Main">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {links.map((l) => (
          <Link key={l.to} to={l.to} className={cn(tab, color(l.active))}>
            {l.icon}
            {l.label}
          </Link>
        ))}
        <button onClick={openCart} className={cn(tab, 'text-slate-400')} aria-label="Cart">
          <span className="-mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-700/30 ring-4 ring-white [&_svg]:h-[22px] [&_svg]:w-[22px]">
            <ShoppingBag />
          </span>
          <span className={count ? 'text-brand-700' : ''}>Cart</span>
          {count > 0 && (
            <span className="absolute right-[calc(50%-26px)] top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{count}</span>
          )}
        </button>
        {right.map((l) => (
          <Link key={l.to} to={l.to} className={cn(tab, color(l.active))}>
            {l.icon}
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** "3 items · $24.50 — View cart" bar for the module being browsed (phones only). */
export function FloatingCartBar() {
  const { pathname } = useLocation();
  const moduleId = useUI((s) => s.currentModuleId);
  const openCart = useUI((s) => s.openCart);
  const cart = useCart((s) => (moduleId ? s.carts[moduleId] : undefined));
  const show = !!cart?.lines.length && /^\/(m|store|category|campaign|search)\b/.test(pathname);
  if (!show || !cart) return null;
  const n = cartCount(cart);
  return (
    <>
      <div className="h-16 lg:hidden" />
      <button
        onClick={openCart}
        className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex animate-slide-up items-center gap-3 rounded-2xl bg-brand-600 px-4 py-3 text-white shadow-lift lg:hidden"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <ShoppingBag className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1 text-left leading-tight">
          <span className="block truncate text-xs text-white/80">
            {n} {n === 1 ? 'item' : 'items'} · {cart.store.name}
          </span>
          <span className="block text-[15px] font-bold">{money(cartSubtotal(cart))}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-bold">
          View cart <ChevronRight className="h-4 w-4" />
        </span>
      </button>
    </>
  );
}
