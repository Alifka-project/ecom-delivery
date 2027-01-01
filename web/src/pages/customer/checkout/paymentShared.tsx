import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, CircleSlash, ShieldCheck, XCircle } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { PaymentStart, PaymentView } from '@/lib/types';
import { reloadSession } from '@/hooks/useSession';
import { Button, LinkButton } from '@/components/ui';
import { Logo } from '@/components/common/Logo';

/** Where the customer goes once a payment is finished. */
export function paymentDestination(v: PaymentView, outcome: 'success' | 'other' = 'other') {
  if (v.purpose === 'wallet_topup') return `/account/wallet${outcome === 'success' ? '?topup=success' : ''}`;
  if (v.order) return `/orders/${v.order.id}${outcome === 'success' ? '?paid=1' : ''}`;
  return '/orders';
}

/** Refreshes everything a finished payment can change (orders, wallet, header balance). */
export function useAfterPayment() {
  const qc = useQueryClient();
  return (v: PaymentView) => {
    void qc.invalidateQueries({
      predicate: (q) => q.queryKey.some((k) => typeof k === 'string' && ['orders', 'order', 'wallet', 'me', 'summary', 'payment'].includes(k)),
    });
    if (v.purpose === 'wallet_topup' || v.status === 'success') void reloadSession().catch(() => undefined);
  };
}

/** Starts a fresh digital payment for an unpaid order and sends the customer to the gateway. */
export function useRetryOrderPayment() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const retry = async (orderId: number) => {
    setBusy(true);
    try {
      const res = await api.post<{ payment?: PaymentStart }>(`/orders/${orderId}/pay`, { paymentMethod: 'digital' });
      if (res.payment?.redirectUrl) window.location.href = res.payment.redirectUrl;
      else if (res.payment?.redirectPath) navigate(res.payment.redirectPath, { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { retry, busy };
}

/** Full-screen shell for the gateway / result screens (no store header). */
export function PaymentShell({ children, testMode }: { children: ReactNode; testMode?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-brand-50/70 via-canvas to-canvas">
      {testMode && <div className="bg-amber-400 px-4 py-1.5 text-center text-xs font-bold tracking-wide text-amber-950">TEST MODE · no real money is charged</div>}
      <header className="page-container flex h-16 items-center justify-between">
        <Logo />
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <ShieldCheck className="h-4 w-4 text-brand-600" /> Secure checkout
        </span>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4 sm:pt-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

const OUTCOME = {
  success: { icon: CheckCircle2, ring: 'bg-brand-50 text-brand-600', title: 'Payment successful' },
  failed: { icon: XCircle, ring: 'bg-rose-50 text-rose-600', title: 'Payment failed' },
  canceled: { icon: CircleSlash, ring: 'bg-slate-100 text-slate-500', title: 'Payment canceled' },
} as const;

/** Final state of a payment with the next actions. Auto-continues after a successful payment. */
export function PaymentOutcome({ view }: { view: PaymentView }) {
  const navigate = useNavigate();
  const after = useAfterPayment();
  const { retry, busy } = useRetryOrderPayment();
  const status = view.status === 'pending' ? 'canceled' : view.status;
  const meta = OUTCOME[status];
  const Icon = meta.icon;
  const success = status === 'success';
  const orderOpen = view.order?.status === 'awaiting_payment';
  const dest = paymentDestination(view, success ? 'success' : 'other');
  const [left, setLeft] = useState(4);

  useEffect(() => {
    after(view);
  }, [view.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!success) return;
    if (left <= 0) {
      navigate(dest, { replace: true });
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [success, left, dest, navigate]);

  const what = view.purpose === 'wallet_topup' ? 'Wallet top-up' : view.order ? `Order #${view.order.code}${view.order.storeName ? ` · ${view.order.storeName}` : ''}` : 'Payment';

  return (
    <div className="rounded-3xl border border-line bg-white p-6 text-center shadow-soft sm:p-8">
      <span className={cn('mx-auto flex h-16 w-16 items-center justify-center rounded-full', meta.ring)}>
        <Icon className="h-8 w-8" />
      </span>
      <h1 className="mt-4 text-xl font-extrabold text-ink">{meta.title}</h1>
      <p className="mt-1 text-sm text-muted">{what}</p>
      <p className="mt-4 text-3xl font-extrabold tracking-tight text-ink">{money(view.amount)}</p>
      <p className="mt-1 font-mono text-[11px] text-slate-400">Ref {view.ref}</p>

      <div className="mt-6 space-y-2.5 text-sm">
        {success ? (
          <>
            <p className="text-slate-600">
              {view.purpose === 'wallet_topup' ? 'The money is now in your wallet.' : 'Your order has been sent to the store.'} Redirecting in {Math.max(left, 0)}s…
            </p>
            <Button full size="lg" onClick={() => navigate(dest, { replace: true })}>
              {view.purpose === 'wallet_topup' ? 'Go to wallet' : 'Track order'}
            </Button>
          </>
        ) : (
          <>
            <p className="text-slate-600">
              {view.purpose === 'wallet_topup'
                ? 'Nothing was added to your wallet. You can try again from the wallet page.'
                : orderOpen
                  ? 'Your order is saved but not placed yet. Try again, or switch to another payment method from the order page.'
                  : 'This order is no longer waiting for payment.'}
            </p>
            {view.order && orderOpen && (
              <Button full size="lg" loading={busy} onClick={() => retry(view.order!.id)}>
                Try again
              </Button>
            )}
            <LinkButton to={dest} replace full size="lg" variant={view.order && orderOpen ? 'outline' : 'primary'}>
              {view.purpose === 'wallet_topup' ? 'Back to wallet' : 'View order'}
            </LinkButton>
          </>
        )}
      </div>
    </div>
  );
}
