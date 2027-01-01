import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, money, num, plural, timeAgo } from '@/lib/format';
import type { Paged } from '@/lib/types';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Pagination, Tabs, type Column } from '@/components/ui';
import { useUrlState } from './catalog/hooks';
import type { AdminCustomerRow } from './catalog/types';
import { PartnerStatusBadge, Toolbar, UrlSearch } from './catalog/ui';

const STATUSES = ['all', 'active', 'blocked'] as const;
const LABEL: Record<(typeof STATUSES)[number], string> = { all: 'All customers', active: 'Active', blocked: 'Blocked' };

export default function CustomersPage() {
  const navigate = useNavigate();
  const [f, setUrl] = useUrlState({ status: 'all', q: '', page: '1' });
  const page = Math.max(1, Number(f.page) || 1);
  const params = { status: f.status === 'all' ? undefined : f.status, q: f.q, page, limit: 20 };
  const q = useQuery({
    queryKey: ['admin', 'customers', 'list', params],
    queryFn: () => api.get<Paged<AdminCustomerRow>>('/admin/customers', params),
    placeholderData: keepPreviousData,
  });
  // The list endpoint has no per-status totals, so ask for each tab's total with a one-row page.
  const totals = useQueries({
    queries: STATUSES.map((s) => ({
      queryKey: ['admin', 'customers', 'count', s],
      queryFn: () => api.get<Paged<AdminCustomerRow>>('/admin/customers', { status: s === 'all' ? undefined : s, limit: 1 }).then((r) => r.total),
      staleTime: 60_000,
    })),
  });

  const columns: Column<AdminCustomerRow>[] = [
    {
      key: 'customer',
      header: 'Customer',
      render: (c) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <Avatar src={c.avatar} name={c.name} size={40} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{c.name || `Customer #${c.id}`}</p>
            {(c.isVendor || c.isDriver) && (
              <div className="mt-0.5 flex gap-1">
                {c.isVendor && <Badge tone="violet">Seller</Badge>}
                {c.isDriver && <Badge tone="sky">Rider</Badge>}
              </div>
            )}
          </div>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (c) => <span className="whitespace-nowrap text-slate-700">{c.phone || '—'}</span> },
    { key: 'email', header: 'Email', render: (c) => <span className="block max-w-[220px] truncate text-slate-600">{c.email || '—'}</span> },
    {
      key: 'orders',
      header: 'Orders',
      align: 'right',
      render: (c) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-ink">{num(c.orders)}</p>
          <p className="text-[11px] text-muted">delivered</p>
        </div>
      ),
    },
    { key: 'spent', header: 'Total spent', align: 'right', render: (c) => <span className="whitespace-nowrap font-semibold text-ink">{money(c.spent)}</span> },
    {
      key: 'wallet',
      header: 'Wallet',
      align: 'right',
      render: (c) => <span className={cn('whitespace-nowrap font-medium', c.walletBalance > 0 ? 'text-emerald-700' : 'text-slate-500')}>{money(c.walletBalance)}</span>,
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (c) => (
        <span className="whitespace-nowrap text-slate-600" title={dateOnly(c.createdAt)}>
          {timeAgo(c.createdAt)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', align: 'right', render: (c) => <PartnerStatusBadge status={c.status} /> },
  ];

  const tabs = STATUSES.map((s, i) => ({ value: s, label: LABEL[s], count: totals[i]?.data }));

  return (
    <>
      <PageHeader title="Customers" subtitle="Everyone with a Martly account — their orders, wallet and loyalty points." />
      <Tabs className="mb-4" value={f.status} onChange={(v) => setUrl({ status: v })} items={tabs} />
      <Toolbar>
        <UrlSearch value={f.q} onChange={(v) => setUrl({ q: v })} placeholder="Search name, phone or email" className="w-full sm:w-72" />
        {f.q && (
          <Button variant="ghost" size="sm" onClick={() => setUrl({ q: '' })}>
            Clear search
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
            columns={columns}
            rows={q.data?.data}
            loading={q.isLoading}
            rowKey={(c) => c.id}
            onRowClick={(c) => navigate(`/admin/customers/${c.id}`)}
            empty={
              <EmptyState
                icon={<Users />}
                title={f.q ? 'No customers match' : f.status === 'blocked' ? 'No blocked customers' : 'No customers yet'}
                description={f.q ? 'Try a different name, phone number or email.' : f.status === 'blocked' ? 'Customers you block will appear here.' : 'New sign-ups will appear here.'}
                className="py-12"
              />
            }
          />
          {q.data && q.data.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {num((q.data.page - 1) * q.data.limit + 1)}–{num(Math.min(q.data.total, q.data.page * q.data.limit))} of {plural(q.data.total, 'customer')}
              </p>
              <Pagination page={q.data.page} pages={q.data.pages} onChange={(p) => setUrl({ page: String(p) })} />
            </div>
          )}
        </>
      )}
    </>
  );
}
