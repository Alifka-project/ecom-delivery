import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { RequireAdmin } from '@/routes/guards';

const AdminLayout = lazy(() => import('./AdminLayout'));
// Operations
const DashboardPage = lazy(() => import('./DashboardPage'));
const OrdersPage = lazy(() => import('./OrdersPage'));
const OrderDetailPage = lazy(() => import('./OrderDetailPage'));
const LiveMapPage = lazy(() => import('./LiveMapPage'));
const RefundsPage = lazy(() => import('./RefundsPage'));
const WithdrawalsPage = lazy(() => import('./WithdrawalsPage'));
const ReportsPage = lazy(() => import('./ReportsPage'));
const BroadcastsPage = lazy(() => import('./BroadcastsPage'));
const SettingsPage = lazy(() => import('./SettingsPage'));
const LoyaltySettingsPage = lazy(() => import('./LoyaltySettingsPage'));
const ChatPage = lazy(() => import('./ChatPage'));
// Catalog & people
const ModulesPage = lazy(() => import('./ModulesPage'));
const ZonesPage = lazy(() => import('./ZonesPage'));
const CategoriesPage = lazy(() => import('./CategoriesPage'));
const ItemsPage = lazy(() => import('./ItemsPage'));
const BannersPage = lazy(() => import('./BannersPage'));
const CouponsPage = lazy(() => import('./CouponsPage'));
const CampaignsPage = lazy(() => import('./CampaignsPage'));
const ParcelCategoriesPage = lazy(() => import('./ParcelCategoriesPage'));
const StoresPage = lazy(() => import('./StoresPage'));
const StoreDetailPage = lazy(() => import('./StoreDetailPage'));
const DriversPage = lazy(() => import('./DriversPage'));
const DriverDetailPage = lazy(() => import('./DriverDetailPage'));
const CustomersPage = lazy(() => import('./CustomersPage'));
const CustomerDetailPage = lazy(() => import('./CustomerDetailPage'));

export const adminRoutes: RouteObject = {
  path: '/admin',
  element: (
    <RequireAdmin>
      <AdminLayout />
    </RequireAdmin>
  ),
  children: [
    { index: true, element: <DashboardPage /> },
    { path: 'orders', element: <OrdersPage /> },
    { path: 'orders/:id', element: <OrderDetailPage /> },
    { path: 'drivers/live', element: <LiveMapPage /> },
    { path: 'refunds', element: <RefundsPage /> },
    { path: 'withdrawals', element: <WithdrawalsPage /> },
    { path: 'reports', element: <ReportsPage /> },
    { path: 'broadcasts', element: <BroadcastsPage /> },
    { path: 'settings', element: <SettingsPage /> },
    { path: 'loyalty', element: <LoyaltySettingsPage /> },
    { path: 'chat', element: <ChatPage /> },
    { path: 'modules', element: <ModulesPage /> },
    { path: 'zones', element: <ZonesPage /> },
    { path: 'categories', element: <CategoriesPage /> },
    { path: 'items', element: <ItemsPage /> },
    { path: 'banners', element: <BannersPage /> },
    { path: 'coupons', element: <CouponsPage /> },
    { path: 'campaigns', element: <CampaignsPage /> },
    { path: 'parcel-categories', element: <ParcelCategoriesPage /> },
    { path: 'stores', element: <StoresPage /> },
    { path: 'stores/:id', element: <StoreDetailPage /> },
    { path: 'drivers', element: <DriversPage /> },
    { path: 'drivers/:id', element: <DriverDetailPage /> },
    { path: 'customers', element: <CustomersPage /> },
    { path: 'customers/:id', element: <CustomerDetailPage /> },
  ],
};
