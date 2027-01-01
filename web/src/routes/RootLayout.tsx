import { Suspense } from 'react';
import { Link, Outlet, ScrollRestoration, useRouteError } from 'react-router-dom';
import { RealtimeBridge } from '@/components/common/RealtimeBridge';
import { useSessionRefresh } from '@/hooks/useSession';
import { buttonClass, PageLoader } from '@/components/ui';

export function RootLayout() {
  useSessionRefresh();
  return (
    <>
      <RealtimeBridge />
      <ScrollRestoration />
      <Suspense fallback={<PageLoader className="min-h-screen" />}>
        <Outlet />
      </Suspense>
    </>
  );
}

export function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center">
      <p className="text-6xl font-extrabold text-brand-600">404</p>
      <h1 className="mt-3 text-xl font-bold">We couldn't find that page</h1>
      <p className="mt-1.5 text-sm text-muted">The link may be broken or the page may have moved.</p>
      <Link to="/" className={buttonClass('primary', 'md', false, 'mt-6')}>
        Back to home
      </Link>
    </div>
  );
}

export function RouteError() {
  const err = useRouteError() as Error | undefined;
  // A new deployment can invalidate lazily-loaded chunks: reload once.
  if (err?.message?.includes('dynamically imported module') && !sessionStorage.getItem('chunk-reload')) {
    sessionStorage.setItem('chunk-reload', '1');
    window.location.reload();
  }
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{err?.message || 'An unexpected error occurred.'}</p>
      <button onClick={() => window.location.assign('/')} className={buttonClass('primary', 'md', false, 'mt-6')}>
        Reload app
      </button>
    </div>
  );
}
