import { Suspense } from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Card, Skeleton } from '@/components/ui';
import { AccountSidebar, ProfileCard } from './nav';

const TITLES: Record<string, string> = {
  '/account': 'My account',
  '/account/profile': 'Profile',
  '/account/addresses': 'Saved addresses',
  '/account/wallet': 'Wallet',
  '/account/loyalty': 'Loyalty points',
  '/account/referral': 'Refer & earn',
  '/account/wishlist': 'Favourites',
  '/account/notifications': 'Notifications',
  '/account/chat': 'Messages',
};

function PageFallback() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}

/**
 * Account area shell. Desktop: profile card + navigation on the left, page on the right.
 * Phones: no sidebar — the /account overview is the menu and sub-pages get a back link.
 */
export default function AccountLayout() {
  const isOverview = !!useMatch({ path: '/account', end: true });
  const { pathname } = useLocation();
  // The account pages don't set their own titles, so the layout does it for them.
  useDocumentTitle(TITLES[pathname.replace(/\/+$/, '')] ?? 'My account');
  return (
    <div className="page-container py-6 lg:py-8">
      <div className="lg:grid lg:grid-cols-[272px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="hidden space-y-4 lg:block">
          <ProfileCard />
          <Card padded={false} className="p-3">
            <AccountSidebar />
          </Card>
        </aside>
        <div className="min-w-0">
          {!isOverview && (
            <Link to="/account" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-brand-700 lg:hidden">
              <ArrowLeft className="h-4 w-4" />
              My account
            </Link>
          )}
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
