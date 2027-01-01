import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Marker, Tooltip } from 'react-leaflet';
import {
  ArrowLeft,
  Bike,
  Briefcase,
  Copy,
  Gift,
  Home,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShieldBan,
  ShieldCheck,
  ShoppingBag,
  Store as StoreIcon,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, dateTime, money, num, timeAgo, WALLET_TX_LABEL } from '@/lib/format';
import type { LatLngTuple, WalletTx } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { useStartChat } from '@/components/common/ChatPanel';
import { FitBounds, MapView, mapIcons } from '@/components/map/MapView';
import {
  Avatar,
  Badge,
  Button,
  Card,
  confirm,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  SegmentedControl,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/ui';
import { useAdminZones, useUrlState } from './catalog/hooks';
import type { AdminCustomerDetail, AdminDriverRow, AdminStoreRow, CountedPage } from './catalog/types';
import { MoneyInput, OrdersTable, PartnerStatusBadge, SectionCard, TextareaField } from './catalog/ui';

type Customer = AdminCustomerDetail;

export default function CustomerDetailPage() {
  const id = Number(useParams().id);
  const [{ tab }, setUrl] = useUrlState({ tab: 'overview' });
  const qc = useQueryClient();
  const settings = useSettings();
  const startChat = useStartChat('/admin/chat');
  const [adjusting, setAdjusting] = useState(false);
  const q = useQuery({
    queryKey: ['admin', 'customers', 'detail', id, 'orders', 'wallet'],
    queryFn: () => api.get<Customer>(`/admin/customers/${id}`),
    enabled: id > 0,
  });
  const linked = useLinkedPartners(q.data);

  const back = (
    <Link to="/admin/customers" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> Customers
    </Link>
  );

  if (q.isLoading) {
    return (
      <>
        {back}
        <Skeleton className="h-36 rounded-2xl" />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </>
    );
  }
  if (q.isError || !q.data) {
    return (
      <>
        {back}
        <Card>
          <ErrorState error={q.error || new Error('Customer not found')} onRetry={() => q.refetch()} />
        </Card>
      </>
    );
  }

  const u = q.data;
  const name = u.name || `Customer #${u.id}`;
  const blocked = u.status === 'blocked';
  const isAdmin = u.role === 'admin';
  const rate = settings.loyaltyExchangeRate > 0 ? settings.loyaltyExchangeRate : 0;

  const toggleBlock = async () => {
    const partnerNote = [
      linked.store ? `This also locks them out of the seller center for ${linked.store.name}.` : '',
      linked.rider ? 'They also lose access to the rider app.' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const ok = await confirm(
      blocked
        ? { title: `Unblock ${name}?`, message: 'They can sign in and place orders again straight away.', confirmText: 'Unblock' }
        : {
            title: `Block ${name}?`,
            message: `They lose access right away and can't sign in or place orders until you unblock them. ${partnerNote}`.trim(),
            confirmText: 'Block customer',
            tone: 'danger',
          },
    );
    if (!ok) return;
    try {
      await api.post(`/admin/customers/${u.id}/status`, { status: blocked ? 'active' : 'blocked' });
      await qc.invalidateQueries({ queryKey: ['admin', 'customers'] });
      toast.success(blocked ? `${name} is unblocked` : `${name} is blocked`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(u.referralCode);
      toast.success('Referral code copied');
    } catch {
      toast.error('Could not copy — select the code and copy it manually');
    }
  };

  return (
    <>
      {back}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar src={u.avatar} name={name} size={72} />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-ink">{name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <PartnerStatusBadge status={u.status} />
                {isAdmin && <Badge tone="blue">Admin</Badge>}
                {linked.store && <Badge tone="violet">Seller</Badge>}
                {linked.rider && <Badge tone="sky">Rider</Badge>}
                <span className="text-xs text-muted">
                  Joined {dateOnly(u.createdAt)} · ID {u.id}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={() => startChat({ userId: u.id })}>
              Message
            </Button>
            {!isAdmin &&
              (blocked ? (
                <Button leftIcon={<ShieldCheck className="h-4 w-4" />} onClick={toggleBlock}>
                  Unblock
                </Button>
              ) : (
                <Button variant="danger-soft" leftIcon={<ShieldBan className="h-4 w-4" />} onClick={toggleBlock}>
                  Block
                </Button>
              ))}
          </div>
        </div>
        {blocked && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>This account is blocked. The customer can't sign in or place orders.</p>
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Orders" value={num(u.stats.totalOrders)} icon={<ShoppingBag />} tone="blue" hint={`${num(u.stats.delivered)} delivered`} />
        <StatCard label="Total spent" value={money(u.stats.spent)} icon={<Wallet />} tone="green" hint="On delivered orders" />
        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-muted">Wallet balance</p>
              <p className="mt-1 truncate text-2xl font-bold tracking-tight text-ink">{money(u.walletBalance)}</p>
            </div>
          </div>
          <Button size="sm" variant="outline" disabled={isAdmin} onClick={() => setAdjusting(true)}>
            Adjust wallet
          </Button>
        </Card>
        <StatCard
          label="Loyalty points"
          value={num(u.loyaltyPoints)}
          icon={<Gift />}
          tone="amber"
          hint={!settings.loyaltyEnabled ? 'Loyalty program is off' : rate ? `Worth about ${money(u.loyaltyPoints / rate)} in wallet credit` : undefined}
        />
      </div>

      <Tabs
        className="mb-4 mt-6"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'orders', label: 'Orders', count: u.stats.totalOrders },
          { value: 'wallet', label: 'Wallet activity' },
        ]}
      />

      {tab === 'orders' ? (
        <div className="space-y-3">
          {u.stats.totalOrders > u.orders.length && <p className="text-sm text-muted">Showing the latest {num(u.orders.length)} of {num(u.stats.totalOrders)} orders.</p>}
          <OrdersTable orders={u.orders} show={['store', 'module']} empty={<EmptyState icon={<ShoppingBag />} title="No orders yet" description="Orders this customer places show up here." className="py-10" />} />
        </div>
      ) : tab === 'wallet' ? (
        <WalletActivity rows={u.walletTransactions} onAdjust={isAdmin ? undefined : () => setAdjusting(true)} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-4">
            <SectionCard
              title="Recent orders"
              action={
                u.orders.length > 5 && (
                  <button type="button" onClick={() => setUrl({ tab: 'orders' })} className="text-sm font-semibold text-brand-700 hover:underline">
                    View all
                  </button>
                )
              }
            >
              {u.orders.length === 0 ? (
                <EmptyState icon={<ShoppingBag />} title="No orders yet" description="Orders this customer places show up here." className="py-6" />
              ) : (
                <div className="-my-1 divide-y divide-line">
                  {u.orders.slice(0, 5).map((o) => (
                    <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex items-center gap-3 py-2.5 transition hover:opacity-80">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          #{o.code} <span className="font-normal text-muted">· {o.orderType === 'parcel' ? 'Parcel delivery' : o.store?.name || o.module?.name || 'Order'}</span>
                        </p>
                        <p className="text-xs text-muted">{dateTime(o.createdAt)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-semibold text-ink">{money(o.total)}</span>
                        <StatusBadge status={o.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </SectionCard>
            <Addresses addresses={u.addresses} />
          </div>
          <div className="min-w-0 space-y-4">
            <SectionCard title="Contact">
              <div className="space-y-2 text-sm">
                {u.phone ? (
                  <a href={`tel:${u.phone}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700">
                    <Phone className="h-4 w-4 text-slate-400" /> {u.phone}
                  </a>
                ) : (
                  <p className="flex items-center gap-2 text-muted">
                    <Phone className="h-4 w-4 text-slate-300" /> No phone
                  </p>
                )}
                {u.email ? (
                  <a href={`mailto:${u.email}`} className="flex items-center gap-2 break-all text-slate-700 hover:text-brand-700">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" /> {u.email}
                  </a>
                ) : (
                  <p className="flex items-center gap-2 text-muted">
                    <Mail className="h-4 w-4 text-slate-300" /> No email
                  </p>
                )}
              </div>
            </SectionCard>
            <SectionCard title="Referral">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Referral code</p>
                  <p className="truncate font-mono text-base font-bold text-ink">{u.referralCode || '—'}</p>
                </div>
                {u.referralCode && (
                  <Button size="sm" variant="ghost" onClick={copyReferral} aria-label="Copy referral code">
                    <Copy className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <p className="mt-2 text-xs text-muted">{settings.referralEnabled ? `They earn ${money(settings.referralBonus)} when a friend who signs up with this code completes a first order.` : 'The referral program is turned off.'}</p>
            </SectionCard>
            {(linked.store || linked.rider) && (
              <SectionCard title="Partner profiles">
                <div className="space-y-2">
                  {linked.store && (
                    <Link to={`/admin/stores/${linked.store.id}`} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2.5 transition hover:border-brand-300 hover:bg-brand-50/40">
                      <Avatar src={linked.store.logo} name={linked.store.name} size={36} rounded="xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{linked.store.name}</p>
                        <p className="flex items-center gap-1 text-xs text-muted">
                          <StoreIcon className="h-3 w-3" /> Store owner
                        </p>
                      </div>
                      <PartnerStatusBadge status={linked.store.status} />
                    </Link>
                  )}
                  {linked.rider && (
                    <Link to={`/admin/drivers/${linked.rider.id}`} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2.5 transition hover:border-brand-300 hover:bg-brand-50/40">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                        <Bike className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">Rider profile</p>
                        <p className="text-xs text-muted">{linked.rider.zone?.name || 'No zone'}</p>
                      </div>
                      <PartnerStatusBadge status={linked.rider.status} />
                    </Link>
                  )}
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      )}

      <AdjustWalletModal open={adjusting} onClose={() => setAdjusting(false)} customer={u} />
    </>
  );
}

/**
 * The customer detail doesn't say whether the account also owns a store or rides,
 * so look them up through the partner lists (matched on the owner / user id).
 */
function useLinkedPartners(u?: Customer) {
  const storeQ = useQuery({
    queryKey: ['admin', 'stores', 'owner', u?.id],
    queryFn: () => api.get<CountedPage<AdminStoreRow>>('/admin/stores', { q: u!.name, limit: 50 }).then((r) => r.data.find((s) => s.owner.id === u!.id) || null),
    enabled: !!u?.name && u.role !== 'admin',
    staleTime: 60_000,
  });
  const riderQ = useQuery({
    queryKey: ['admin', 'drivers', 'user', u?.id],
    queryFn: () => api.get<CountedPage<AdminDriverRow>>('/admin/drivers', { q: u!.phone || u!.name, limit: 50 }).then((r) => r.data.find((d) => d.userId === u!.id) || null),
    enabled: !!(u?.phone || u?.name) && u?.role !== 'admin',
    staleTime: 60_000,
  });
  return { store: storeQ.data || null, rider: riderQ.data || null };
}

const ADDRESS_ICON: Record<string, typeof Home> = { home: Home, office: Briefcase, work: Briefcase };

function Addresses({ addresses }: { addresses: Customer['addresses'] }) {
  const zonesQ = useAdminZones();
  const zoneName = (id: number | null) => (id ? zonesQ.data?.find((z) => z.id === id)?.name : undefined);
  const sorted = [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const points: LatLngTuple[] = sorted.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng)).map((a) => [a.lat, a.lng]);
  return (
    <SectionCard title="Saved addresses" subtitle={addresses.length ? undefined : 'No addresses saved yet.'}>
      {addresses.length === 0 ? (
        <EmptyState className="py-6" icon={<MapPin />} title="No saved addresses" description="Addresses appear once the customer saves one at checkout." />
      ) : (
        <div className="space-y-4">
          {points.length > 0 && (
            <MapView center={points[0]} zoom={13} className="h-52" scrollWheelZoom={false}>
              {sorted.map((a) => {
                if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) return null;
                return (
                  <Marker key={a.id} position={[a.lat, a.lng]} icon={addressIcon(a.label)}>
                    <Tooltip direction="top" offset={[0, -40]}>
                      {a.label}
                    </Tooltip>
                  </Marker>
                );
              })}
              <FitBounds points={points} />
            </MapView>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {sorted.map((a) => {
              const Icon = ADDRESS_ICON[a.label.trim().toLowerCase()] || MapPin;
              const zone = zoneName(a.zoneId);
              return (
                <div key={a.id} className={cn('min-w-0 rounded-2xl border px-4 py-3', a.isDefault ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                    <p className="truncate font-semibold text-ink">{a.label}</p>
                    {a.isDefault && <Badge tone="green">Default</Badge>}
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{a.address}</p>
                  {a.details && <p className="text-sm text-muted">{a.details}</p>}
                  <p className="mt-1.5 text-xs text-muted">
                    {[a.contactName, a.contactPhone].filter(Boolean).join(' · ')}
                    {zone ? ` · ${zone}` : !a.zoneId ? ' · Outside delivery zones' : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

const addressIcons = new Map<string, ReturnType<typeof mapIcons.home>>();
function addressIcon(label: string) {
  const key = label.trim().toLowerCase();
  const emoji = key === 'home' ? '🏠' : key === 'office' || key === 'work' ? '🏢' : '📍';
  if (!addressIcons.has(emoji)) addressIcons.set(emoji, mapIcons.home(emoji));
  return addressIcons.get(emoji)!;
}

function WalletActivity({ rows, onAdjust }: { rows: WalletTx[]; onAdjust?: () => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{rows.length >= 20 ? 'Latest 20 wallet transactions.' : 'Every top-up, payment, refund and adjustment.'}</p>
        {onAdjust && (
          <Button size="sm" variant="outline" leftIcon={<Wallet className="h-4 w-4" />} onClick={onAdjust}>
            Adjust wallet
          </Button>
        )}
      </div>
      <DataTable
        columns={[
          {
            key: 'type',
            header: 'Transaction',
            render: (t) => (
              <div className="min-w-[180px]">
                <p className="font-medium text-ink">{WALLET_TX_LABEL[t.type] || t.type.replace(/_/g, ' ')}</p>
                {t.note && <p className="max-w-[280px] truncate text-xs text-muted">{t.note}</p>}
              </div>
            ),
          },
          { key: 'reference', header: 'Reference', render: (t) => <span className="font-mono text-xs text-slate-600">{t.reference || '—'}</span> },
          {
            key: 'amount',
            header: 'Amount',
            align: 'right',
            render: (t) => <span className={cn('whitespace-nowrap font-semibold', t.amount >= 0 ? 'text-emerald-700' : 'text-rose-600')}>{money(t.amount, { sign: true })}</span>,
          },
          { key: 'balance', header: 'Balance', align: 'right', render: (t) => <span className="whitespace-nowrap text-slate-700">{money(t.balance)}</span> },
          {
            key: 'date',
            header: 'Date',
            align: 'right',
            render: (t) => (
              <span className="whitespace-nowrap text-slate-600" title={dateTime(t.createdAt)}>
                {timeAgo(t.createdAt)}
              </span>
            ),
          },
        ]}
        rows={rows}
        rowKey={(t) => t.id}
        empty={<EmptyState icon={<Wallet />} title="No wallet activity" description="Top-ups, wallet payments and refunds will appear here." className="py-10" />}
      />
    </div>
  );
}

const NOTE_PRESETS = ['Goodwill credit', 'Compensation for a late delivery', 'Refund for a missing item', 'Balance correction'];

function AdjustWalletModal({ open, onClose, customer: u }: { open: boolean; onClose: () => void; customer: Customer }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setMode('credit');
    setAmount('');
    setNote('');
  }, [open]);
  const n = Math.round(Number(amount) * 100) / 100;
  const error = !amount
    ? undefined
    : !(n > 0)
      ? 'Enter an amount above zero'
      : mode === 'debit' && n > u.walletBalance + 1e-9
        ? `Only ${money(u.walletBalance)} is in the wallet`
        : undefined;
  const valid = n > 0 && !error;
  const next = valid ? u.walletBalance + (mode === 'credit' ? n : -n) : null;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const r = await api.post<{ balance: number }>(`/admin/customers/${u.id}/wallet`, { amount: mode === 'credit' ? n : -n, note: note.trim() || undefined });
      await qc.invalidateQueries({ queryKey: ['admin', 'customers'] });
      const whose = u.name ? `${u.name}'s` : 'the';
      toast.success(mode === 'credit' ? `Added ${money(n)} to ${whose} wallet` : `Deducted ${money(n)} from ${whose} wallet`, {
        description: `New balance ${money(r.balance)}. The customer has been notified.`,
      });
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Adjust wallet"
      description={`Add credit to or deduct from ${u.name || 'this customer'}'s wallet. They get a notification.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={mode === 'debit' ? 'danger' : 'primary'} onClick={submit} loading={busy} disabled={!valid}>
            {mode === 'credit' ? 'Add' : 'Deduct'} {valid ? money(n) : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pt-2">
        <SegmentedControl
          className="w-full [&>button]:flex-1"
          value={mode}
          onChange={setMode}
          options={[
            {
              value: 'credit',
              label: (
                <span className="inline-flex items-center justify-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add credit
                </span>
              ),
            },
            {
              value: 'debit',
              label: (
                <span className="inline-flex items-center justify-center gap-1.5">
                  <Minus className="h-4 w-4" /> Deduct
                </span>
              ),
            },
          ]}
        />
        <Field label="Amount" required error={error}>
          <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} min={0} step="0.01" autoFocus />
        </Field>
        <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm">
          <span className="text-muted">Balance</span>
          <span className="font-semibold text-ink">
            {money(u.walletBalance)}
            {next !== null && (
              <>
                <span className="mx-1.5 text-slate-400">→</span>
                <span className={mode === 'credit' ? 'text-emerald-700' : 'text-rose-600'}>{money(next)}</span>
              </>
            )}
          </span>
        </div>
        <TextareaField label="Note for the customer" value={note} onChange={setNote} max={200} rows={2} placeholder={mode === 'credit' ? 'Added by support' : 'Deducted by support'} />
        <div className="-mt-2 flex flex-wrap gap-1.5">
          {NOTE_PRESETS.filter((p) => mode === 'credit' || p === 'Balance correction').map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setNote(note === p ? '' : p)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition',
                note === p ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-600 hover:border-slate-300',
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
