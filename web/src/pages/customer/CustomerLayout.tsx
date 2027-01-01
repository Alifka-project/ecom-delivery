import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { PageLoader } from '@/components/ui';
import { CartDrawer, ItemOptionsHost, LocationModalHost, useDefaultAddressLocation } from '@/components/shop';
import { Footer } from './layout/Footer';
import { Header } from './layout/Header';
import { MaintenanceAdminBar, MaintenanceScreen, useMaintenance } from './layout/Maintenance';
import { BottomNav, FloatingCartBar } from './layout/MobileNav';

/** Storefront shell: header, footer, mobile tab bar and the shared cart / location / item-option overlays. */
export default function CustomerLayout() {
  const { pathname } = useLocation();
  const checkout = pathname.startsWith('/checkout');
  // On phones the footer only shows on the home page and info pages (the app uses the bottom tab bar instead).
  const footerOnMobile = pathname === '/' || /^\/(about|terms|privacy|refund-policy|faq|contact|join)\b/.test(pathname);
  const maintenance = useMaintenance(pathname);
  useDefaultAddressLocation();
  return (
    <div className={cn('flex min-h-screen flex-col bg-canvas', !checkout && 'pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:pb-0')}>
      {maintenance === 'preview' && <MaintenanceAdminBar />}
      <Header />
      <main className="flex-1">
        {maintenance === 'blocked' ? (
          <MaintenanceScreen />
        ) : (
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        )}
        {!checkout && maintenance !== 'blocked' && <FloatingCartBar />}
      </main>
      <Footer className={footerOnMobile ? '' : 'hidden lg:block'} />
      {!checkout && <BottomNav />}
      <CartDrawer />
      <ItemOptionsHost />
      <LocationModalHost />
    </div>
  );
}
