import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Bike, Megaphone, Send, Store as StoreIcon, Users, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { dateTime, num, timeAgo } from '@/lib/format';
import { useAppConfig } from '@/hooks/useConfig';
import { Badge, Button, Card, CardHeader, confirm, EmptyState, ErrorState, Field, Input, PageHeader, RadioCards, Skeleton, Textarea } from '@/components/ui';
import { ZoneSelect } from './ops/shared';
import type { BroadcastRow, BroadcastTarget } from './ops/types';

const AUDIENCE: Record<BroadcastTarget, { label: string; short: string; description: string; tone: 'green' | 'violet' | 'orange' | 'blue' }> = {
  customers: { label: 'Customers', short: 'Customers', description: 'Active customer accounts', tone: 'green' },
  vendors: { label: 'Store owners', short: 'Stores', description: 'Approved stores', tone: 'violet' },
  drivers: { label: 'Riders', short: 'Riders', description: 'Approved delivery partners', tone: 'orange' },
  all: { label: 'Everyone', short: 'Everyone', description: 'Customers, stores and riders', tone: 'blue' },
};

const TITLE_MAX = 100;
const BODY_MAX = 500;

export default function BroadcastsPage() {
  const qc = useQueryClient();
  const { settings, zones } = useAppConfig();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [target, setTarget] = useState<BroadcastTarget>('customers');
  const [zoneId, setZoneId] = useState<number | undefined>();

  const history = useQuery({ queryKey: ['admin', 'broadcasts'], queryFn: () => api.get<BroadcastRow[]>('/admin/broadcasts') });

  const send = useMutation({
    mutationFn: () => api.post<BroadcastRow>('/admin/broadcasts', { title: title.trim(), body: body.trim(), target, zoneId: zoneId ?? null }),
    onSuccess: (b) => {
      toast.success(b.recipients ? `Sent to ${num(b.recipients)} ${b.recipients === 1 ? 'person' : 'people'}` : 'Saved, but nobody matched this audience');
      setTitle('');
      setBody('');
      qc.setQueryData<BroadcastRow[]>(['admin', 'broadcasts'], (old) => (old ? [b, ...old.filter((x) => x.id !== b.id)] : [b]));
      qc.invalidateQueries({ queryKey: ['admin', 'broadcasts'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const zoneName = (id?: number | null) => zones.find((z) => z.id === id)?.name;
  const titleOk = title.trim().length >= 2;
  const bodyOk = body.trim().length >= 2;

  const submit = async () => {
    if (!titleOk || !bodyOk) return;
    const audience = AUDIENCE[target].label.toLowerCase();
    const ok = await confirm({
      title: 'Send this notification now?',
      message: `It goes to ${target === 'all' ? 'everyone' : `all ${audience}`}${zoneId ? ` in ${zoneName(zoneId)}` : ''} right away and can't be recalled.`,
      confirmText: 'Send now',
    });
    if (ok) send.mutate();
  };

  return (
    <>
      <PageHeader title="Push notifications" subtitle="Announce offers, news or service updates to customers, stores and riders." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="New notification" subtitle="Arrives instantly in each recipient's notifications, on the web and in the app." />
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field label="Title" required hint={`${title.length}/${TITLE_MAX}`}>
              <Input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Free delivery all weekend 🎉" />
            </Field>
            <Field label="Message" required hint={`${body.length}/${BODY_MAX}`}>
              <Textarea rows={4} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} placeholder="Tell people what's new and what to do next." />
            </Field>
            <Field label="Audience">
              <RadioCards
                columns={2}
                value={target}
                onChange={setTarget}
                options={(Object.keys(AUDIENCE) as BroadcastTarget[]).map((k) => ({
                  value: k,
                  label: AUDIENCE[k].label,
                  description: AUDIENCE[k].description,
                  icon: k === 'customers' ? <Users className="h-5 w-5" /> : k === 'vendors' ? <StoreIcon className="h-5 w-5" /> : k === 'drivers' ? <Bike className="h-5 w-5" /> : <UsersRound className="h-5 w-5" />,
                }))}
              />
            </Field>
            <Field label="Zone" hint={target === 'customers' || target === 'all' ? 'Customers are matched by their saved addresses in the zone.' : 'Leave empty to reach every zone.'}>
              <ZoneSelect value={zoneId} onChange={setZoneId} allLabel="All zones" />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" leftIcon={<Send className="h-4 w-4" />} loading={send.isPending} disabled={!titleOk || !bodyOk}>
                Send notification
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Preview" subtitle="Roughly how recipients will see it" />
            <div className="rounded-3xl bg-linear-to-br from-slate-800 to-slate-900 p-4">
              <div className="rounded-2xl bg-white/95 p-3.5 shadow-lift backdrop-blur">
                <div className="flex items-center gap-2">
                  {settings.logo ? (
                    <img src={assetUrl(settings.logo)} alt="" className="h-5 w-5 rounded-md object-cover" />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brand-600 text-white">
                      <Bell className="h-3 w-3" />
                    </span>
                  )}
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{settings.businessName}</span>
                  <span className="ml-auto text-[11px] text-slate-400">now</span>
                </div>
                <p className="mt-2 break-words text-sm font-bold text-ink">{title.trim() || 'Your title'}</p>
                <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-sm text-slate-600">{body.trim() || 'Your message will appear here.'}</p>
              </div>
            </div>
          </Card>

          <Card padded={false}>
            <div className="px-5 pt-5">
              <CardHeader title="Sent" subtitle="The 50 most recent notifications" />
            </div>
            {history.isLoading ? (
              <div className="space-y-3 px-5 pb-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : history.isError ? (
              <ErrorState error={history.error} onRetry={() => history.refetch()} />
            ) : !history.data?.length ? (
              <EmptyState icon={<Megaphone />} title="Nothing sent yet" description="Notifications you send are listed here." className="py-10" />
            ) : (
              <ul className="max-h-[560px] divide-y divide-line overflow-y-auto border-t border-line">
                {history.data.map((b) => (
                  <li key={b.id} className="px-5 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 text-sm font-semibold text-ink">{b.title}</p>
                      <span className="shrink-0 text-xs text-muted" title={dateTime(b.createdAt)}>
                        {timeAgo(b.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{b.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone={AUDIENCE[b.target]?.tone || 'gray'}>{AUDIENCE[b.target]?.short || b.target}</Badge>
                      {b.zoneId && <Badge>{zoneName(b.zoneId) || `Zone #${b.zoneId}`}</Badge>}
                      <span>
                        {num(b.recipients)} {b.recipients === 1 ? 'recipient' : 'recipients'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
