import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BadgePercent, Ticket, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import type { Campaign, Coupon } from '@/lib/types';
import { useModules } from '@/hooks/useConfig';
import { useGeoParams } from '@/store/geo';
import { Countdown, EmptyState, ErrorState, Img, Skeleton } from '@/components/ui';
import { CouponCard, SectionHeader } from '@/components/shop';
import { BackButton } from '../shared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function OffersPage() {
  const modules = useModules();
  useDocumentTitle('Offers & coupons');
  const geo = useGeoParams();
  const coupons = useQuery({ queryKey: ['coupons', 'public'], queryFn: () => api.get<Coupon[]>('/coupons') });
  const campaigns = useQuery({ queryKey: ['campaigns', geo.zoneId ?? null], queryFn: () => api.get<Campaign[]>('/campaigns', { zoneId: geo.zoneId }) });

  const groups = new Map<string, Coupon[]>();
  for (const c of coupons.data ?? []) {
    const key = c.module?.name ?? 'Every service';
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  return (
    <div className="page-container space-y-10 py-5 sm:py-8">
      <div className="flex items-center gap-3">
        <BackButton className="lg:hidden" />
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink">
            <BadgePercent className="h-6 w-6 text-rose-500" /> Offers & coupons
          </h1>
          <p className="text-sm text-muted">Copy a code and apply it at checkout. Store-specific offers appear on each store page.</p>
        </div>
      </div>

      <section>
        <SectionHeader title="Live flash sales" icon={<Zap className="h-5 w-5 fill-orange-500 text-orange-500" />} />
        {campaigns.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-56" />
            <Skeleton className="h-56" />
            <Skeleton className="h-56" />
          </div>
        ) : campaigns.isError ? (
          <ErrorState error={campaigns.error} onRetry={() => campaigns.refetch()} />
        ) : !campaigns.data?.length ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No flash sales right now — check back soon.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {campaigns.data.map((c) => {
              const m = modules.find((x) => x.id === c.moduleId);
              return (
                <Link key={c.id} to={`/campaign/${c.id}`} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
                  <Img src={c.image} alt={c.title} className="aspect-[5/2] w-full" />
                  <div className="space-y-2 p-4">
                    <p className="text-xs font-semibold text-muted">
                      {m?.icon} {m?.name} · {c.discount}% off · {c.items.length} deals
                    </p>
                    <h3 className="font-bold text-ink group-hover:text-brand-700">{c.title}</h3>
                    <p className="flex items-center gap-2 text-xs text-slate-600">
                      Ends in <Countdown to={c.endAt} className="text-orange-700" />
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <SectionHeader title="Coupon codes" icon={<Ticket className="h-5 w-5 text-brand-600" />} />
        {coupons.isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : coupons.isError ? (
          <ErrorState error={coupons.error} onRetry={() => coupons.refetch()} />
        ) : !coupons.data?.length ? (
          <EmptyState icon={<Ticket />} title="No coupons available" description="New offers are added regularly." />
        ) : (
          <div className="space-y-6">
            {[...groups.entries()].map(([name, list]) => (
              <div key={name}>
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">{name}</h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {list.map((c) => (
                    <CouponCard key={c.id} coupon={c} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
