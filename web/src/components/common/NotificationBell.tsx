import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, CheckCheck, Gift, MessageCircle, Package, Settings2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/format';
import type { AppNotification, Paged } from '@/lib/types';
import { Dropdown } from '@/components/ui';

type NotificationPage = Paged<AppNotification> & { unread: number };

const typeIcon = (t: string) =>
  t === 'order' ? <Package /> : t === 'promo' ? <Gift /> : t === 'chat' ? <MessageCircle /> : <Settings2 />;

/**
 * Bell with unread badge and a dropdown of the latest notifications (works for every role).
 * `orderPath` maps an order id from a notification to the right page for this portal.
 */
export function NotificationBell({ orderPath, allPath, className }: { orderPath?: (orderId: number) => string; allPath?: string; className?: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['notifications', 'bell'], queryFn: () => api.get<NotificationPage>('/customer/notifications', { limit: 12 }), refetchInterval: 120_000 });
  const unread = q.data?.unread || 0;
  const markAll = async () => {
    await api.post('/customer/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  const open = async (n: AppNotification, close: () => void) => {
    close();
    if (!n.isRead) {
      api.post(`/customer/notifications/${n.id}/read`).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
    }
    const orderId = Number((n.data as { orderId?: number } | null)?.orderId);
    if (orderId && orderPath) navigate(orderPath(orderId));
  };
  return (
    <Dropdown
      className="w-[min(92vw,380px)] p-0"
      trigger={
        <button className={cn('relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100', className)} aria-label="Notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      }
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-bold">Notifications</p>
            {unread > 0 && (
              <button onClick={markAll} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {q.data?.data.length ? (
              q.data.data.map((n) => (
                <button key={n.id} onClick={() => open(n, close)} className={cn('flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50', !n.isRead && 'bg-brand-50/40')}>
                  <span
                    className={cn(
                      'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl [&_svg]:h-4 [&_svg]:w-4',
                      n.type === 'order' ? 'bg-brand-50 text-brand-700' : n.type === 'promo' ? 'bg-orange-50 text-orange-600' : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {typeIcon(n.type)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span className="flex-1 text-sm font-semibold text-ink">{n.title}</span>
                      {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              ))
            ) : (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted">
                <BellOff className="h-6 w-6 text-slate-300" />
                You're all caught up
              </div>
            )}
          </div>
          {allPath && (
            <button
              onClick={() => {
                close();
                navigate(allPath);
              }}
              className="block w-full border-t border-line py-2.5 text-center text-xs font-semibold text-brand-700 hover:bg-slate-50"
            >
              View all notifications
            </button>
          )}
        </div>
      )}
    </Dropdown>
  );
}
