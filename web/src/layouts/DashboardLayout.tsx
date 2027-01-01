import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, Menu, UserRound, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/store/auth';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Avatar, Dropdown, MenuItem, PageLoader } from '@/components/ui';
import { Logo } from '@/components/common/Logo';
import { NotificationBell } from '@/components/common/NotificationBell';
import { activeNavItem } from './navMatch';

export interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Small count bubble (e.g. pending orders). */
  badge?: number;
  /** Match the path exactly (for index routes). */
  end?: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export interface DashboardLayoutProps {
  /** Shown under the logo, e.g. "Seller center" or "Admin". */
  subtitle: string;
  homePath: string;
  nav: NavSection[];
  /** Extra block at the top of the sidebar (e.g. store switcher / open toggle). */
  sidebarTop?: ReactNode;
  /** Extra controls in the top bar (left of the bell). */
  topbar?: ReactNode;
  /** Name/avatar shown in the account menu (defaults to the signed-in user). */
  accountName?: string;
  accountAvatar?: string | null;
  accountSubtitle?: string;
  profilePath?: string;
  orderPath?: (orderId: number) => string;
  notificationsPath?: string;
  children?: ReactNode;
}

/** Sidebar dashboard used by the seller center and the admin panel. Renders <Outlet/> unless children are given. */
export function DashboardLayout({
  subtitle,
  homePath,
  nav,
  sidebarTop,
  topbar,
  accountName,
  accountAvatar,
  accountSubtitle,
  profilePath,
  orderPath,
  notificationsPath,
  children,
}: DashboardLayoutProps) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  useEffect(() => setOpen(false), [location.pathname]);
  // One highlighted entry and the tab title, both from the best match (portal pages don't set titles themselves).
  const active = activeNavItem(nav.flatMap((s) => s.items), location.pathname);
  useDocumentTitle(active ? `${active.label} · ${subtitle}` : subtitle);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Logo to={homePath} subtitle={subtitle} />
        <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      {sidebarTop && <div className="px-4 pb-2">{sidebarTop}</div>}
      <nav className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
        {nav.map((section, i) => (
          <div key={i}>
            {section.title && <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{section.title}</p>}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = item.to === active?.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition [&_svg]:h-[18px] [&_svg]:w-[18px]',
                      isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
                    )}
                  >
                    <span className={cn(isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600')}>{item.icon}</span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {!!item.badge && <span className="rounded-full bg-rose-500 px-1.5 py-px text-[10px] font-bold text-white">{item.badge > 99 ? '99+' : item.badge}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{sidebar}</aside>
      {/* mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-[1900] lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-lift pt-safe">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-line bg-white/85 backdrop-blur pt-safe">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="-ml-1 rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">{topbar}</div>
            <NotificationBell orderPath={orderPath} allPath={notificationsPath} />
            <Dropdown
              trigger={
                <button className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition hover:bg-slate-100">
                  <Avatar src={accountAvatar ?? user?.avatar} name={accountName || user?.name} size={34} rounded="xl" />
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block max-w-[160px] truncate text-sm font-semibold">{accountName || user?.name}</span>
                    {accountSubtitle && <span className="block max-w-[160px] truncate text-xs text-muted">{accountSubtitle}</span>}
                  </span>
                </button>
              }
            >
              {(close) => (
                <>
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold">{user?.name}</p>
                    <p className="truncate text-xs text-muted">{user?.email || user?.phone}</p>
                  </div>
                  <div className="my-1 border-t border-line" />
                  {profilePath && (
                    <MenuItem
                      icon={<UserRound />}
                      onClick={() => {
                        close();
                        navigate(profilePath);
                      }}
                    >
                      Profile & settings
                    </MenuItem>
                  )}
                  <Link to="/" onClick={close} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                    <ExternalLink className="h-4 w-4" /> Open storefront
                  </Link>
                  <MenuItem
                    danger
                    icon={<LogOut />}
                    onClick={() => {
                      close();
                      logout();
                      navigate('/');
                    }}
                  >
                    Sign out
                  </MenuItem>
                </>
              )}
            </Dropdown>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children ?? (
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          )}</main>
      </div>
    </div>
  );
}
