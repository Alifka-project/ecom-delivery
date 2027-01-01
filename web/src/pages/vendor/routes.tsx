import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { RequireVendor } from '@/routes/guards';

const VendorLayout = lazy(() => import('./VendorLayout'));
const DashboardPage = lazy(() => import('./DashboardPage'));
const OrdersPage = lazy(() => import('./OrdersPage'));
const OrderDetailPage = lazy(() => import('./OrderDetailPage'));
const ItemsPage = lazy(() => import('./ItemsPage'));
const ItemFormPage = lazy(() => import('./ItemFormPage'));
const CouponsPage = lazy(() => import('./CouponsPage'));
const CampaignsPage = lazy(() => import('./CampaignsPage'));
const ReviewsPage = lazy(() => import('./ReviewsPage'));
const WalletPage = lazy(() => import('./WalletPage'));
const SettingsPage = lazy(() => import('./SettingsPage'));
const ChatPage = lazy(() => import('./ChatPage'));

export const vendorRoutes: RouteObject = {
  path: '/vendor',
  element: (
    <RequireVendor>
      <VendorLayout />
    </RequireVendor>
  ),
  children: [
    { index: true, element: <DashboardPage /> },
    { path: 'orders', element: <OrdersPage /> },
    { path: 'orders/:id', element: <OrderDetailPage /> },
    { path: 'items', element: <ItemsPage /> },
    { path: 'items/new', element: <ItemFormPage /> },
    { path: 'items/:id', element: <ItemFormPage /> },
    { path: 'coupons', element: <CouponsPage /> },
    { path: 'campaigns', element: <CampaignsPage /> },
    { path: 'reviews', element: <ReviewsPage /> },
    { path: 'wallet', element: <WalletPage /> },
    { path: 'settings', element: <SettingsPage /> },
    { path: 'chat', element: <ChatPage /> },
  ],
};
