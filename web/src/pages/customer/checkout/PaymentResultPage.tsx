import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import type { PaymentView } from '@/lib/types';
import { EmptyState, ErrorState, LinkButton, Spinner } from '@/components/ui';
import { PaymentOutcome, PaymentShell, paymentDestination } from './paymentShared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/** Return page for the external (Stripe) checkout: confirms the result with the server, polling briefly while the bank settles. */
export default function PaymentResultPage() {
  const [sp] = useSearchParams();
  useDocumentTitle('Payment status');
  const ref = sp.get('ref') || '';
  const canceled = sp.get('canceled') === '1';
  const [cancelDone, setCancelDone] = useState(!canceled);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 45_000);
    return () => clearTimeout(t);
  }, []);

  // a canceled checkout marks the payment canceled first, then shows the outcome
  useEffect(() => {
    if (!canceled || !ref) return;
    api
      .post(`/payments/${ref}/cancel`)
      .catch(() => undefined)
      .finally(() => setCancelDone(true));
  }, [canceled, ref]);

  const q = useQuery({
    queryKey: ['payment', ref, 'result'],
    queryFn: () => api.get<PaymentView>(`/payments/${ref}`),
    enabled: !!ref && cancelDone,
    retry: 1,
    refetchInterval: (query) => (query.state.data?.status === 'pending' && !timedOut ? 2000 : false),
  });
  const v = q.data;

  if (!ref) {
    return (
      <PaymentShell>
        <div className="rounded-3xl border border-line bg-white shadow-soft">
          <EmptyState title="Missing payment reference" action={<LinkButton to="/orders">My orders</LinkButton>} />
        </div>
      </PaymentShell>
    );
  }
  if (q.isError) {
    return (
      <PaymentShell>
        <div className="rounded-3xl border border-line bg-white shadow-soft">
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </div>
      </PaymentShell>
    );
  }
  if (!v || (v.status === 'pending' && !timedOut)) {
    return (
      <PaymentShell>
        <div className="flex flex-col items-center rounded-3xl border border-line bg-white px-6 py-14 text-center shadow-soft">
          <Spinner className="h-8 w-8 text-brand-600" />
          <h1 className="mt-5 text-lg font-bold text-ink">Confirming your payment…</h1>
          <p className="mt-1 text-sm text-muted">This usually takes a few seconds. Please don't close this page.</p>
        </div>
      </PaymentShell>
    );
  }
  if (v.status === 'pending') {
    return (
      <PaymentShell>
        <div className="rounded-3xl border border-line bg-white shadow-soft">
          <EmptyState
            title="Still waiting for the bank"
            description="We'll update your order automatically as soon as the payment is confirmed."
            action={<LinkButton to={paymentDestination(v)}>{v.purpose === 'wallet_topup' ? 'Go to wallet' : 'View order'}</LinkButton>}
          />
        </div>
      </PaymentShell>
    );
  }
  return (
    <PaymentShell>
      <PaymentOutcome view={v} />
    </PaymentShell>
  );
}
