import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Clock, LogOut, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSessionRefresh } from '@/hooks/useSession';
import { useAuth } from '@/store/auth';
import { Button, buttonClass, PageLoader } from '@/components/ui';
import { Logo } from '@/components/common/Logo';

export type Portal = 'vendor' | 'driver' | 'admin';

export function loginPath(next: string, as?: Portal) {
  const sp = new URLSearchParams({ next });
  if (as) sp.set('as', as);
  return `/login?${sp}`;
}

/** Redirects to the login page (remembering where to come back) when signed out. */
export function RequireAuth({ children, as }: { children: ReactNode; as?: Portal }) {
  const token = useAuth((s) => s.token);
  const loc = useLocation();
  if (!token) return <Navigate to={loginPath(loc.pathname + loc.search, as)} replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const loc = useLocation();
  if (!token) return <Navigate to={loginPath(loc.pathname + loc.search, 'admin')} replace />;
  if (user?.role !== 'admin') return <NoAccess title="Admins only" message="This area is only available to platform administrators." />;
  return <>{children}</>;
}

/** Seller center: needs a store; shows the application status until it is approved. */
export function RequireVendor({ children }: { children: ReactNode }) {
  const { token, store } = useAuth();
  const loc = useLocation();
  const q = useSessionRefresh();
  if (!token) return <Navigate to={loginPath(loc.pathname + loc.search, 'vendor')} replace />;
  if (!store && q.isLoading) return <PageLoader className="min-h-screen" />;
  if (!store) return <Navigate to="/join/seller" replace />;
  if (store.status !== 'approved') return <AccountStatusScreen kind="store" status={store.status} reason={store.rejectReason} name={store.name} />;
  return <>{children}</>;
}

/** Rider app: needs an approved delivery-partner profile. */
export function RequireDriver({ children }: { children: ReactNode }) {
  const { token, deliveryMan } = useAuth();
  const loc = useLocation();
  const q = useSessionRefresh();
  if (!token) return <Navigate to={loginPath(loc.pathname + loc.search, 'driver')} replace />;
  if (!deliveryMan && q.isLoading) return <PageLoader className="min-h-screen" />;
  if (!deliveryMan) return <Navigate to="/join/driver" replace />;
  if (deliveryMan.status !== 'approved') return <AccountStatusScreen kind="driver" status={deliveryMan.status} reason={deliveryMan.rejectReason} />;
  return <>{children}</>;
}

export function NoAccess({ title, message }: { title: string; message: string }) {
  return (
    <CenteredCard>
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <ShieldAlert className="h-7 w-7" />
      </span>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <div className="mt-6 flex justify-center gap-2">
        <Link to="/" className={buttonClass('outline')}>
          Back to store
        </Link>
      </div>
    </CenteredCard>
  );
}

export function AccountStatusScreen({ kind, status, reason, name }: { kind: 'store' | 'driver'; status: string; reason?: string | null; name?: string }) {
  const qc = useQueryClient();
  const logout = useAuth((s) => s.logout);
  const what = kind === 'store' ? 'store' : 'delivery partner account';
  const content =
    status === 'pending'
      ? {
          icon: <Clock className="h-7 w-7" />,
          tone: 'bg-amber-50 text-amber-600',
          title: kind === 'store' ? `${name || 'Your store'} is under review` : 'Your rider application is under review',
          text: `Thanks for applying! Our team is reviewing your ${what}. You'll get a notification as soon as it's approved — usually within 24 hours.`,
        }
      : status === 'rejected'
        ? {
            icon: <XCircle className="h-7 w-7" />,
            tone: 'bg-rose-50 text-rose-600',
            title: 'Application not approved',
            text: reason ? `Reason: ${reason}` : `Unfortunately your ${what} application was not approved. Contact support for details.`,
          }
        : {
            icon: <ShieldAlert className="h-7 w-7" />,
            tone: 'bg-rose-50 text-rose-600',
            title: 'Account suspended',
            text: reason || `Your ${what} has been suspended. Please contact support.`,
          };
  return (
    <CenteredCard>
      <span className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ${content.tone}`}>{content.icon}</span>
      <h1 className="text-xl font-bold">{content.title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{content.text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => qc.invalidateQueries({ queryKey: ['me'] })}>
          Refresh status
        </Button>
        <Link to="/" className={buttonClass('soft')}>
          Go to storefront
        </Link>
        <Button variant="ghost" leftIcon={<LogOut className="h-4 w-4" />} onClick={logout}>
          Sign out
        </Button>
      </div>
    </CenteredCard>
  );
}

function CenteredCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
      <Logo className="mb-8" />
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-8 text-center shadow-soft">{children}</div>
    </div>
  );
}
