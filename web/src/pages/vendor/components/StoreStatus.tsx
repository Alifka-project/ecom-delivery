import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, confirm, RatingPill } from '@/components/ui';
import { reloadSession } from '@/hooks/useSession';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { PrivateStore } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { hhmmLabel, useStoreModule, useVendorStore } from '../helpers';

/** "Open" / "Closed" / "Outside hours" for the store's current state. */
export function storeState(store: Pick<PrivateStore, 'isOpen' | 'open' | 'opensAt' | 'closesAt'>) {
  if (!store.isOpen) return { label: 'Closed', tone: 'closed' as const, hint: 'Not accepting orders' };
  if (!store.open) return { label: 'Outside hours', tone: 'hours' as const, hint: `Opens at ${hhmmLabel(store.opensAt)}` };
  return { label: 'Open', tone: 'open' as const, hint: `Until ${hhmmLabel(store.closesAt)}` };
}

export function useToggleStoreOpen() {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    const store = useAuth.getState().store;
    if (!store || busy) return;
    if (store.isOpen) {
      const ok = await confirm({
        title: 'Close your store?',
        message: 'Customers won’t be able to place new orders until you open it again. Orders already placed are not affected.',
        confirmText: 'Close store',
        tone: 'danger',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const next = await api.post<PrivateStore>('/vendor/store/toggle-open');
      useAuth.getState().setSession({ store: next });
      toast.success(next.isOpen ? (next.open ? 'Your store is open for orders' : `Store opened — orders start at ${hhmmLabel(next.opensAt)}`) : 'Your store is now closed');
      await reloadSession().catch(() => undefined);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { toggle, busy };
}

/** Always-visible open/closed switch for the top bar. */
export function StoreOpenSwitch({ className }: { className?: string }) {
  const store = useVendorStore();
  const { toggle, busy } = useToggleStoreOpen();
  if (!store) return null;
  const st = storeState(store);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={store.isOpen}
      onClick={toggle}
      disabled={busy}
      title={st.hint}
      className={cn(
        'group inline-flex max-w-full items-center gap-2.5 rounded-full border py-1 pl-1 pr-3 text-left transition disabled:opacity-70',
        st.tone === 'open' && 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100/70',
        st.tone === 'hours' && 'border-amber-200 bg-amber-50 hover:bg-amber-100/70',
        st.tone === 'closed' && 'border-line bg-slate-50 hover:bg-slate-100',
        className,
      )}
    >
      <span className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors', store.isOpen ? 'bg-brand-600' : 'bg-slate-300')}>
        <span
          className={cn(
            'inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow transition-transform',
            store.isOpen ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        >
          {busy && <Loader2 className="h-3 w-3 animate-spin text-slate-500" />}
        </span>
      </span>
      <span className="min-w-0 leading-tight">
        <span
          className={cn(
            'block truncate text-[13px] font-bold',
            st.tone === 'open' ? 'text-emerald-800' : st.tone === 'hours' ? 'text-amber-800' : 'text-slate-700',
          )}
        >
          {st.label}
        </span>
        <span className="hidden truncate text-[11px] text-muted sm:block">{st.hint}</span>
      </span>
    </button>
  );
}

/** Store identity block at the top of the sidebar. */
export function StoreCard() {
  const store = useVendorStore();
  const mod = useStoreModule();
  if (!store) return null;
  const st = storeState(store);
  return (
    <Link to="/vendor/settings" className="flex items-center gap-3 rounded-2xl border border-line bg-slate-50/70 p-3 transition hover:border-slate-300 hover:bg-white">
      <span className="relative">
        <Avatar src={store.logo} name={store.name} size={42} rounded="xl" />
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white',
            st.tone === 'open' ? 'bg-emerald-500' : st.tone === 'hours' ? 'bg-amber-500' : 'bg-slate-400',
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">{store.name}</span>
        <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
          <span className="truncate">
            {mod.emoji} {mod.name || 'Store'}
          </span>
          <RatingPill value={store.rating} className="shrink-0" />
        </span>
      </span>
    </Link>
  );
}
