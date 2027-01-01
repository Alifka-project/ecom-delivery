import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, CreditCard, Landmark, Lock, Smartphone } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money } from '@/lib/format';
import type { PaymentView } from '@/lib/types';
import { Button, EmptyState, ErrorState, LinkButton, Skeleton } from '@/components/ui';
import { PaymentOutcome, PaymentShell, paymentDestination } from './paymentShared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const METHODS = [
  { key: 'card', label: 'Card', icon: CreditCard, detail: 'Test Visa •••• 4242 · exp 12/34' },
  { key: 'wallet', label: 'Mobile wallet', icon: Smartphone, detail: 'Test mobile wallet account' },
  { key: 'bank', label: 'Bank transfer', icon: Landmark, detail: 'Test bank account' },
] as const;

/**
 * Built-in sandbox gateway. It behaves like a hosted checkout page but never asks for real card
 * details — the customer simply simulates a successful or failed payment.
 */
export default function PayPage() {
  const { ref = '' } = useParams();
  const navigate = useNavigate();
  useDocumentTitle('Complete your payment');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['payment', ref], queryFn: () => api.get<PaymentView>(`/payments/${ref}`), retry: false });
  const [method, setMethod] = useState<(typeof METHODS)[number]['key']>('card');
  const [busy, setBusy] = useState<'success' | 'fail' | 'cancel' | null>(null);
  const v = q.data;

  const act = async (outcome: 'success' | 'fail' | 'cancel') => {
    setBusy(outcome);
    try {
      const next =
        outcome === 'cancel'
          ? await api.post<PaymentView>(`/payments/${ref}/cancel`)
          : await api.post<PaymentView>(`/payments/${ref}/sandbox`, { outcome });
      qc.setQueryData(['payment', ref], next);
      if (outcome === 'cancel') {
        toast('Payment canceled', { description: next.purpose === 'order' ? 'You can pay later or switch to cash from the order page.' : undefined });
        navigate(paymentDestination(next), { replace: true });
      }
    } catch (e) {
      toast.error(errorMessage(e));
      void q.refetch();
    } finally {
      setBusy(null);
    }
  };

  if (q.isLoading) {
    return (
      <PaymentShell testMode>
        <Skeleton className="h-[480px] rounded-3xl" />
      </PaymentShell>
    );
  }
  if (q.isError || !v) {
    return (
      <PaymentShell>
        <div className="rounded-3xl border border-line bg-white shadow-soft">
          {q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : (
            <EmptyState title="Payment not found" action={<LinkButton to="/orders">My orders</LinkButton>} />
          )}
        </div>
      </PaymentShell>
    );
  }
  if (v.status !== 'pending') {
    return (
      <PaymentShell testMode={v.gateway === 'sandbox'}>
        <PaymentOutcome view={v} />
      </PaymentShell>
    );
  }

  const orderClosed = v.purpose === 'order' && v.order && v.order.status !== 'awaiting_payment';
  const external = v.gateway !== 'sandbox';

  return (
    <PaymentShell testMode>
      <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-soft">
        <div className="border-b border-line bg-slate-50/70 px-6 py-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Pay {v.merchant}</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-ink">{money(v.amount)}</p>
          <p className="mt-1 text-sm text-slate-600">
            {v.purpose === 'wallet_topup' ? 'Wallet top-up' : v.order ? `Order #${v.order.code}${v.order.storeName ? ` · ${v.order.storeName}` : ''}` : 'Payment'}
          </p>
          <p className="mt-0.5 text-xs text-muted">Started {dateTime(v.createdAt)}</p>
        </div>

        <div className="space-y-5 p-6">
          {orderClosed ? (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              This order is no longer waiting for payment, so there is nothing to pay.
            </p>
          ) : external ? (
            <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-sm text-sky-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              This payment is handled by an external gateway. Return to your order to continue.
            </p>
          ) : (
            <>
              <div>
                <p className="mb-2 text-sm font-semibold text-ink">Pay with</p>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setMethod(m.key)}
                      className={cn(
                        'flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-semibold transition',
                        method === m.key ? 'border-brand-500 bg-brand-50/60 text-brand-800 ring-4 ring-brand-500/10' : 'border-line text-slate-600 hover:border-slate-300',
                      )}
                    >
                      <m.icon className="h-5 w-5" />
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="mt-3 rounded-xl border border-dashed border-line bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-600">{METHODS.find((m) => m.key === method)!.detail}</p>
                <p className="mt-2 text-xs text-muted">This is a test gateway. No card details are needed — choose the result you want to simulate.</p>
              </div>
              <div className="space-y-2.5">
                <Button full size="lg" leftIcon={<Lock className="h-4 w-4" />} loading={busy === 'success'} disabled={!!busy} onClick={() => act('success')}>
                  Pay {money(v.amount)}
                </Button>
                <Button full variant="danger-soft" loading={busy === 'fail'} disabled={!!busy} onClick={() => act('fail')}>
                  Simulate a failed payment
                </Button>
              </div>
            </>
          )}
          <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
            {orderClosed || external ? (
              <Link to={paymentDestination(v)} replace className="font-semibold text-brand-700 hover:underline">
                {v.purpose === 'wallet_topup' ? 'Back to wallet' : 'View order'}
              </Link>
            ) : (
              <button onClick={() => act('cancel')} disabled={!!busy} className="font-semibold text-slate-500 hover:text-ink disabled:opacity-50">
                Cancel and return
              </button>
            )}
            <span className="flex items-center gap-1 text-xs text-muted">
              <Lock className="h-3 w-3" /> Encrypted
            </span>
          </div>
        </div>
      </div>
    </PaymentShell>
  );
}
