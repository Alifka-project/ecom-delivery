import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Gift, Mail, MessageCircle, PauseCircle, Send, Share2, ShoppingBag, UserPlus, Users, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { dateOnly, money, num } from '@/lib/format';
import { useSettings } from '@/hooks/useConfig';
import { copyText } from '@/hooks/useUtils';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { HeroDecor, IconBadge, useUid } from './helpers';

interface ReferralData {
  code: string;
  bonus: number;
  enabled: boolean;
  referrals: Array<{ id: number; name: string; createdAt: string; referralRewarded: boolean }>;
  totalEarned: number;
}

export default function ReferralPage() {
  const settings = useSettings();
  const uid = useUid();
  const q = useQuery({ queryKey: ['customer', 'referral', uid], queryFn: () => api.get<ReferralData>('/customer/referral') });
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const d = q.data;
  const enabled = settings.referralEnabled && (d?.enabled ?? true);
  const bonus = d?.bonus ?? settings.referralBonus;
  const link = d ? `${window.location.origin}/signup?ref=${encodeURIComponent(d.code)}` : '';
  const message = d ? `Join me on ${settings.businessName}! Sign up with my code ${d.code} and get everything you need delivered: ${link}` : '';

  const copy = async (what: 'code' | 'link') => {
    if (!d) return;
    const ok = await copyText(what === 'code' ? d.code : link);
    if (!ok) return toast.error("Couldn't copy — select the text and copy it manually");
    setCopied(what);
    toast.success(what === 'code' ? 'Referral code copied' : 'Invite link copied');
    setTimeout(() => setCopied((c) => (c === what ? null : c)), 2000);
  };

  const share = async () => {
    if (!d) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Join ${settings.businessName}`, text: message, url: link });
      } catch (e) {
        if ((e as DOMException)?.name !== 'AbortError') void copy('link');
      }
    } else {
      void copy('link');
    }
  };

  const rewarded = d?.referrals.filter((r) => r.referralRewarded).length ?? 0;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Refer & earn</h1>
        <p className="mt-1 text-sm text-muted">Invite friends and get wallet credit when they place their first order.</p>
      </div>

      {q.isError && !d ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : !enabled ? (
        <Card>
          <EmptyState
            icon={<PauseCircle />}
            title="The referral program is paused"
            description="Inviting friends isn't rewarded right now. Bonuses you've already earned stay in your wallet."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-6 text-white shadow-lift sm:p-8">
            <HeroDecor />
            <div className="relative grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  <Gift className="h-3.5 w-3.5" /> Refer & earn
                </span>
                <h2 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">Give your friends a reason to join — earn {money(bonus)} each</h2>
                <p className="mt-2 max-w-lg text-sm text-white/80">
                  Share your code. When a friend signs up with it and their first order is delivered, {money(bonus)} lands in your wallet.
                </p>
              </div>
              <div className="w-full rounded-2xl bg-white p-4 text-ink shadow-soft md:w-72">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your code</p>
                {d ? (
                  <button
                    type="button"
                    onClick={() => copy('code')}
                    className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl border-2 border-dashed border-brand-300 bg-brand-50 px-4 py-3 transition hover:bg-brand-100"
                    aria-label="Copy referral code"
                  >
                    <span className="truncate font-mono text-xl font-extrabold tracking-[0.18em] text-brand-800">{d.code}</span>
                    {copied === 'code' ? <Check className="h-5 w-5 shrink-0 text-brand-700" /> : <Copy className="h-5 w-5 shrink-0 text-brand-700" />}
                  </button>
                ) : (
                  <Skeleton className="mt-2 h-14" />
                )}
                <Button full className="mt-3" onClick={share} disabled={!d} leftIcon={<Share2 className="h-4 w-4" />}>
                  Share invite
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <Card className="xl:col-span-3">
              <CardHeader title="Your invite link" subtitle="Friends who open it land on sign-up with your code already filled in." />
              <div className="flex gap-2">
                <div className="flex h-11 min-w-0 flex-1 items-center rounded-xl border border-line bg-slate-50 px-3.5 text-sm text-slate-600">
                  {d ? <span className="truncate">{link}</span> : <Skeleton className="h-3.5 w-3/4" />}
                </div>
                <Button variant="outline" onClick={() => copy('link')} disabled={!d} leftIcon={copied === 'link' ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4" />}>
                  {copied === 'link' ? 'Copied' : 'Copy'}
                </Button>
              </div>
              {d && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  <a href={`sms:?&body=${encodeURIComponent(message)}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-sky-300 hover:text-sky-700">
                    <Send className="h-4 w-4" /> SMS
                  </a>
                  <a
                    href={`mailto:?subject=${encodeURIComponent(`Join me on ${settings.businessName}`)}&body=${encodeURIComponent(message)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                  >
                    <Mail className="h-4 w-4" /> Email
                  </a>
                </div>
              )}
            </Card>

            <Card className="xl:col-span-2">
              <CardHeader title="How it works" />
              <ol className="space-y-3.5">
                {[
                  { icon: <Share2 />, tone: 'blue' as const, title: 'Share your code', text: 'Send your link or code to friends and family.' },
                  { icon: <ShoppingBag />, tone: 'orange' as const, title: 'They order', text: 'Your friend signs up with your code and places their first order.' },
                  { icon: <Wallet />, tone: 'green' as const, title: `You get ${money(bonus)}`, text: 'The bonus is added to your wallet once that order is delivered.' },
                ].map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="relative">
                      <IconBadge tone={s.tone} size="sm">
                        {s.icon}
                      </IconBadge>
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-white ring-2 ring-white">{i + 1}</span>
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{s.title}</p>
                      <p className="text-xs leading-relaxed text-muted">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>

          <Card padded={false}>
            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              {[
                { label: 'Friends joined', value: d ? num(d.referrals.length) : null },
                { label: 'First orders', value: d ? num(rewarded) : null },
                { label: 'You earned', value: d ? money(d.totalEarned) : null },
              ].map((s) => (
                <div key={s.label} className="min-w-0 px-3 py-4 text-center sm:px-5">
                  {s.value === null ? <Skeleton className="mx-auto h-6 w-12" /> : <p className="truncate text-lg font-bold text-ink sm:text-xl">{s.value}</p>}
                  <p className="mt-0.5 truncate text-[11px] font-medium text-muted sm:text-xs">{s.label}</p>
                </div>
              ))}
            </div>
            <div className="p-5">
              <h3 className="mb-3 text-base font-bold text-ink">Friends you invited</h3>
              {q.isLoading ? (
                <div className="space-y-3">
                  {[0, 1].map((i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <Skeleton className="h-4 w-40" />
                    </div>
                  ))}
                </div>
              ) : !d?.referrals.length ? (
                <EmptyState
                  icon={<Users />}
                  title="No friends yet"
                  description="Friends who sign up with your code will appear here."
                  className="py-8"
                  action={
                    <Button variant="soft" size="sm" onClick={share} leftIcon={<UserPlus className="h-4 w-4" />}>
                      Invite a friend
                    </Button>
                  }
                />
              ) : (
                <ul className="-my-1 divide-y divide-line">
                  {d.referrals.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 py-3">
                      <Avatar name={r.name} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{r.name}</p>
                        <p className="text-xs text-muted">Joined {dateOnly(r.createdAt)}</p>
                      </div>
                      {r.referralRewarded ? (
                        <Badge tone="green">Bonus earned</Badge>
                      ) : (
                        <Badge tone="amber">Awaiting first order</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
