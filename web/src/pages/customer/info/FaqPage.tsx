import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Mail, MessageCircle, Phone, ReceiptText, Search, Store, Truck, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSettings } from '@/hooks/useConfig';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Card, EmptyState, Input } from '@/components/ui';
import { InfoShell, Linkify } from './shared';
import { SupportActions } from './support';

const TOPICS = [
  { to: '/orders', icon: Truck, title: 'Track an order', text: 'Live status and rider location' },
  { to: '/account/wallet', icon: Wallet, title: 'Wallet & payments', text: 'Balance, top-ups and history' },
  { to: '/refund-policy', icon: ReceiptText, title: 'Refunds', text: 'When and how money comes back' },
  { to: '/join/seller', icon: Store, title: 'Partner with us', text: 'Sell or deliver with us' },
];

export default function FaqPage() {
  const settings = useSettings();
  useDocumentTitle('Help & FAQ');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<number>>(() => new Set());

  const faqs = useMemo(() => settings.faqs.map((f, i) => ({ ...f, i })), [settings.faqs]);
  const term = query.trim().toLowerCase();
  const shown = term ? faqs.filter((f) => f.q.toLowerCase().includes(term) || f.a.toLowerCase().includes(term)) : faqs;

  const toggle = (i: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <InfoShell eyebrow="Help center" title="How can we help?" subtitle="Answers to the questions we hear most. Can't find yours? Our support team is one message away.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TOPICS.map((t) => (
          <Link key={t.to} to={t.to} className="group rounded-2xl border border-line bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white">
              <t.icon className="h-[18px] w-[18px]" />
            </span>
            <p className="mt-3 text-sm font-bold text-ink">{t.title}</p>
            <p className="mt-0.5 text-xs text-muted">{t.text}</p>
          </Link>
        ))}
      </div>

      <Card padded={false} className="mt-6 overflow-hidden">
        <div className="border-b border-line p-4 sm:p-5">
          <h2 className="text-base font-bold text-ink">Frequently asked questions</h2>
          <Input
            className="mt-3"
            icon={<Search />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions, e.g. refund, payment, rider"
            aria-label="Search questions"
            type="search"
          />
        </div>
        {faqs.length === 0 ? (
          <EmptyState icon={<MessageCircle />} title="No questions yet" description="Reach out to our support team and we'll be glad to help." />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Search />}
            title={`Nothing matches “${query.trim()}”`}
            description="Try another word, or ask our support team directly."
            action={
              <button type="button" onClick={() => setQuery('')} className="text-sm font-semibold text-brand-700 hover:underline">
                Clear search
              </button>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((f) => {
              const isOpen = open.has(f.i);
              return (
                <li key={f.i}>
                  <button
                    type="button"
                    onClick={() => toggle(f.i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-${f.i}`}
                    className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left transition hover:bg-slate-50/70 sm:px-5"
                  >
                    <span className="text-[15px] font-semibold text-ink">{f.q}</span>
                    <ChevronDown className={cn('mt-0.5 h-5 w-5 shrink-0 text-slate-400 transition-transform', isOpen && 'rotate-180 text-brand-600')} />
                  </button>
                  {isOpen && (
                    <div id={`faq-${f.i}`} className="animate-fade-in px-4 pb-5 text-sm leading-relaxed text-slate-600 sm:px-5">
                      <p className="whitespace-pre-line">
                        <Linkify text={f.a} />
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-ink">Still need help?</p>
            <p className="mt-0.5 text-sm text-muted">Chat with our team, or reach us by phone or e-mail.</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {settings.businessPhone && (
                <a href={`tel:${settings.businessPhone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-brand-700">
                  <Phone className="h-4 w-4 text-slate-400" /> {settings.businessPhone}
                </a>
              )}
              {settings.businessEmail && (
                <a href={`mailto:${settings.businessEmail}`} className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-brand-700">
                  <Mail className="h-4 w-4 text-slate-400" /> {settings.businessEmail}
                </a>
              )}
            </div>
          </div>
          <SupportActions next="/faq" />
        </div>
      </Card>
    </InfoShell>
  );
}
