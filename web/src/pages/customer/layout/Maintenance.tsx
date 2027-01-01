import { Link } from 'react-router-dom';
import { Bike, Construction, Mail, Phone, ReceiptText, Store } from 'lucide-react';
import { useSettings } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { LinkButton } from '@/components/ui';

/** Pages customers can still use while the storefront is paused: their orders, account, help and partner sign-up. */
const OPEN_DURING_MAINTENANCE = /^\/(orders|account|about|terms|privacy|refund-policy|faq|contact|join)(\/|$)/;

/** 'blocked' → show the maintenance screen, 'preview' → admin sees the store with a notice, null → normal. */
export function useMaintenance(pathname: string): 'blocked' | 'preview' | null {
  const settings = useSettings();
  const role = useAuth((s) => s.user?.role);
  if (!settings.maintenanceMode) return null;
  if (role === 'admin') return 'preview';
  return OPEN_DURING_MAINTENANCE.test(pathname) ? null : 'blocked';
}

export function MaintenanceAdminBar() {
  return (
    <div className="bg-amber-400 px-4 py-2 text-center text-xs font-semibold text-amber-950 sm:text-sm">
      Maintenance mode is on. Customers see a maintenance notice and cannot place orders.{' '}
      <Link to="/admin/settings?tab=maintenance" className="font-bold underline underline-offset-2">
        Turn it off
      </Link>
    </div>
  );
}

export function MaintenanceScreen() {
  const settings = useSettings();
  const signedIn = useAuth((s) => !!s.token);
  return (
    <div className="page-container flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-lg rounded-3xl border border-line bg-white p-8 text-center shadow-soft sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Construction className="h-8 w-8" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">We'll be right back</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {settings.businessName} is getting a quick upgrade, so ordering is paused for a moment. Orders you have already placed are still being prepared and delivered.
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {signedIn && (
            <LinkButton to="/orders" leftIcon={<ReceiptText className="h-4 w-4" />}>
              Track my orders
            </LinkButton>
          )}
          <LinkButton to="/contact" variant="secondary">
            Contact support
          </LinkButton>
        </div>
        {(settings.businessPhone || settings.businessEmail) && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-slate-600">
            {settings.businessPhone && (
              <a href={`tel:${settings.businessPhone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Phone className="h-4 w-4" /> {settings.businessPhone}
              </a>
            )}
            {settings.businessEmail && (
              <a href={`mailto:${settings.businessEmail}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Mail className="h-4 w-4" /> {settings.businessEmail}
              </a>
            )}
          </div>
        )}
        <div className="mt-8 flex justify-center gap-4 border-t border-line pt-5 text-xs font-semibold text-slate-500">
          <Link to="/login?as=vendor" className="inline-flex items-center gap-1.5 hover:text-brand-700">
            <Store className="h-3.5 w-3.5" /> Seller sign in
          </Link>
          <Link to="/login?as=driver" className="inline-flex items-center gap-1.5 hover:text-brand-700">
            <Bike className="h-3.5 w-3.5" /> Rider sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
