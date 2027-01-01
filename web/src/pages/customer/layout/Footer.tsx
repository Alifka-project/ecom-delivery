import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Apple, Facebook, Instagram, Mail, MapPin, Phone, Play, Twitter } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useModules, useSettings } from '@/hooks/useConfig';
import { Logo } from '@/components/common/Logo';

function FooterLinks({ title, links }: { title: string; links: Array<{ to: string; label: string }> }) {
  return (
    <div>
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      <ul className="mt-3 space-y-2.5 text-sm">
        {links.map((l) => (
          <li key={l.to + l.label}>
            <Link to={l.to} className="text-muted transition hover:text-brand-700">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StoreBadge({ href, icon, top, bottom }: { href: string; icon: ReactNode; top: string; bottom: string }) {
  return (
    <a href={href || '#'} target={href ? '_blank' : undefined} rel="noreferrer" className="flex items-center gap-2.5 rounded-xl bg-ink px-3.5 py-2 text-white transition hover:bg-slate-800">
      {icon}
      <span className="leading-tight">
        <span className="block text-[10px] text-white/70">{top}</span>
        <span className="block text-sm font-bold">{bottom}</span>
      </span>
    </a>
  );
}

export function Footer({ className }: { className?: string }) {
  const s = useSettings();
  const modules = useModules();
  const socials = [
    { href: s.socialFacebook, icon: <Facebook className="h-4 w-4" />, label: 'Facebook' },
    { href: s.socialInstagram, icon: <Instagram className="h-4 w-4" />, label: 'Instagram' },
    { href: s.socialX, icon: <Twitter className="h-4 w-4" />, label: 'X' },
  ].filter((x) => x.href);
  return (
    <footer className={cn('mt-16 border-t border-line bg-white', className)}>
      <div className="page-container grid grid-cols-1 gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-muted">{s.businessTagline}</p>
          <ul className="space-y-2 text-sm text-slate-600">
            {s.businessAddress && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                {s.businessAddress}
              </li>
            )}
            {s.businessEmail && (
              <li>
                <a href={`mailto:${s.businessEmail}`} className="flex items-center gap-2 hover:text-brand-700">
                  <Mail className="h-4 w-4 text-slate-400" />
                  {s.businessEmail}
                </a>
              </li>
            )}
            {s.businessPhone && (
              <li>
                <a href={`tel:${s.businessPhone}`} className="flex items-center gap-2 hover:text-brand-700">
                  <Phone className="h-4 w-4 text-slate-400" />
                  {s.businessPhone}
                </a>
              </li>
            )}
          </ul>
          {socials.length > 0 && (
            <div className="flex gap-2">
              {socials.map((x) => (
                <a key={x.label} href={x.href} target="_blank" rel="noreferrer" aria-label={x.label} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-slate-500 transition hover:border-brand-300 hover:text-brand-700">
                  {x.icon}
                </a>
              ))}
            </div>
          )}
        </div>
        <FooterLinks title="Shop" links={modules.map((m) => ({ to: m.type === 'parcel' ? '/parcel' : `/m/${m.slug}`, label: m.name }))} />
        <FooterLinks
          title="Company"
          links={[
            { to: '/about', label: 'About us' },
            { to: '/offers', label: 'Offers & coupons' },
            { to: '/faq', label: 'Help & FAQ' },
            { to: '/contact', label: 'Contact us' },
          ]}
        />
        <FooterLinks
          title="Partner with us"
          links={[
            { to: '/join/seller', label: 'Become a seller' },
            { to: '/join/driver', label: 'Become a delivery partner' },
            { to: '/vendor', label: 'Seller center' },
            { to: '/driver', label: 'Rider app' },
          ]}
        />
        <div>
          <h3 className="text-sm font-bold text-ink">Get the app</h3>
          <p className="mt-3 text-sm text-muted">Order faster and track deliveries live from your phone.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <StoreBadge href={s.playStoreUrl} icon={<Play className="h-5 w-5 fill-white" />} top="Get it on" bottom="Google Play" />
            <StoreBadge href={s.appStoreUrl} icon={<Apple className="h-5 w-5" />} top="Download on the" bottom="App Store" />
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="page-container flex flex-col items-center justify-between gap-3 py-5 text-xs text-muted sm:flex-row">
          <p>
            © {new Date().getFullYear()} {s.businessName}. All rights reserved.
          </p>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/refund-policy" className="hover:text-ink">
              Refund policy
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
