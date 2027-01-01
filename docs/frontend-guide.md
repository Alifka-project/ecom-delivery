# Frontend guide (web/)

React 19 + Vite 7 + Tailwind CSS v4 + TypeScript. The same build ships as a website and, via Capacitor, as an Android app — so every screen must work at phone width (360–430 px) with no horizontal page scroll.

## Project layout

```
web/src/
  main.tsx, router.tsx            app entry, top-level router (customer + vendor + driver + admin route trees)
  lib/        api.ts (fetch client), types.ts (API types), format.ts (money/dates/status labels), socket.ts (realtime),
              geo.ts (geocoding/routing), queryClient.ts, cn.ts
  store/      auth.ts (session), cart.ts (per-module carts), geo.ts (delivery location) — zustand, persisted
  hooks/      useConfig.tsx (app config/settings/modules), useSession.ts, useUtils.ts (useDebounce, useNow, copyText…)
  components/ ui/ (design system — import from '@/components/ui'), map/ (Leaflet), common/ (Logo, NotificationBell, ChatPanel, OrderTimeline, RealtimeBridge)
  layouts/    DashboardLayout.tsx (sidebar dashboards), MobileAppLayout.tsx (app shell with bottom tabs)
  routes/     guards.tsx (RequireAuth/RequireVendor/RequireDriver/RequireAdmin), RootLayout.tsx
  pages/      customer/  vendor/  driver/  admin/   (each portal exports its route tree from routes.tsx)
```

Path alias: `@/` → `web/src/`. Main libraries (check here before adding a new dependency): react-router-dom 7, @tanstack/react-query 5, zustand 5, leaflet + react-leaflet 5, recharts 3, lucide-react, sonner, dayjs, clsx, socket.io-client.

## Talking to the API

```ts
import { api, assetUrl, errorMessage, apiUrl } from '@/lib/api';
const data = await api.get<Paged<Order>>('/vendor/orders', { status: 'pending', page: 1 }); // query params object
await api.post('/vendor/orders/12/status', { status: 'confirmed' });
api.put / api.patch / api.del;  const { url } = await api.upload(file);   // → "/uploads/2026-11/x.jpg"
<img src={assetUrl(item.image)} />   // ALWAYS wrap stored image paths with assetUrl (needed for the Android build)
```

- Errors throw `ApiError` (`message`, `status`, `code`). Show them with `toast.error(errorMessage(e))` (`import { toast } from 'sonner'`).
- Paged list responses are `{ data, total, page, limit, pages }` (`Paged<T>` in `lib/types.ts`).
- Server code is the source of truth for request/response shapes: `server/src/routes/*.ts`, `server/src/routes/admin/*.ts`, serializers in `server/src/lib/serialize.ts`, business rules in `server/src/lib/orderFlow.ts` and `server/src/lib/pricing.ts`. Read the route you are calling before building its screen.
- The API runs at http://localhost:4000/api during development (Vite proxies `/api`, `/uploads`, `/socket.io`). You can `curl` GET endpoints with a token from `POST /api/auth/login {"login": "<email or phone>", "password": "..."}` to inspect real data. Demo accounts are listed in the README (admin `admin@martly.app` / `admin123`; everyone else uses `password123`: seller `vendor@martly.app`, rider `rider@martly.app`, customer `customer@martly.app`). If you change or delete demo data while experimenting, `npm run db:reset` brings it back.

### React Query conventions

- `useQuery({ queryKey: [...], queryFn: () => api.get(...) })`, mutations with `useMutation` + `queryClient.invalidateQueries`.
- **Key convention (important for realtime refresh):** order data must have the segment `'orders'` or `'order'` somewhere in its key, dashboards `'dashboard'`, wallets `'wallet'`. Example keys: `['vendor', 'orders', status, page]`, `['vendor', 'order', id]`, `['driver', 'orders', 'available']`, `['admin', 'dashboard', days]`. `RealtimeBridge` invalidates all of these automatically on `order:update`, `order:new`, `order:available`, `order:taken`, so lists update live without polling.
- Prefix keys with the portal (`'vendor'`, `'driver'`, `'admin'`) to avoid collisions.

## Realtime

`RealtimeBridge` (already mounted) connects Socket.IO with the auth token, shows toasts for `notification` events, plays a chime on `order:new` / `order:available`, and invalidates order queries. For screen-specific behaviour:

```ts
import { useSocketEvent, useOrderRoom, emitDriverLocation } from '@/lib/socket';
useOrderRoom(order.id);                                   // join the order's room (status + live rider location)
useSocketEvent<{ deliveryManId: number; lat: number; lng: number; orderId: number }>('driver:location', (p) => …);
emitDriverLocation(lat, lng);                             // rider app: stream GPS (server stores it at most every 2 s)
```

