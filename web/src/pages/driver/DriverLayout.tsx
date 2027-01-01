import { ClipboardList, House, MessageCircle, UserRound, Wallet } from 'lucide-react';
import { MobileAppLayout, type MobileTab } from '@/layouts/MobileAppLayout';
import { Logo } from '@/components/common/Logo';
import { NotificationBell } from '@/components/common/NotificationBell';
import { VEHICLE_LABEL } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { useChatUnread, useIsOnline, useLocationStreaming } from './hooks';
import { OnlinePill } from './components';

function RiderHeader() {
  const name = useAuth((s) => s.user?.name);
  const dm = useAuth((s) => s.deliveryMan);
  const first = (name || 'Rider').split(/\s+/)[0];
  return (
    <div className="flex h-16 items-center gap-2 px-4">
      <Logo compact to="/driver" />
      <div className="ml-0.5 min-w-0 flex-1 leading-tight">
        <p className="truncate text-[15px] font-bold text-ink">Hi, {first}</p>
        <p className="truncate text-xs text-muted">
          {[dm?.zone?.name, dm?.vehicleType ? VEHICLE_LABEL[dm.vehicleType] || dm.vehicleType : null].filter(Boolean).join(' · ') || 'Delivery partner'}
        </p>
      </div>
      <OnlinePill />
      <NotificationBell orderPath={(id) => `/driver/orders/${id}`} className="h-11! w-11!" />
    </div>
  );
}

/** Rider app shell. Also keeps GPS streaming alive on every tab while the rider is online. */
export default function DriverLayout() {
  const isOnline = useIsOnline();
  useLocationStreaming(isOnline);
  const unread = useChatUnread();
  const tabs: MobileTab[] = [
    { to: '/driver', label: 'Home', icon: <House />, end: true },
    { to: '/driver/orders', label: 'Orders', icon: <ClipboardList /> },
    { to: '/driver/earnings', label: 'Earnings', icon: <Wallet /> },
    { to: '/driver/chat', label: 'Chat', icon: <MessageCircle />, badge: Math.min(unread, 99) },
    { to: '/driver/profile', label: 'Profile', icon: <UserRound /> },
  ];
  return <MobileAppLayout header={<RiderHeader />} tabs={tabs} appName="Rider app" />;
}
