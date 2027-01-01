import { useQuery } from '@tanstack/react-query';
import {
  BadgePercent, Bike, Boxes, ChartColumn, ClipboardList, Flag, Gift, Image, LayoutDashboard, LayoutGrid, Map, MapPinned, Megaphone,
  MessageCircle, Package, RotateCcw, Settings, Store, Tags, Users, Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import { DashboardLayout, type NavSection } from '@/layouts/DashboardLayout';

interface PendingCounts {
  pending: { stores: number; drivers: number; withdrawals: number; refunds: number };
  statusCounts?: { pending?: number; unassigned?: number };
}

export default function AdminLayout() {
  const q = useQuery({
    queryKey: ['admin', 'dashboard', 'badges'],
    queryFn: () => api.get<PendingCounts>('/admin/dashboard', { days: 1 }),
    refetchInterval: 60_000,
  });
  const p = q.data?.pending;
  const nav: NavSection[] = [
    {
      items: [
        { to: '/admin', label: 'Dashboard', icon: <LayoutDashboard />, end: true },
        { to: '/admin/orders', label: 'Orders', icon: <ClipboardList />, badge: q.data?.statusCounts?.pending },
        { to: '/admin/drivers/live', label: 'Live map', icon: <MapPinned /> },
      ],
    },
    {
      title: 'Catalog',
      items: [
        { to: '/admin/modules', label: 'Business modules', icon: <LayoutGrid /> },
        { to: '/admin/categories', label: 'Categories', icon: <Tags /> },
        { to: '/admin/items', label: 'Items', icon: <Boxes /> },
        { to: '/admin/parcel-categories', label: 'Parcel types', icon: <Package /> },
      ],
    },
    {
      title: 'Promotions',
      items: [
        { to: '/admin/banners', label: 'Banners', icon: <Image /> },
        { to: '/admin/campaigns', label: 'Campaigns', icon: <Flag /> },
        { to: '/admin/coupons', label: 'Coupons', icon: <BadgePercent /> },
        { to: '/admin/broadcasts', label: 'Push notifications', icon: <Megaphone /> },
      ],
    },
    {
      title: 'People',
      items: [
        { to: '/admin/stores', label: 'Stores', icon: <Store />, badge: p?.stores },
        { to: '/admin/drivers', label: 'Riders', icon: <Bike />, badge: p?.drivers },
        { to: '/admin/customers', label: 'Customers', icon: <Users /> },
        { to: '/admin/chat', label: 'Support chat', icon: <MessageCircle /> },
      ],
    },
    {
      title: 'Finance',
      items: [
        { to: '/admin/refunds', label: 'Refunds', icon: <RotateCcw />, badge: p?.refunds },
        { to: '/admin/withdrawals', label: 'Withdrawals', icon: <Wallet />, badge: p?.withdrawals },
        { to: '/admin/reports', label: 'Reports', icon: <ChartColumn /> },
      ],
    },
    {
      title: 'System',
      items: [
        { to: '/admin/zones', label: 'Delivery zones', icon: <Map /> },
        { to: '/admin/settings', label: 'Business settings', icon: <Settings /> },
        { to: '/admin/loyalty', label: 'Loyalty & referral', icon: <Gift /> },
      ],
    },
  ];
  return (
    <DashboardLayout
      subtitle="Admin"
      homePath="/admin"
      nav={nav}
      accountSubtitle="Administrator"
      profilePath="/admin/settings"
      orderPath={(id) => `/admin/orders/${id}`}
    />
  );
}
