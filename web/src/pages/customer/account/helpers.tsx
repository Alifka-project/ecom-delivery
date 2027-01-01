import { useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NavigateFunction } from 'react-router-dom';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/format';
import type { PaymentStart } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { Skeleton } from '@/components/ui';

export interface AccountSummary {
  orders: number;
  running: number;
  wishlist: number;
  addresses: number;
  walletBalance: number;
  loyaltyPoints: number;
}

/** Signed-in user id (0 when signed out) — part of every account query key so caches never leak between users. */
export const useUid = () => useAuth((s) => s.user?.id ?? 0);

export const summaryKey = (uid: number) => ['customer', 'summary', uid] as const;

export function useAccountSummary() {
  const uid = useUid();
  return useQuery({ queryKey: summaryKey(uid), queryFn: () => api.get<AccountSummary>('/customer/summary'), enabled: !!uid, staleTime: 10_000 });
}

/** Keeps the cached summary and the session user in step with a fresher wallet balance / points value. */
export function useSyncBalances(walletBalance?: number, loyaltyPoints?: number) {
  const qc = useQueryClient();
  const uid = useUid();
  useEffect(() => {
    if (walletBalance === undefined && loyaltyPoints === undefined) return;
    const patch = {
      ...(walletBalance !== undefined ? { walletBalance } : {}),
      ...(loyaltyPoints !== undefined ? { loyaltyPoints } : {}),
    };
    qc.setQueryData<AccountSummary>(summaryKey(uid), (s) => (s ? { ...s, ...patch } : s));
    const { user, setSession } = useAuth.getState();
    const changed = user && ((walletBalance !== undefined && user.walletBalance !== walletBalance) || (loyaltyPoints !== undefined && user.loyaltyPoints !== loyaltyPoints));
    if (user && changed) setSession({ user: { ...user, ...patch } });
  }, [walletBalance, loyaltyPoints, uid, qc]);
}

/** Sends the shopper to the payment page returned by the API (built-in sandbox or Stripe Checkout). */
export function redirectToPayment(p: PaymentStart, navigate: NavigateFunction) {
  if (p.redirectUrl) window.location.href = p.redirectUrl;
  else if (p.redirectPath) navigate(p.redirectPath);
}

/** "order_refund" → "Order refund" */
export const humanize = (s: string) => {
  const t = s.replace(/[_-]+/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : s;
};

const ICON_TONES: Record<Tone | 'brand', string> = {
  brand: 'bg-brand-50 text-brand-700',
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  violet: 'bg-violet-50 text-violet-600',
  sky: 'bg-sky-50 text-sky-600',
  orange: 'bg-orange-50 text-orange-600',
};

/** Rounded, tinted square holding an icon. */
export function IconBadge({ tone = 'gray', size = 'md', className, children }: { tone?: Tone | 'brand'; size?: 'sm' | 'md' | 'lg'; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'sm' && 'h-9 w-9 rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]',
        size === 'md' && 'h-10 w-10 rounded-xl [&_svg]:h-5 [&_svg]:w-5',
        size === 'lg' && 'h-12 w-12 rounded-2xl [&_svg]:h-[22px] [&_svg]:w-[22px]',
        ICON_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Placeholder rows for transaction-style lists. */
export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-3.5">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Decorative circles for gradient hero cards. */
export function HeroDecor() {
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute -bottom-16 right-16 h-36 w-36 rounded-full bg-white/[0.06]" />
    </>
  );
}
