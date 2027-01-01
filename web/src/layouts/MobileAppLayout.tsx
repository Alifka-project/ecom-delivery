import { Suspense, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { PageLoader } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { activeNavItem } from './navMatch';

export interface MobileTab {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  badge?: number;
}

/**
 * App-style shell (used by the rider app): sticky header, scrollable content and a bottom tab bar.
 * On desktop it renders as a centered phone-width column so it still looks like an app.
 */
export function MobileAppLayout({ header, tabs, appName, children }: { header?: ReactNode; tabs: MobileTab[]; appName?: string; children?: ReactNode }) {
  const { pathname } = useLocation();
  const active = activeNavItem(tabs, pathname);
  useDocumentTitle([active?.label, appName].filter(Boolean).join(' · '));
  return (
    <div className="min-h-screen bg-slate-200/60">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col bg-canvas shadow-[0_0_60px_rgba(15,23,42,.08)]">
        {header && <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur pt-safe">{header}</header>}
        <main className="flex-1 px-4 pb-28 pt-4">{children ?? (
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          )}</main>
        <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-line bg-white/95 backdrop-blur pb-safe">
          <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cn('relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition [&_svg]:h-[22px] [&_svg]:w-[22px]', isActive ? 'text-brand-700' : 'text-slate-400')
                }
              >
                {t.icon}
                {t.label}
                {!!t.badge && (
                  <span className="absolute right-[calc(50%-20px)] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {t.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
