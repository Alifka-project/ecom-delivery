import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { CalendarClock, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Campaign } from '@/lib/types';
import { useModuleById } from '@/hooks/useConfig';
import { useGeoParams } from '@/store/geo';
import { Countdown, EmptyState, Img, LinkButton, ProgressBar, Skeleton } from '@/components/ui';
import { ItemCard, ItemCardSkeleton, ITEM_GRID } from '@/components/shop';
import { BackButton, Breadcrumbs, useBrowseModule } from '../shared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function CampaignPage() {
  const { id } = useParams();
  const geo = useGeoParams();
  const q = useQuery({ queryKey: ['campaign', id, geo], queryFn: () => api.get<Campaign>(`/campaigns/${id}`, geo) });
  const c = q.data;
  useBrowseModule(c?.moduleId);
  const module = useModuleById(c?.moduleId);
  useDocumentTitle(c?.title);

  if (q.isLoading) {
    return (
      <div className="page-container space-y-6 py-8">
        <Skeleton className="aspect-[5/2] rounded-3xl sm:aspect-[4/1]" />
        <div className={ITEM_GRID}>
          {Array.from({ length: 10 }, (_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }
  if (q.isError || !c) {
    return (
      <div className="page-container py-16">
        <EmptyState icon={<CalendarClock />} title="This sale has ended" description="Don't worry — new deals drop every week." action={<LinkButton to="/offers">See current offers</LinkButton>} />
      </div>
    );
  }

  return (
    <div className="page-container space-y-6 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton fallback={module ? `/m/${module.slug}` : '/'} className="lg:hidden" />
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, ...(module ? [{ label: module.name, to: `/m/${module.slug}` }] : []), { label: c.title }]} />
      </div>
      <section className="overflow-hidden rounded-3xl border border-orange-200 bg-white shadow-soft">
        {c.image && <Img src={c.image} alt={c.title} className="aspect-[5/2] w-full sm:aspect-[4/1]" />}
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-700">
              <Zap className="h-3.5 w-3.5 fill-orange-500 text-orange-500" /> Flash sale · {c.discount}% off
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{c.title}</h1>
            {c.description && <p className="mt-1 text-muted">{c.description}</p>}
            <p className="mt-1 text-xs text-muted">Ends {dateTime(c.endAt)}</p>
          </div>
          <div className="shrink-0 rounded-2xl bg-orange-50 px-4 py-3 text-center">
            <p className="text-xs font-semibold text-orange-800">Ends in</p>
            <Countdown to={c.endAt} className="mt-1 text-lg text-orange-800" onDone={() => q.refetch()} />
          </div>
        </div>
      </section>

      {!c.items.length ? (
        <EmptyState icon={<Zap />} title="No deals near you yet" description="Stores in your area haven't joined this sale. Try another location." />
      ) : (
        <div className={ITEM_GRID}>
          {c.items.map((i) => {
            const stock = i.campaignStock;
            const sold = i.campaignSold ?? 0;
            return (
              <div key={i.id} className="flex flex-col gap-2">
                <ItemCard item={i} className="flex-1" />
                {stock ? (
                  <div className="px-1">
                    <ProgressBar value={(sold / stock) * 100} tone={sold / stock > 0.7 ? 'rose' : 'amber'} className="h-1.5" />
                    <p className="mt-1 text-[11px] font-medium text-muted">
                      {sold} sold · {Math.max(0, stock - sold)} left
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
