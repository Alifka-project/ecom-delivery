import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bike, ExternalLink, LifeBuoy, Mail, MapPin, MessageCircle, Phone, ReceiptText, Store } from 'lucide-react';
import { useSettings } from '@/hooks/useConfig';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Card, LinkButton } from '@/components/ui';
import { InfoShell } from './shared';
import { SupportActions } from './support';

function ContactCard({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <h2 className="mt-4 text-base font-bold text-ink">{title}</h2>
      <p className="mt-1 flex-1 text-sm text-muted">{text}</p>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

const usable = (url: string) => !!url && url !== '#';

export default function ContactPage() {
  const s = useSettings();
  useDocumentTitle('Contact us');
  const socials = [
    { label: 'Facebook', url: s.socialFacebook },
    { label: 'Instagram', url: s.socialInstagram },
    { label: 'X', url: s.socialX },
  ].filter((x) => usable(x.url));

  return (
    <InfoShell eyebrow="Contact" title="We're here to help" subtitle={`Questions about an order, your account or partnering with ${s.businessName}? Pick whatever is easiest for you.`}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <ContactCard icon={<MessageCircle />} title="Chat with us" text="The fastest way to reach our support team. We usually reply within a few minutes.">
          <SupportActions next="/contact" full />
        </ContactCard>
        <ContactCard icon={<Phone />} title="Call us" text="Talk to a person about urgent order issues.">
          {s.businessPhone ? (
            <a href={`tel:${s.businessPhone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 text-[15px] font-bold text-brand-700 hover:underline">
              {s.businessPhone}
            </a>
          ) : (
            <p className="text-sm text-muted">Phone support isn't available yet.</p>
          )}
        </ContactCard>
        <ContactCard icon={<Mail />} title="E-mail us" text="For anything that isn't urgent. We answer within one business day.">
          {s.businessEmail ? (
            <a href={`mailto:${s.businessEmail}`} className="break-all text-[15px] font-bold text-brand-700 hover:underline">
              {s.businessEmail}
            </a>
          ) : (
            <p className="text-sm text-muted">E-mail support isn't available yet.</p>
          )}
        </ContactCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink">A problem with an order?</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                Open the order to chat with the store or your rider, follow the delivery live, or request a refund if something was missing or damaged.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <LinkButton to="/orders" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  My orders
                </LinkButton>
                <LinkButton to="/refund-policy" size="sm" variant="ghost">
                  Refund policy
                </LinkButton>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <MapPin className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink">Head office</h2>
              {s.businessAddress ? (
                <>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{s.businessAddress}</p>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.businessAddress)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
                  >
                    Open in maps <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted">We work online — reach us by chat, phone or e-mail.</p>
              )}
              {socials.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {socials.map((x) => (
                    <a key={x.label} href={x.url} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700">
                      {x.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="text-base font-bold text-ink">Sellers and delivery partners</h2>
        <p className="mt-1 text-sm text-muted">Grow your business or earn on your own schedule with {s.businessName}.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link to="/join/seller" className="group flex items-center gap-3 rounded-2xl border border-line p-3.5 transition hover:border-brand-200 hover:bg-brand-50/40">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Store className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">Become a seller</span>
              <span className="block text-xs text-muted">Open your store online</span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
          </Link>
          <Link to="/join/driver" className="group flex items-center gap-3 rounded-2xl border border-line p-3.5 transition hover:border-brand-200 hover:bg-brand-50/40">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Bike className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">Become a delivery partner</span>
              <span className="block text-xs text-muted">Deliver in your neighbourhood</span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
          </Link>
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
          <LifeBuoy className="h-3.5 w-3.5" /> Looking for quick answers? Visit our{' '}
          <Link to="/faq" className="font-semibold text-brand-700 hover:underline">
            Help & FAQ
          </Link>
          .
        </p>
      </Card>
    </InfoShell>
  );
}
