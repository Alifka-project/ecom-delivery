import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Headset, LifeBuoy } from 'lucide-react';
import { api } from '@/lib/api';
import { useSettings } from '@/hooks/useConfig';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Card, ErrorState, LinkButton, Skeleton } from '@/components/ui';
import { InfoShell, RichText, parseBlocks, slugId } from './shared';

interface PageContent {
  slug: string;
  title: string;
  content: string;
}

const META: Record<string, { title: string; eyebrow: string; subtitle: (business: string) => string }> = {
  about: { title: 'About us', eyebrow: 'Our story', subtitle: (b) => `What ${b} is and how we bring your neighbourhood to your door.` },
  terms: { title: 'Terms & conditions', eyebrow: 'Policies', subtitle: (b) => `The rules for using ${b} as a customer, seller or delivery partner.` },
  privacy: { title: 'Privacy policy', eyebrow: 'Policies', subtitle: () => 'What we collect, why we collect it and the choices you have.' },
  refund: { title: 'Refund policy', eyebrow: 'Policies', subtitle: () => 'What to do when something is wrong with an order, and how refunds are paid.' },
};

export default function InfoPage({ slug }: { slug: string }) {
  const settings = useSettings();
  const meta = META[slug] ?? { title: 'Information', eyebrow: 'Help center', subtitle: () => '' };
  const q = useQuery({ queryKey: ['page', slug], queryFn: () => api.get<PageContent>(`/pages/${slug}`), staleTime: 5 * 60_000 });
  useDocumentTitle(q.data?.title ?? meta.title);

  const headings = q.data ? parseBlocks(q.data.content).flatMap((b) => (b.kind === 'h' ? [b.text] : [])) : [];

  return (
    <InfoShell eyebrow={meta.eyebrow} title={q.data?.title ?? meta.title} subtitle={meta.subtitle(settings.businessName)}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_220px] xl:items-start">
        <Card padded={false} className="p-5 sm:p-8">
          {q.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="mt-6 h-5 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : q.error ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.data?.content.trim() ? (
            <RichText text={q.data.content} className="max-w-[68ch]" />
          ) : (
            <p className="text-sm text-muted">This page hasn't been written yet. Please check back soon.</p>
          )}
        </Card>

        {headings.length >= 3 && (
          <nav aria-label="On this page" className="hidden xl:sticky xl:top-24 xl:block">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">On this page</p>
            <ul className="mt-3 space-y-2 border-l border-line">
              {headings.map((h) => (
                <li key={h}>
                  <a href={`#${slugId(h)}`} className="-ml-px block border-l border-transparent pl-3 text-sm text-slate-600 hover:border-brand-500 hover:text-brand-700">
                    {h}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <Card className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Headset className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-ink">Still have questions?</p>
            <p className="mt-0.5 text-sm text-muted">Our support team is here to help, every day.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton to="/faq" variant="secondary" leftIcon={<LifeBuoy className="h-4 w-4" />}>
            Help & FAQ
          </LinkButton>
          <LinkButton to="/contact" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Contact us
          </LinkButton>
        </div>
      </Card>
    </InfoShell>
  );
}
