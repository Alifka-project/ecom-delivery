import { lazy, type ReactNode } from 'react';
import type { RouteObject } from 'react-router-dom';
import { RequireAuth } from '@/routes/guards';
import CustomerLayout from './CustomerLayout';

// Storefront
const LandingPage = lazy(() => import('./home/LandingPage'));
const ModuleHomePage = lazy(() => import('./home/ModuleHomePage'));
const StoreListPage = lazy(() => import('./browse/StoreListPage'));
const ItemListPage = lazy(() => import('./browse/ItemListPage'));
const StorePage = lazy(() => import('./browse/StorePage'));
const ItemPage = lazy(() => import('./browse/ItemPage'));
const SearchPage = lazy(() => import('./browse/SearchPage'));
const CategoryPage = lazy(() => import('./browse/CategoryPage'));
const CampaignPage = lazy(() => import('./browse/CampaignPage'));
const OffersPage = lazy(() => import('./browse/OffersPage'));
// Checkout, payment & orders
const CheckoutPage = lazy(() => import('./checkout/CheckoutPage'));
const PayPage = lazy(() => import('./checkout/PayPage'));
const PaymentResultPage = lazy(() => import('./checkout/PaymentResultPage'));
const OrdersPage = lazy(() => import('./orders/OrdersPage'));
const OrderDetailPage = lazy(() => import('./orders/OrderDetailPage'));
// Auth
const LoginPage = lazy(() => import('./auth/LoginPage'));
const SignupPage = lazy(() => import('./auth/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./auth/ForgotPasswordPage'));
// Account area
const AccountLayout = lazy(() => import('./account/AccountLayout'));
const AccountHomePage = lazy(() => import('./account/AccountHomePage'));
const ProfilePage = lazy(() => import('./account/ProfilePage'));
const AddressesPage = lazy(() => import('./account/AddressesPage'));
const WalletPage = lazy(() => import('./account/WalletPage'));
const LoyaltyPage = lazy(() => import('./account/LoyaltyPage'));
const ReferralPage = lazy(() => import('./account/ReferralPage'));
const WishlistPage = lazy(() => import('./account/WishlistPage'));
const NotificationsPage = lazy(() => import('./account/NotificationsPage'));
const ChatPage = lazy(() => import('./account/ChatPage'));
// Parcel, partner sign-up, info
const ParcelPage = lazy(() => import('./parcel/ParcelPage'));
const JoinSellerPage = lazy(() => import('./join/JoinSellerPage'));
const JoinDriverPage = lazy(() => import('./join/JoinDriverPage'));
const InfoPage = lazy(() => import('./info/InfoPage'));
const FaqPage = lazy(() => import('./info/FaqPage'));
const ContactPage = lazy(() => import('./info/ContactPage'));

const auth = (el: ReactNode) => <RequireAuth>{el}</RequireAuth>;

export const customerRoutes: RouteObject[] = [
  {
    element: <CustomerLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/m/:module', element: <ModuleHomePage /> },
      { path: '/m/:module/stores', element: <StoreListPage /> },
      { path: '/m/:module/items', element: <ItemListPage /> },
      { path: '/store/:slug', element: <StorePage /> },
      { path: '/item/:id', element: <ItemPage /> },
      { path: '/search', element: <SearchPage /> },
      { path: '/category/:id', element: <CategoryPage /> },
      { path: '/campaign/:id', element: <CampaignPage /> },
      { path: '/offers', element: <OffersPage /> },
      { path: '/checkout/:moduleId', element: auth(<CheckoutPage />) },
      { path: '/orders', element: auth(<OrdersPage />) },
      { path: '/orders/:id', element: auth(<OrderDetailPage />) },
      { path: '/parcel', element: <ParcelPage /> },
      { path: '/join/seller', element: <JoinSellerPage /> },
      { path: '/join/driver', element: <JoinDriverPage /> },
      { path: '/about', element: <InfoPage slug="about" /> },
      { path: '/terms', element: <InfoPage slug="terms" /> },
      { path: '/privacy', element: <InfoPage slug="privacy" /> },
      { path: '/refund-policy', element: <InfoPage slug="refund" /> },
      { path: '/faq', element: <FaqPage /> },
      { path: '/contact', element: <ContactPage /> },
      {
        path: '/account',
        element: auth(<AccountLayout />),
        children: [
          { index: true, element: <AccountHomePage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'addresses', element: <AddressesPage /> },
          { path: 'wallet', element: <WalletPage /> },
          { path: 'loyalty', element: <LoyaltyPage /> },
          { path: 'referral', element: <ReferralPage /> },
          { path: 'wishlist', element: <WishlistPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'chat', element: <ChatPage /> },
        ],
      },
    ],
  },
  // Full-screen pages without the storefront header/footer
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/pay/:ref', element: auth(<PayPage />) },
  { path: '/payment/result', element: auth(<PaymentResultPage />) },
];
