import { createBrowserRouter } from 'react-router-dom';
import { NotFound, RootLayout, RouteError } from '@/routes/RootLayout';
import { customerRoutes } from '@/pages/customer/routes';
import { vendorRoutes } from '@/pages/vendor/routes';
import { driverRoutes } from '@/pages/driver/routes';
import { adminRoutes } from '@/pages/admin/routes';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [...customerRoutes, vendorRoutes, driverRoutes, adminRoutes, { path: '*', element: <NotFound /> }],
  },
]);