Server events: `notification`, `order:new` (store room), `order:update` `{id, code, status, paymentStatus, deliveryManId, updatedAt}`, `order:available` / `order:taken` (zone riders), `driver:location`, `chat:message`, `chat:typing`.

## Config, settings, formatting

```ts
const { settings, modules, zones, parcelCategories, gateway } = useAppConfig(); // from '@/hooks/useConfig'
money(12.5) → "$12.50" (admin currency settings)   moneyCompact, num, km, minutesRange, timeAgo, dateTime, dateOnly, timeOnly
statusLabel('picked_up') → "On the way"; <StatusBadge status={o.status} />; paymentLabel('cod'); VEHICLE_LABEL; WALLET_TX_LABEL
```

Session: `const { user, store, deliveryMan, token, setSession, logout } = useAuth()` (`@/store/auth`). After changing the profile/store call `reloadSession()` from `@/hooks/useSession`.

## Design system (`@/components/ui`)

Light, clean, professional. White cards on a light gray canvas, emerald brand colour, generous spacing, rounded corners.

- Colour tokens: `brand-50…900` (emerald, primary), `ink` (text), `muted` (secondary text), `line` (borders), `canvas` (page bg). Status colours via `Badge tone="green|amber|red|blue|violet|sky|orange|gray"`.
- Surfaces: `<Card>` (rounded-2xl, border-line, shadow-soft, p-5), `<CardHeader title subtitle action>`, `<PageHeader title subtitle actions back>` at the top of every dashboard page.
- Buttons: `<Button variant="primary|secondary|outline|ghost|soft|danger|danger-soft|white|link" size="xs|sm|md|lg|icon|icon-sm" loading leftIcon full>`; `<LinkButton to=…>`; `buttonClass(...)` for anchors.
- Forms: `<Field label hint error required><Input icon suffix/></Field>`, `Textarea`, `Select options={[{value,label}]} placeholder`, `Checkbox`, `Switch`, `RadioCards` (big selectable cards), `SearchInput`, `ImageUpload` (uploads and returns the path).
- Data: `DataTable columns={[{key, header, render, align}]} rows rowKey loading onRowClick empty`, `Pagination`, `StatCard label value icon tone hint`, `KeyValue rows={[[k, v]]}`, `Tabs items={[{value,label,count}]}`, `SegmentedControl`, `Chip`, `ProgressBar`, `Countdown`, `Stars`, `RatingPill`, `RatingInput`, `Price`, `QuantityStepper`, `Avatar`, `Img`.
- Feedback: `Skeleton`, `Spinner`, `PageLoader`, `EmptyState icon title description action`, `ErrorState error onRetry`, `toast.success/error`.
- Overlays: `<Modal open onClose title description footer size>`, `<Drawer>`, `Dropdown` + `MenuItem`, and imperative dialogs:
  `if (await confirm({ title: 'Delete item?', message: '…', tone: 'danger', confirmText: 'Delete' }))` and
  `const reason = await prompt({ title: 'Reject store', options: ['Incomplete documents', 'Other'], required: true })` (returns `null` if cancelled).
- Icons: `lucide-react`, `h-4 w-4` inline / `h-5 w-5` in buttons.
- Charts: `recharts` (`ResponsiveContainer`, `AreaChart`/`BarChart`), brand colour `#059669`, light grid `#eef2f5`, tooltips formatted with `money()`.
- Maps: `MapView center zoom className` (+ react-leaflet children like `Marker`, `Polyline`, `Polygon`), `mapIcons.store()/home()/rider()/dot()/vertex()`, `FitBounds points`, `InvalidateSize` (maps inside modals), `ZonePolygons`, `LocationPicker value onChange` (search + GPS + zone check), `TrackingMap from to rider`. Leaflet panes use z-index ≥ 400, so overlays use `z-[1000]`+ (Modal/Drawer already do).
- Shared widgets: `NotificationBell`, `ChatPanel initialId` + `useStartChat(chatPagePath)({ storeId | deliveryManId | userId | support: true })`, `OrderTimeline order`, `playChime()`.

Layout rules: dashboard pages render inside `DashboardLayout` (sidebar + top bar already handle padding — pages start with `<PageHeader>`). Use responsive grids that always start from `grid-cols-1` (`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4`); without that base column, one long word or `truncate`d line can make the page wider than a phone screen. Use `min-w-0` + `truncate` on flex children, and `DataTable` for tables (it scrolls horizontally inside its card on phones). Every list needs loading (Skeleton), empty (EmptyState) and error (ErrorState) states. Destructive actions always confirm. Keep copy short, friendly and specific.

Tab titles: leaf pages call `useDocumentTitle('Checkout')` (`@/hooks/useDocumentTitle`), which shows "Checkout · Martly" and restores the default title on leave. The seller center, admin panel, rider app and account area set titles from their navigation automatically, so pages inside them don't need to.
