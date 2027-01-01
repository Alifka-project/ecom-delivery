import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bike, Check, Plus, Radio, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural, timeAgo, VEHICLE_LABEL } from '@/lib/format';
import { Avatar, Button, Card, Chip, DataTable, EmptyState, ErrorState, PageHeader, Pagination, RatingPill, Select, Tabs, type Column } from '@/components/ui';
import { AddRiderModal } from './catalog/AddRiderModal';
import { useAdminZones, useUrlState } from './catalog/hooks';
import { usePartnerStatus } from './catalog/partners';
import type { AdminDriverRow, CountedPage } from './catalog/types';
import { PartnerStatusBadge, Toolbar, UrlSearch } from './catalog/ui';

const STATUSES = ['pending', 'all', 'approved', 'suspended', 'rejected'] as const;
const LABEL: Record<(typeof STATUSES)[number], string> = { pending: 'Applications', all: 'All riders', approved: 'Approved', suspended: 'Suspended', rejected: 'Rejected' };

export default function DriversPage() {
  const navigate = useNavigate();
  const [f, setUrl] = useUrlState({ status: 'all', q: '', zoneId: '', online: '', page: '1' });
  const [adding, setAdding] = useState(false);
  const zonesQ = useAdminZones();
  const setStatus = usePartnerStatus('drivers');
  const page = Math.max(1, Number(f.page) || 1);
  const params = { status: f.status === 'all' ? undefined : f.status, q: f.q, zoneId: f.zoneId, online: f.online === '1' ? '1' : undefined, page, limit: 20 };
  const q = useQuery({
    queryKey: ['admin', 'drivers', 'list', params],
    queryFn: () => api.get<CountedPage<AdminDriverRow>>('/admin/drivers', params),
    placeholderData: keepPreviousData,
  });
  const counts = q.data?.counts || {};
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  const columns: Column<AdminDriverRow>[] = [
    {
      key: 'rider',
      header: 'Rider',
      render: (d) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <span className="relative">
            <Avatar src={d.avatar} name={d.name} size={40} />
            {d.status === 'approved' && (
              <span className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white', d.isOnline ? 'bg-emerald-500' : 'bg-slate-300')} />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{d.name || `Rider #${d.id}`}</p>
            <p className="max-w-[200px] truncate text-xs text-muted">{d.email || 'No email'}</p>
          </div>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (d) => <span className="whitespace-nowrap text-slate-700">{d.phone || '—'}</span> },
    { key: 'zone', header: 'Zone', render: (d) => <span className="whitespace-nowrap text-slate-600">{d.zone?.name || '—'}</span> },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (d) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-ink">{VEHICLE_LABEL[d.vehicleType] || d.vehicleType}</p>
          {d.vehicleNumber && <p className="font-mono text-xs text-muted">{d.vehicleNumber}</p>}
        </div>
      ),
    },
    {
      key: 'online',
      header: 'Now',
      render: (d) =>
        d.status !== 'approved' ? (
          <span className="text-muted">—</span>
        ) : (
          <div className="whitespace-nowrap">
            <p className={cn('inline-flex items-center gap-1.5 text-sm font-semibold', d.isOnline ? 'text-emerald-700' : 'text-slate-500')}>
              <span className={cn('h-2 w-2 rounded-full', d.isOnline ? 'bg-emerald-500' : 'bg-slate-300')} />
              {d.isOnline ? 'Online' : 'Offline'}
            </p>
            <p className="text-xs text-muted">{d.activeOrders > 0 ? `${plural(d.activeOrders, 'active order')}` : d.locationUpdatedAt ? `Seen ${timeAgo(d.locationUpdatedAt)}` : 'Never online'}</p>
          </div>
        ),
    },
    { key: 'rating', header: 'Rating', render: (d) => <RatingPill value={d.rating} count={d.ratingCount} /> },
    { key: 'deliveries', header: 'Deliveries', align: 'right', render: (d) => <span className="font-medium">{num(d.orderCount)}</span> },
    {
      key: 'cash',
      header: 'Cash in hand',
      align: 'right',
      render: (d) => <span className={cn('whitespace-nowrap font-semibold', (d.cashInHand || 0) > 0 ? 'text-amber-700' : 'text-slate-500')}>{money(d.cashInHand)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (d) =>
        d.status === 'pending' ? (
          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button size="xs" variant="soft" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={() => setStatus(d, 'approved')}>
              Approve
            </Button>
            <Button size="xs" variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => setStatus(d, 'rejected')} aria-label={`Reject ${d.name}`}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <PartnerStatusBadge status={d.status} />
        ),
    },
  ];
  const pendingColumns = columns.map((c) =>
    c.key === 'rating' ? { ...c, header: 'Applied', render: (d: AdminDriverRow) => <span className="whitespace-nowrap text-slate-600">{timeAgo(d.createdAt)}</span> } : c,
  );

  const filtered = !!(f.q || f.zoneId || f.online);
  const tabs = STATUSES.map((s) => {
    const n = s === 'all' ? total : counts[s] || 0;
    if (s === 'pending')
      return {
        value: s,
        label: (
          <span className="inline-flex items-center gap-2">
            {LABEL[s]}
            {q.data && <span className={cn('rounded-full px-1.5 py-px text-[11px] font-bold', n > 0 ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600')}>{n}</span>}
          </span>
        ),
      };
    return { value: s, label: LABEL[s], count: q.data ? n : undefined };
  });

  return (
    <>
      <PageHeader
        title="Riders"
        subtitle="Approve new riders, watch who is online and settle the cash they collect."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setAdding(true)}>
            Add rider
          </Button>
        }
      />
      <Tabs className="mb-4" value={f.status} onChange={(v) => setUrl({ status: v })} items={tabs} />
      <Toolbar>
        <UrlSearch value={f.q} onChange={(v) => setUrl({ q: v })} placeholder="Search name or phone" className="w-full sm:w-64" />
        <div className="w-full sm:w-44">
          <Select value={f.zoneId} onChange={(e) => setUrl({ zoneId: e.target.value })} options={(zonesQ.data || []).map((z) => ({ value: z.id, label: z.name }))} placeholder="All zones" />
        </div>
        <Chip active={f.online === '1'} onClick={() => setUrl({ online: f.online === '1' ? '' : '1' })} icon={<Radio className="h-4 w-4" />}>
          Online now
        </Chip>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setUrl({ q: '', zoneId: '', online: '' })}>
            Clear filters
          </Button>
        )}
      </Toolbar>

      {q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <>
          <DataTable
            className={cn(q.isFetching && !q.isLoading && 'opacity-70 transition-opacity')}
            columns={f.status === 'pending' ? pendingColumns : columns}
            rows={q.data?.data}
            loading={q.isLoading}
            rowKey={(d) => d.id}
            onRowClick={(d) => navigate(`/admin/drivers/${d.id}`)}
            empty={
              <EmptyState
                icon={<Bike />}
                title={f.status === 'pending' && !filtered ? 'No applications waiting' : filtered ? 'No riders match' : 'No riders here'}
                description={f.status === 'pending' && !filtered ? 'New rider sign-ups will show up here for review.' : 'Try another tab, zone or search.'}
                className="py-12"
              />
            }
          />
          {q.data && q.data.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {num((q.data.page - 1) * q.data.limit + 1)}–{num(Math.min(q.data.total, q.data.page * q.data.limit))} of {plural(q.data.total, 'rider')}
              </p>
              <Pagination page={q.data.page} pages={q.data.pages} onChange={(p) => setUrl({ page: String(p) })} />
            </div>
          )}
        </>
      )}

      <AddRiderModal open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
