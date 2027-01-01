import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Store as StoreIcon, Trash2, Truck } from 'lucide-react';
import { money } from '@/lib/format';
import { useModuleById, useSettings } from '@/hooks/useConfig';
import { loginPath } from '@/routes/guards';
import { useAuth } from '@/store/auth';
import { allCarts, cartCount, cartSubtotal, useCart, type Cart, type CartLine } from '@/store/cart';
import { useUI } from '@/store/ui';
import { Button, confirm, Drawer, EmptyState, Img, ProgressBar, QuantityStepper } from '@/components/ui';

/** "Large, Extra cheese" */
export const lineOptionsText = (l: Pick<CartLine, 'variation' | 'addons'>) =>
  [...l.variation.map((v) => v.option), ...l.addons.map((a) => `+ ${a.name}`)].join(', ');

export function CartLineRow({ cart, line }: { cart: Cart; line: CartLine }) {
  const setQty = useCart((s) => s.setQty);
  const limits = [line.stock, line.maxOrderQty].filter((n): n is number => typeof n === 'number' && n > 0);
  const max = limits.length ? Math.min(...limits) : null;
  const opts = lineOptionsText(line);
  const each = line.unitPrice - line.unitDiscount;
  return (
    <div className="flex gap-3 py-3">
      <Img src={line.image} alt={line.name} className="h-14 w-14 shrink-0 rounded-xl border border-line" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{line.name}</p>
        {opts && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{opts}</p>}
        <div className="mt-2 flex items-center justify-between gap-2">
          <QuantityStepper size="sm" value={line.quantity} max={max} onChange={(v) => setQty(cart.moduleId, line.key, v)} />
          <div className="text-right leading-tight">
            <p className="text-sm font-bold text-ink">{money(each * line.quantity)}</p>
            {line.unitDiscount > 0 && <p className="text-[11px] text-muted line-through">{money(line.unitPrice * line.quantity)}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Progress towards the store minimum and the platform free-delivery threshold. */
export function CartThresholds({ cart }: { cart: Cart }) {
  const settings = useSettings();
  const subtotal = cartSubtotal(cart);
  const min = cart.store.minimumOrder || 0;
  if (min > 0 && subtotal < min) {
    return (
      <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
        <p className="font-semibold">Add {money(min - subtotal)} more to reach the {money(min)} minimum order</p>
        <ProgressBar value={(subtotal / min) * 100} tone="amber" className="mt-2 bg-amber-100" />
      </div>
    );
  }
  if (cart.store.freeDelivery) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-xs font-semibold text-brand-800">
        <Truck className="h-4 w-4" /> This store delivers for free
      </p>
    );
  }
  if (settings.freeDeliveryOver > 0) {
    const left = settings.freeDeliveryOver - subtotal;
    return left > 0 ? (
      <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
        <p className="flex items-center gap-2 font-semibold">
          <Truck className="h-4 w-4 text-brand-600" /> Add {money(left)} more for free delivery
        </p>
        <ProgressBar value={(subtotal / settings.freeDeliveryOver) * 100} className="mt-2" />
      </div>
    ) : (
      <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-xs font-semibold text-brand-800">
        <Truck className="h-4 w-4" /> You've unlocked free delivery
      </p>
    );
  }
  return null;
}

function CartGroup({ cart, onDone }: { cart: Cart; onDone: () => void }) {
  const navigate = useNavigate();
  const token = useAuth((s) => s.token);
  const clear = useCart((s) => s.clear);
  const module = useModuleById(cart.moduleId);
  const subtotal = cartSubtotal(cart);
  const belowMin = (cart.store.minimumOrder || 0) > subtotal;
  const checkout = () => {
    onDone();
    const path = `/checkout/${cart.moduleId}`;
    navigate(token ? path : loginPath(path));
  };
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex items-center gap-3 border-b border-line bg-slate-50/70 px-4 py-3">
        <Img src={cart.store.logo} alt="" className="h-9 w-9 shrink-0 rounded-xl border border-line bg-white" />
        <div className="min-w-0 flex-1">
          <Link to={`/store/${cart.store.slug}`} onClick={onDone} className="block truncate text-sm font-bold text-ink hover:text-brand-700">
            {cart.store.name}
          </Link>
          <p className="text-xs text-muted">
            {module?.icon} {module?.name} · {cartCount(cart)} {cartCount(cart) === 1 ? 'item' : 'items'}
          </p>
        </div>
        <button
          onClick={async () => {
            if (await confirm({ title: 'Clear this cart?', message: `Remove all items from ${cart.store.name}?`, tone: 'danger', confirmText: 'Clear cart' })) clear(cart.moduleId);
          }}
          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
          aria-label="Clear cart"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </header>
      <div className="divide-y divide-line px-4">
        {cart.lines.map((l) => (
          <CartLineRow key={l.key} cart={cart} line={l} />
        ))}
      </div>
      <div className="space-y-3 border-t border-line px-4 py-3.5">
        <CartThresholds cart={cart} />
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Subtotal</span>
          <span className="text-base font-bold text-ink">{money(subtotal)}</span>
        </div>
        <Button full size="lg" disabled={belowMin} onClick={checkout}>
          {belowMin ? 'Minimum order not reached' : 'Go to checkout'}
        </Button>
      </div>
    </section>
  );
}

/** Slide-over cart: one cart per module (each from a single store). */
export function CartDrawer() {
  const open = useUI((s) => s.cartOpen);
  const close = useUI((s) => s.closeCart);
  const carts = useCart((s) => s.carts);
  const list = allCarts(carts).sort((a, b) => b.updatedAt - a.updatedAt);
  const total = list.reduce((s, c) => s + cartCount(c), 0);
  return (
    <Drawer
      open={open}
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-brand-600" /> Your cart
          {total > 0 && <span className="text-sm font-medium text-muted">· {total} {total === 1 ? 'item' : 'items'}</span>}
        </span>
      }
    >
      {list.length === 0 ? (
        <EmptyState
          className="h-full"
          icon={<ShoppingBag />}
          title="Your cart is empty"
          description="Explore stores near you and add your favourites."
          action={
            <Button onClick={close} leftIcon={<StoreIcon className="h-4 w-4" />}>
              Start shopping
            </Button>
          }
        />
      ) : (
        <div className="space-y-4 bg-canvas p-4">
          {list.length > 1 && <p className="text-xs text-muted">You have carts from {list.length} services. Each one checks out separately.</p>}
          {list.map((c) => (
            <CartGroup key={c.moduleId} cart={c} onDone={close} />
          ))}
        </div>
      )}
    </Drawer>
  );
}
