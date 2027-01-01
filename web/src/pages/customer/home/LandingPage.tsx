import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Bike, CalendarClock, Clock, CreditCard, Gift, MapPin, Navigation, ShieldCheck, Sparkles, Store as StoreIcon, TrendingUp } from 'lucide-react';
import { api, assetUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, num } from '@/lib/format';
import type { LandingFeed, Module } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { useAuth } from '@/store/auth';
import { useGeo, useGeoParams } from '@/store/geo';
import { useUI } from '@/store/ui';
import { Button, LinkButton, Skeleton } from '@/components/ui';
import { BannerCarousel, SectionHeader, shortAddress, StoreCarousel } from '@/components/shop';

function Hero({ feed }: { feed?: LandingFeed }) {
  const settings = useSettings();
  const location = useGeo((s) => s.location);
  const openLocation = useUI((s) => s.openLocation);
  const firstModule = feed?.modules.find((m) => m.type !== 'parcel');
  return (
    <section className="relative overflow-hidden border-b border-line bg-white">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full bg-brand-100/60 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -left-32 h-[420px] w-[420px] rounded-full bg-amber-100/50 blur-3xl" />
      <div className="page-container relative grid grid-cols-1 items-center gap-10 py-10 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
            <Sparkles className="h-3.5 w-3.5" /> Groceries · Food · Pharmacy · Shopping · Parcels
          </span>
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
            Everything you need, <span className="bg-gradient-to-r from-brand-600 to-emerald-400 bg-clip-text text-transparent">delivered in minutes</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Shop local stores, restaurants and pharmacies on {settings.businessName}. Pay your way, track your rider live and get it at your door.
          </p>

          <div className="mt-7 max-w-xl rounded-2xl border border-line bg-white p-2 shadow-lift">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button onClick={openLocation} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50">
                <MapPin className="h-5 w-5 shrink-0 text-brand-600" />
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">Delivery location</span>
                  <span className={cn('block truncate text-sm font-semibold', location ? 'text-ink' : 'text-slate-400')}>
                    {location ? shortAddress(location.address) : 'Enter your address or use GPS'}
                  </span>
                </span>
              </button>
              {location && firstModule ? (
                <LinkButton to={`/m/${firstModule.slug}`} size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Explore stores
                </LinkButton>
              ) : (
                <Button size="lg" onClick={openLocation} leftIcon={<Navigation className="h-4 w-4" />}>
                  Find stores near me
                </Button>
              )}
            </div>
          </div>
          {location && !location.zoneId && (
            <p className="mt-3 text-sm font-medium text-amber-700">We don't deliver to this address yet — try another location inside our service area.</p>
          )}

          <dl className="mt-8 grid max-w-md grid-cols-3 gap-4">
            {[
              { label: 'Happy customers', value: feed ? `${num(feed.stats.customers)}+` : '—' },
              { label: 'Partner stores', value: feed ? num(feed.stats.stores) : '—' },
              { label: 'Orders delivered', value: feed ? `${num(feed.stats.orders)}+` : '—' },
            ].map((s) => (
              <div key={s.label}>
                <dt className="text-xs text-muted">{s.label}</dt>
                <dd className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* visual */}
        <div className="relative mx-auto hidden w-full max-w-[520px] sm:block">
          <div className="grid grid-cols-3 gap-3 rounded-[2rem] bg-gradient-to-br from-brand-600 to-brand-800 p-5 shadow-2xl shadow-brand-900/25">
            {(feed?.modules ?? []).slice(0, 5).map((m, i) => (
              <Link
                key={m.id}
                to={m.type === 'parcel' ? '/parcel' : `/m/${m.slug}`}
                className={cn(
                  'group flex flex-col items-center justify-center gap-2 rounded-2xl bg-white/95 p-4 text-center shadow-lg transition hover:-translate-y-1',
                  i === 0 && 'col-span-2 row-span-2',
                )}
              >
                {m.thumbnail ? (
                  <img src={assetUrl(m.thumbnail)} alt="" className={cn('transition group-hover:scale-105', i === 0 ? 'h-36 w-36' : 'h-14 w-14')} />
                ) : (
                  <span className={i === 0 ? 'text-7xl' : 'text-4xl'}>{m.icon}</span>
                )}
                <span className={cn('font-bold text-ink', i === 0 ? 'text-lg' : 'text-xs')}>{m.name}</span>
              </Link>
            ))}
            {!feed && Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className={cn('h-28 bg-white/30', i === 0 && 'col-span-2 row-span-2 h-full')} />)}
            <div className="flex flex-col items-center justify-center rounded-2xl bg-white/10 p-3 text-center text-white">
              <Clock className="h-6 w-6" />
              <span className="mt-1 text-xs font-semibold">Fast delivery</span>
            </div>
          </div>
          <div className="absolute -left-6 top-10 flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 shadow-lift">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Bike className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-xs text-muted">Your rider</span>
              <span className="block text-sm font-bold">Arriving in 12 min</span>
            </span>
          </div>
          <div className="absolute -bottom-5 right-6 flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 shadow-lift">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-xs text-muted">Secure checkout</span>
              <span className="block text-sm font-bold">Cash · Wallet · Card</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function ModuleCard({ m }: { m: Module }) {
  return (
    <Link
      to={m.type === 'parcel' ? '/parcel' : `/m/${m.slug}`}
      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-line bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift sm:flex-col sm:items-start sm:p-5"
    >
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: m.color }} />
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl sm:h-20 sm:w-20" style={{ backgroundColor: `${m.color}14` }}>
        {m.thumbnail ? <img src={assetUrl(m.thumbnail)} alt="" className="h-12 w-12 transition group-hover:scale-110 sm:h-16 sm:w-16" /> : <span className="text-4xl">{m.icon}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-base font-bold text-ink">
          {m.name}
          <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
        </span>
        <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{m.description}</span>
        <span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
          {m.type === 'parcel' ? 'City-wide pickup' : `${m.storeCount ?? 0} ${m.storeCount === 1 ? 'store' : 'stores'} nearby`}
        </span>
      </span>
    </Link>
  );
}

const STEPS = [
  { icon: <MapPin className="h-5 w-5" />, title: 'Set your location', text: 'We show stores, restaurants and pharmacies that deliver to you.' },
  { icon: <StoreIcon className="h-5 w-5" />, title: 'Pick what you love', text: 'Browse menus and shelves, apply coupons and choose how to pay.' },
  { icon: <Bike className="h-5 w-5" />, title: 'Track it to your door', text: 'Follow your rider live on the map and share the delivery code on arrival.' },
];

export default function LandingPage() {
  const settings = useSettings();
  const user = useAuth((s) => s.user);
  const setCurrentModule = useUI((s) => s.setCurrentModule);
  const geo = useGeoParams();
  const q = useQuery({ queryKey: ['landing', geo.zoneId ?? null, geo.lat ?? null], queryFn: () => api.get<LandingFeed>('/landing', geo) });
  useEffect(() => setCurrentModule(null), [setCurrentModule]);
  const features = [
    { icon: <Navigation className="h-5 w-5" />, title: 'Live order tracking', text: 'See every step — from the store kitchen to your rider’s live position.' },
    { icon: <CreditCard className="h-5 w-5" />, title: 'Flexible payments', text: 'Cash on delivery, your wallet balance, or a card — whatever suits you.' },
    { icon: <CalendarClock className="h-5 w-5" />, title: 'Schedule for later', text: 'Plan dinner or the weekly shop ahead and get it right on time.' },
    {
      icon: <Gift className="h-5 w-5" />,
      title: 'Rewards that add up',
      text: settings.referralEnabled ? `Earn loyalty points on every order and get ${money(settings.referralBonus)} for each friend you refer.` : 'Earn loyalty points on every order and turn them into wallet credit.',
    },
  ];

  return (
    <div>
      <Hero feed={q.data} />

      <div className="page-container space-y-14 py-10 sm:py-14">
        <section>
          <SectionHeader title="What would you like today?" subtitle="One app for all your everyday deliveries" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {q.data ? q.data.modules.map((m) => <ModuleCard key={m.id} m={m} />) : Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24 sm:h-56" />)}
          </div>
        </section>

        {!!q.data?.banners.length && <BannerCarousel banners={q.data.banners} />}

        {!!q.data?.featuredStores.length && (
          <section>
            <SectionHeader title="Featured stores" subtitle={`Hand-picked favourites on ${settings.businessName}`} icon={<TrendingUp className="h-5 w-5 text-brand-600" />} />
            <StoreCarousel stores={q.data.featuredStores} />
          </section>
        )}

        <section className="rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-10">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">How {settings.businessName} works</h2>
            <p className="mt-2 text-muted">Three simple steps between you and your order.</p>
          </div>
          <ol className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl bg-canvas p-5">
                <span className="absolute right-4 top-4 text-4xl font-extrabold text-slate-200">{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md shadow-brand-700/25">{s.icon}</span>
                <h3 className="mt-4 font-bold text-ink">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-line bg-white p-5 shadow-soft">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">{f.icon}</span>
              <h3 className="mt-3 font-bold text-ink">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 p-7 text-white shadow-lift sm:p-9">
            <StoreIcon className="absolute -bottom-6 -right-6 h-40 w-40 text-white/10" />
            <p className="text-xs font-bold uppercase tracking-wider text-white/70">For businesses</p>
            <h3 className="mt-2 text-2xl font-extrabold">Grow your store with {settings.businessName}</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/80">Reach new customers, manage orders and menus in a powerful seller center, and get paid out to your bank.</p>
            <LinkButton to="/join/seller" variant="white" className="mt-6" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Become a seller
            </LinkButton>
          </div>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-rose-500 p-7 text-white shadow-lift sm:p-9">
            <Bike className="absolute -bottom-6 -right-6 h-40 w-40 text-white/10" />
            <p className="text-xs font-bold uppercase tracking-wider text-white/70">For riders</p>
            <h3 className="mt-2 text-2xl font-extrabold">Earn on your own schedule</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/80">Go online whenever you like, accept nearby deliveries and keep 100% of your tips.</p>
            <LinkButton to="/join/driver" variant="white" className="mt-6" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Become a delivery partner
            </LinkButton>
          </div>
        </section>

        {!user && (
          <section className="flex flex-col items-center justify-between gap-5 rounded-3xl border border-brand-200 bg-brand-50 p-7 text-center sm:flex-row sm:text-left">
            <div>
              <h3 className="text-xl font-extrabold text-brand-900">New here? Create a free account</h3>
              <p className="mt-1 text-sm text-brand-800/80">Save addresses, track orders live, collect loyalty points and unlock welcome offers.</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <LinkButton to="/signup">Sign up</LinkButton>
              <LinkButton to="/login" variant="outline">
                Sign in
              </LinkButton>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
