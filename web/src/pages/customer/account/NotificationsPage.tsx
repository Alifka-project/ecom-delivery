import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Bell, BellOff, Check, CheckCheck, ChevronRight, Gift, MessageCircle, Package, Settings2, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateOnly, num, timeAgo, type Tone } from '@/lib/format';
import type { AppNotification, Paged } from '@/lib/types';
import { Button, Card, EmptyState, ErrorState, Pagination, Skeleton, confirm } from '@/components/ui';
import { IconBadge, useUid } from './helpers';

type NotificationPage = Paged<AppNotification> & { unread: number };

/** Where tapping a notification leads (null = nowhere, just mark it read). */
function targetOf(n: AppNotification): string | null {
  const data = (n.data ?? {}) as { orderId?: unknown; conversationId?: unknown };
  const orderId = Number(data.orderId);
  if (orderId) return `/orders/${orderId}`;
  const conversationId = Number(data.conversationId);
  if (conversationId) return `/account/chat?c=${conversationId}`;
  if (n.type === 'chat') return '/account/chat';
  if (/wallet|referral|refund/i.test(n.title)) return '/account/wallet';
  return null;
}

function look(n: AppNotification): { icon: ReactNode; tone: Tone } {
  if (n.type === 'order') return { icon: <Package />, tone: 'blue' };
  if (n.type === 'promo') return { icon: <Gift />, tone: 'orange' };
  if (n.type === 'chat') return { icon: <MessageCircle />, tone: 'violet' };
  if (/wallet|referral/i.test(n.title)) return { icon: <Wallet />, tone: 'green' };
  if (n.type === 'system') return { icon: <Settings2 />, tone: 'gray' };
  return { icon: <Bell />, tone: 'amber' };
}

const dayLabel = (d: string) => {
  const day = dayjs(d).startOf('day');
  const today = dayjs().startOf('day');
  if (day.isSame(today)) return 'Today';
  if (day.isSame(today.subtract(1, 'day'))) return 'Yesterday';
  return dateOnly(d);
};

export default function NotificationsPage() {
  const uid = useUid();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<'read' | 'clear' | null>(null);
  const key = ['notifications', 'list', uid, page];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<NotificationPage>('/customer/notifications', { page, limit: 20 }),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const unread = d?.unread ?? 0;

  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });

  const markRead = async (n: AppNotification) => {
    if (n.isRead) return;
    qc.setQueryData<NotificationPage>(key, (old) =>
      old ? { ...old, unread: Math.max(0, old.unread - 1), data: old.data.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) } : old,
    );
    try {
      await api.post(`/customer/notifications/${n.id}/read`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    void refresh();
  };

  const open = (n: AppNotification) => {
    void markRead(n);
    const to = targetOf(n);
    if (to) navigate(to);
  };

  const markAll = async () => {
    setBusy('read');
    try {
      await api.post('/customer/notifications/read-all');
      await refresh();
      toast.success("You're all caught up");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const clearAll = async () => {
    const ok = await confirm({
      title: 'Clear all notifications?',
      message: `This permanently deletes all ${num(d?.total ?? 0)} notifications. This can't be undone.`,
      tone: 'danger',
      confirmText: 'Clear all',
    });
    if (!ok) return;
    setBusy('clear');
    try {
      await api.del('/customer/notifications');
      setPage(1);
      await refresh();
      toast.success('Notifications cleared');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  // Group the current page by day.
  const groups: Array<{ label: string; items: AppNotification[] }> = [];
  for (const n of d?.data ?? []) {
    const label = dayLabel(n.createdAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(n);
    else groups.push({ label, items: [n] });
  }
  const hasAny = (d?.total ?? 0) > 0;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Notifications</h1>
          <p className="mt-1 text-sm text-muted">{d ? (unread ? `${num(unread)} unread` : 'Order updates, offers and account news') : 'Order updates, offers and account news'}</p>
        </div>
        {hasAny && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={markAll} disabled={!unread || !!busy} loading={busy === 'read'} leftIcon={<CheckCheck className="h-4 w-4" />}>
              Mark all read
            </Button>
            <Button variant="danger-soft" size="sm" onClick={clearAll} disabled={!!busy} loading={busy === 'clear'} leftIcon={<Trash2 className="h-4 w-4" />}>
              Clear all
            </Button>
          </div>
        )}
      </div>

      {q.isLoading ? (
        <Card padded={false} className="divide-y divide-line">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex gap-3 p-4">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          ))}
        </Card>
      ) : q.isError && !d ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !d?.data.length ? (
        <Card>
          <EmptyState icon={<BellOff />} title="You're all caught up" description="We'll let you know here when your orders move, offers drop or your wallet changes." />
        </Card>
      ) : (
        <div className={cn('space-y-5 transition-opacity', q.isPlaceholderData && 'opacity-60')}>
          {groups.map((g) => (
            <section key={g.label}>
              <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">{g.label}</h2>
              <Card padded={false} className="divide-y divide-line overflow-hidden">
                {g.items.map((n) => {
                  const to = targetOf(n);
                  const { icon, tone } = look(n);
                  return (
                    <div key={n.id} className={cn('group relative flex gap-3 p-4 transition', !n.isRead && 'bg-brand-50/40')}>
                      <button
                        type="button"
                        onClick={() => open(n)}
                        className="absolute inset-0 z-0 hover:bg-slate-50/60"
                        aria-label={`${n.title}${to ? ' — open' : n.isRead ? '' : ' — mark as read'}`}
                      />
                      <IconBadge tone={tone} className="pointer-events-none relative">
                        {icon}
                      </IconBadge>
                      <div className="pointer-events-none relative min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <p className={cn('min-w-0 flex-1 text-sm text-ink', n.isRead ? 'font-medium' : 'font-bold')}>{n.title}</p>
                          {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
                        </div>
                        <p className="mt-0.5 break-words text-sm text-muted">{n.body}</p>
                        <p className="mt-1.5 text-xs text-slate-400">
                          {timeAgo(n.createdAt)}
                          {to && <span className="ml-2 font-semibold text-brand-700">{to.startsWith('/orders') ? 'View order' : 'Open'}</span>}
                        </p>
                      </div>
                      <div className="relative flex shrink-0 items-start gap-1">
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void markRead(n)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-brand-700"
                            aria-label="Mark as read"
                            title="Mark as read"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        )}
                        {to && <ChevronRight className="pointer-events-none mt-2 h-4 w-4 text-slate-300" />}
                      </div>
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
          <Pagination page={page} pages={d.pages} onChange={setPage} />
        </div>
      )}
    </>
  );
}
