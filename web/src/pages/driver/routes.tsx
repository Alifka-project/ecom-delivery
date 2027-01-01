import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { RequireDriver } from '@/routes/guards';

const DriverLayout = lazy(() => import('./DriverLayout'));
const HomePage = lazy(() => import('./HomePage'));
const OrdersPage = lazy(() => import('./OrdersPage'));
const OrderDetailPage = lazy(() => import('./OrderDetailPage'));
const EarningsPage = lazy(() => import('./EarningsPage'));
const ChatPage = lazy(() => import('./ChatPage'));
const ProfilePage = lazy(() => import('./ProfilePage'));

/** Rider app (delivery-partner portal): MobileAppLayout shell with bottom tabs. */
export const driverRoutes: RouteObject = {
  path: '/driver',
  element: (
    <RequireDriver>
      <DriverLayout />
    </RequireDriver>
  ),
  children: [
    { index: true, element: <HomePage /> },
    { path: 'orders', element: <OrdersPage /> },
    { path: 'orders/:id', element: <OrderDetailPage /> },
    { path: 'earnings', element: <EarningsPage /> },
    { path: 'chat', element: <ChatPage /> },
    { path: 'profile', element: <ProfilePage /> },
    { path: '*', element: <Navigate to="/driver" replace /> },
  ],
};
