import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BadgePercent, BellRing, Boxes, ChevronRight, ClipboardList, Flag, LayoutDashboard, MessageCircle, Settings, Star, Wallet,
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { reloadSession } from '@/hooks/useSession';
import { DashboardLayout, type NavSection } from '@/layouts/DashboardLayout';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { StoreCard, StoreOpenSwitch } from './components/StoreStatus';
import { useOrderCounts } from './hooks';

export default function VendorLayout() {
  const user = useAuth((s) => s.user);
  const counts = useOrderCounts();
  const unread = useQuery({ queryKey: ['chat', 'unread'], queryFn: () => api.get<{ count: number }>('/chat/unread'), refetchInterval: 120_000 });
  // The store's computed "open" flag depends on the clock (business hours) — refresh the session now and then.
  useQuery({ queryKey: ['vendor', 'session-poll'], queryFn: reloadSession, refetchInterval: 120_000, refetchOnMount: false });
  const c = counts.data;
  const nav: NavSection[] = [
    {
      items: [
        { to: '/vendor', label: 'Dashboard', icon: <LayoutDashboard />, end: true },
        { to: '/vendor/orders', label: 'Orders', icon: <ClipboardList />, badge: c?.pending },
      ],
    },
    {
      title: 'Catalog',
      items: [
        { to: '/vendor/items', label: 'Items', icon: <Boxes /> },
      ],
    },
    {
      title: 'Marketing',
      items: [
        { to: '/vendor/coupons', label: 'Coupons', icon: <BadgePercent /> },
        { to: '/vendor/campaigns', label: 'Campaigns', icon: <Flag /> },
        { to: '/vendor/reviews', label: 'Reviews', icon: <Star /> },
      ],
    },
    {
      title: 'Business',
      items: [
        { to: '/vendor/wallet', label: 'Wallet', icon: <Wallet /> },
        { to: '/vendor/chat', label: 'Messages', icon: <MessageCircle />, badge: unread.data?.count },
        { to: '/vendor/settings', label: 'Store settings', icon: <Settings /> },
      ],
    },
  ];

  return (
    <DashboardLayout
      subtitle="Seller center"
      homePath="/vendor"
      nav={nav}
      sidebarTop={<StoreCard />}
      topbar={<StoreOpenSwitch />}
      accountName={user?.name}
      accountSubtitle="Store owner"
      profilePath="/vendor/settings"
      orderPath={(id) => `/vendor/orders/${id}`}
    >
      <PendingOrdersBanner pending={c?.pending || 0} />
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </DashboardLayout>
  );
}

/** Reminder about orders waiting for confirmation, shown on pages that don't already list them. */
function PendingOrdersBanner({ pending }: { pending: number }) {
  const { pathname } = useLocation();
  const hidden = pathname === '/vendor' || pathname === '/vendor/' || pathname.startsWith('/vendor/orders');
  if (!pending || hidden) return null;
  return (
    <Link
      to="/vendor/orders?status=pending"
      className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition hover:bg-amber-100/70"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
        <BellRing className="h-4 w-4" />
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="font-bold">{plural(pending, 'new order')}</span> waiting for confirmation
      </span>
      <span className="hidden shrink-0 items-center gap-1 font-semibold sm:inline-flex">
        Review <ChevronRight className="h-4 w-4" />
      </span>
    </Link>
  );
}
