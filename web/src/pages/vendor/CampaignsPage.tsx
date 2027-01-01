import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Check, Flag, PackageSearch, Sparkles, Timer } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge, Button, Card, confirm, Countdown, EmptyState, ErrorState, Img, LinkButton, Modal, PageHeader, SearchInput, Skeleton,
} from '@/components/ui';
import { useDebounce } from '@/hooks/useUtils';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateTime, money, plural } from '@/lib/format';
import type { Item, Paged } from '@/lib/types';
import { useStoreModule } from './helpers';
import type { VendorCampaign } from './types';

/** Price after the campaign: the bigger of the item's own discount and the campaign percentage (see unitDiscount on the server). */
function campaignPrice(i: Pick<Item, 'price' | 'discount' | 'discountType'>, pct: number) {
  const own = i.discountType === 'percent' ? (i.price * i.discount) / 100 : Math.min(i.discount, i.price);
  return Math.max(0, i.price - Math.max(own, (i.price * pct) / 100));
}

export default function CampaignsPage() {
  const mod = useStoreModule();
  const [managing, setManaging] = useState<VendorCampaign | null>(null);
  const q = useQuery({ queryKey: ['vendor', 'campaigns'], queryFn: () => api.get<VendorCampaign[]>('/vendor/campaigns') });
  const list = q.data || [];
  const running = list.filter((c) => c.running);
  const upcoming = list.filter((c) => !c.running);

  return (
    <div>
      <PageHeader
        title="Campaigns"
        subtitle={`Join platform-wide sales for ${mod.name ? `${mod.name.toLowerCase()} ` : ''}stores to reach more customers.`}
      />
      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : q.isError && !q.data ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Flag />}
            title="No campaigns right now"
            description="When the platform launches a sale for your business type, it will appear here and you can add your items in a tap."
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {running.length > 0 && <Section title="Live now" campaigns={running} onManage={setManaging} />}
          {upcoming.length > 0 && <Section title="Coming up" campaigns={upcoming} onManage={setManaging} />}
        </div>
      )}
      <ManageItemsModal campaign={managing} onClose={() => setManaging(null)} />
    </div>
  );
}

function Section({ title, campaigns, onManage }: { title: string; campaigns: VendorCampaign[]; onManage: (c: VendorCampaign) => void }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">{title}</h2>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {campaigns.map((c) => (
          <CampaignCard key={c.id} campaign={c} onManage={() => onManage(c)} />
        ))}
      </div>
    </section>
  );
}

