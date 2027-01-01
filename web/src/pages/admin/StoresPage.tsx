import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Store as StoreIcon, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num, plural, timeAgo } from '@/lib/format';
import { Avatar, Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Pagination, RatingPill, Select, Tabs, type Column } from '@/components/ui';
import { AddStoreModal } from './catalog/AddStoreModal';
import { useAdminModules, useAdminZones, useUrlState } from './catalog/hooks';
import { usePartnerStatus } from './catalog/partners';
import type { AdminStoreRow, CountedPage } from './catalog/types';
import { AsyncSwitch, ModuleBadge, PartnerStatusBadge, Toolbar, UrlSearch } from './catalog/ui';

const STATUSES = ['pending', 'all', 'approved', 'suspended', 'rejected'] as const;
const LABEL: Record<(typeof STATUSES)[number], string> = { pending: 'Applications', all: 'All stores', approved: 'Approved', suspended: 'Suspended', rejected: 'Rejected' };

export default function StoresPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [f, setUrl] = useUrlState({ status: 'all', q: '', moduleId: '', zoneId: '', page: '1' });
  const [adding, setAdding] = useState(false);
  const modulesQ = useAdminModules();
  const zonesQ = useAdminZones();
  const setStatus = usePartnerStatus('stores');
  const page = Math.max(1, Number(f.page) || 1);
  const params = { status: f.status === 'all' ? undefined : f.status, q: f.q, moduleId: f.moduleId, zoneId: f.zoneId, page, limit: 20 };
  const q = useQuery({
    queryKey: ['admin', 'stores', 'list', params],
    queryFn: () => api.get<CountedPage<AdminStoreRow>>('/admin/stores', params),
    placeholderData: keepPreviousData,
  });
  const counts = q.data?.counts || {};
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  const setFeatured = async (s: AdminStoreRow, featured: boolean) => {
    await api.put(`/admin/stores/${s.id}`, { featured });
    await qc.invalidateQueries({ queryKey: ['admin', 'stores'] });
    toast.success(featured ? `${s.name} is featured` : `${s.name} is no longer featured`);
  };

  const columns: Column<AdminStoreRow>[] = [
    {
      key: 'store',
      header: 'Store',
      render: (s) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <Avatar src={s.logo} name={s.name} size={42} rounded="xl" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{s.name}</p>
            <p className="max-w-[240px] truncate text-xs text-muted">{s.address}</p>
          </div>
        </div>
      ),
    },
    { key: 'module', header: 'Module', render: (s) => <ModuleBadge module={s.module} /> },
    { key: 'zone', header: 'Zone', render: (s) => <span className="whitespace-nowrap text-slate-600">{s.zone?.name || '—'}</span> },
    {
      key: 'owner',
      header: 'Owner',
      render: (s) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{s.owner.name}</p>
          <p className="text-xs text-muted">{s.owner.phone || s.owner.email}</p>
        </div>
      ),
    },
    { key: 'rating', header: 'Rating', render: (s) => <RatingPill value={s.rating} count={s.ratingCount} /> },
    {
      key: 'orders',
      header: 'Orders',
      align: 'right',
      render: (s) => (
        <div>
          <p className="font-medium">{num(s.orderCount)}</p>
          <p className="text-xs text-muted">{plural(s.itemCount, 'item')}</p>
        </div>
      ),
    },
    {
      key: 'wallet',
      header: 'Wallet',
      align: 'right',
      render: (s) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-ink">{money(s.walletBalance)}</p>
          {s.cashInHand > 0 && <p className="text-xs font-semibold text-amber-700">{money(s.cashInHand)} cash</p>}
        </div>
      ),
    },
    { key: 'featured', header: 'Featured', align: 'center', render: (s) => <AsyncSwitch checked={s.featured} onChange={(v) => setFeatured(s, v)} /> },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (s) =>
        s.status === 'pending' ? (
          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button size="xs" variant="soft" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={() => setStatus(s, 'approved')}>
              Approve
            </Button>
            <Button size="xs" variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => setStatus(s, 'rejected')} aria-label={`Reject ${s.name}`}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-0.5">
            <PartnerStatusBadge status={s.status} />
            {s.status === 'approved' && <span className={cn('text-[11px] font-medium', s.open ? 'text-emerald-700' : 'text-slate-400')}>{s.open ? 'Open now' : 'Closed'}</span>}
          </div>
        ),
    },
  ];
  const pendingColumns = columns.map((c) =>
    c.key === 'rating' ? { ...c, header: 'Applied', render: (s: AdminStoreRow) => <span className="whitespace-nowrap text-slate-600">{timeAgo(s.createdAt)}</span> } : c,
  );

  const filtered = !!(f.q || f.moduleId || f.zoneId);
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
        title="Stores"
        subtitle="Review applications, manage sellers and keep an eye on their balances."
        actions={
          <Button leftIcon={<Plus className="h-5 w-5" />} onClick={() => setAdding(true)}>
            Add store
          </Button>
        }
      />
      <Tabs className="mb-4" value={f.status} onChange={(v) => setUrl({ status: v })} items={tabs} />
      <Toolbar>
        <UrlSearch value={f.q} onChange={(v) => setUrl({ q: v })} placeholder="Search store, phone or owner" className="w-full sm:w-72" />
        <div className="w-full sm:w-44">
          <Select value={f.moduleId} onChange={(e) => setUrl({ moduleId: e.target.value })} options={(modulesQ.data || []).filter((m) => m.type !== 'parcel').map((m) => ({ value: m.id, label: m.name }))} placeholder="All modules" />
        </div>
        <div className="w-full sm:w-44">
          <Select value={f.zoneId} onChange={(e) => setUrl({ zoneId: e.target.value })} options={(zonesQ.data || []).map((z) => ({ value: z.id, label: z.name }))} placeholder="All zones" />
        </div>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setUrl({ q: '', moduleId: '', zoneId: '' })}>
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
            rowKey={(s) => s.id}
            onRowClick={(s) => navigate(`/admin/stores/${s.id}`)}
            empty={
              <EmptyState
                icon={<StoreIcon />}
                title={f.status === 'pending' && !filtered ? 'No applications waiting' : filtered ? 'No stores match' : 'No stores here'}
                description={f.status === 'pending' && !filtered ? 'New seller applications will show up here for review.' : 'Try another tab, filter or search.'}
                className="py-12"
              />
            }
          />
          {q.data && q.data.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {num((q.data.page - 1) * q.data.limit + 1)}–{num(Math.min(q.data.total, q.data.page * q.data.limit))} of {plural(q.data.total, 'store')}
              </p>
              <Pagination page={q.data.page} pages={q.data.pages} onChange={(p) => setUrl({ page: String(p) })} />
            </div>
          )}
        </>
      )}

      <AddStoreModal open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