function CampaignCard({ campaign: c, onManage }: { campaign: VendorCampaign; onManage: () => void }) {
  const qc = useQueryClient();
  const joined = c.joinedItemIds.length;
  return (
    <Card padded={false} className="flex flex-col overflow-hidden">
      <div className="relative">
        <Img src={c.image} alt={c.title} className="aspect-[16/7] w-full bg-gradient-to-br from-brand-500 to-brand-700" />
        <span className="absolute left-3 top-3 rounded-xl bg-white/95 px-2.5 py-1 text-sm font-extrabold text-rose-600 shadow">{c.discount}% OFF</span>
        {joined > 0 && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-xl bg-brand-600 px-2.5 py-1 text-xs font-bold text-white shadow">
            <Check className="h-3.5 w-3.5" /> Joined
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold text-ink">{c.title}</h3>
        {c.description && <p className="mt-1 text-sm text-muted">{c.description}</p>}
        <div className="mt-4 rounded-2xl bg-slate-50 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
            <Timer className="h-3.5 w-3.5" /> {c.running ? 'Ends in' : 'Starts in'}
          </p>
          <Countdown
            to={c.running ? c.endAt : c.startAt}
            className={cn('mt-1.5 text-lg', c.running ? 'text-rose-700' : 'text-blue-700')}
            onDone={() => qc.invalidateQueries({ queryKey: ['vendor', 'campaigns'] })}
          />
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
            <CalendarRange className="h-3.5 w-3.5" />
            {dateTime(c.startAt)} – {dateTime(c.endAt)}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
          <p className="text-sm text-muted">
            {joined ? (
              <>
                <span className="font-bold text-ink">{plural(joined, 'item')}</span> of yours joined
              </>
            ) : (
              <>
                {plural(c.totalItems, 'item')} from all stores
              </>
            )}
          </p>
          <Button onClick={onManage} variant={joined ? 'outline' : 'primary'} size="sm" leftIcon={joined ? undefined : <Sparkles className="h-4 w-4" />}>
            {joined ? 'Manage items' : 'Join campaign'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ManageItemsModal({ campaign, onClose }: { campaign: VendorCampaign | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search.trim(), 300);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!campaign) return;
    setSelected(new Set(campaign.joinedItemIds));
    setSearch('');
  }, [campaign]);
  const items = useQuery({
    queryKey: ['vendor', 'items', 'campaign-picker', debounced],
    queryFn: () => api.get<Paged<Item>>('/vendor/items', { q: debounced || undefined, limit: 100 }),
    enabled: !!campaign,
  });
  const rows = items.data?.data || [];
  const initial = useMemo(() => new Set(campaign?.joinedItemIds || []), [campaign]);
  const changed = selected.size !== initial.size || [...selected].some((id) => !initial.has(id));
  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allVisibleSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const save = async () => {
    if (!campaign) return;
    if (selected.size === 0 && initial.size > 0) {
      const ok = await confirm({
        title: `Leave ${campaign.title}?`,
        message: 'All your items will be removed from this campaign and go back to their regular prices.',
        confirmText: 'Leave campaign',
        tone: 'danger',
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ ok: boolean; joined: number }>(`/vendor/campaigns/${campaign.id}/items`, { itemIds: [...selected] });
      toast.success(res.joined ? `${plural(res.joined, 'item')} in ${campaign.title}` : `You left ${campaign.title}`);
      qc.invalidateQueries({ queryKey: ['vendor', 'campaigns'] });
      qc.invalidateQueries({ queryKey: ['vendor', 'items'] });
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!campaign}
      onClose={onClose}
      size="lg"
      title={campaign ? `Items in ${campaign.title}` : ''}
      description={campaign ? `Selected items get ${campaign.discount}% off while the campaign runs (or your own discount, if it’s bigger).` : undefined}
      footer={
        <>
          <span className="mr-auto text-sm text-muted">{plural(selected.size, 'item')} selected</span>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!changed}>
            {selected.size === 0 && initial.size > 0 ? 'Leave campaign' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="sticky top-0 z-10 -mx-5 -mt-2 flex items-center gap-2 border-b border-line bg-white px-5 pb-3 pt-2 sm:-mx-6 sm:px-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search your items" className="min-w-0 flex-1" />
        {rows.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setSelected((prev) => {
                const next = new Set(prev);
                rows.forEach((r) => (allVisibleSelected ? next.delete(r.id) : next.add(r.id)));
                return next;
              })
            }
          >
            {allVisibleSelected ? 'Clear' : 'Select all'}
          </Button>
        )}
      </div>
      <div className="-mx-3 py-2">
        {items.isLoading ? (
          <div className="space-y-2 px-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : items.isError ? (
          <ErrorState error={items.error} onRetry={() => items.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<PackageSearch />}
            title={debounced ? 'No items match' : 'No items yet'}
            description={debounced ? 'Try another name.' : 'Add items to your catalog to join campaigns.'}
            action={!debounced && <LinkButton to="/vendor/items/new" size="sm">Add item</LinkButton>}
            className="py-8"
          />
        ) : (
          <ul>
            {rows.map((i) => {
              const on = selected.has(i.id);
              const after = campaign ? campaignPrice(i, campaign.discount) : i.price;
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => toggle(i.id)}
                    aria-pressed={on}
                    className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', on ? 'bg-brand-50' : 'hover:bg-slate-50')}
                  >
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white')}>
                      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <Img src={i.image} alt={i.name} className="h-11 w-11 shrink-0 rounded-xl" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{i.name}</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        {i.category?.name || 'Uncategorized'}
                        {!i.status && <Badge tone="gray">Hidden</Badge>}
                        {i.campaign && i.campaign.id !== campaign?.id && <Badge tone="violet">{i.campaign.title}</Badge>}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-bold text-ink">{money(after)}</span>
                      {after < i.price && <span className="block text-xs text-muted line-through">{money(i.price)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {items.data && items.data.total > rows.length && (
          <p className="px-3 py-3 text-center text-xs text-muted">Showing the first {rows.length} of {items.data.total} items — search to find others.</p>
        )}
      </div>
    </Modal>
  );
}
