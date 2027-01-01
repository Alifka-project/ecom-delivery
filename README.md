# Martly

A multi-vendor, multi-module delivery platform: **Grocery, Food, Pharmacy, Shop and Parcel** in one app, with four portals:

| Portal | URL (dev) | Who uses it |
| --- | --- | --- |
| Storefront | http://localhost:5173 | Customers: browse, order, pay, track the rider live, send parcels |
| Seller center | http://localhost:5173/vendor | Store owners: orders, menu/catalog, coupons, payouts |
| Rider app | http://localhost:5173/driver | Delivery partners: go online, accept, pick up, deliver, earnings |
| Admin panel | http://localhost:5173/admin | The platform: approvals, zones, fees, reports, settings |

The web app is responsive down to phone width and is set up to ship as an **Android app with Capacitor** (see [Android app](#android-app)).

---

## Quick start

Requirements: **Node.js 20 or newer** (tested on Node 24) and npm.

```bash
npm run setup
```

That one command creates `server/.env` and `web/.env` from the examples (with a freshly generated JWT secret), installs packages, creates the SQLite database and fills it with demo data. Then:

```bash
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:4000 and Vite forwards `/api`, `/uploads` and `/socket.io` to it.

Opening `/vendor`, `/driver` or `/admin` while signed out takes you to that portal's sign-in page.

> **Watching several portals at once:** a browser keeps one sign-in per site, so use separate browser profiles or private windows, or different host names for the same dev server, for example `localhost:5173` (customer), `127.0.0.1:5173` (rider), `seller.localhost:5173` (seller) and `admin.localhost:5173` (admin). Each one keeps its own sign-in.

### Database commands

| Command | What it does |
| --- | --- |
| `npm run db:setup` | First-time setup: creates the database and adds the demo data. Never touches a database that already has data. |
| `npm run db:reset` | **Wipes everything** and reseeds fresh demo data. |
| `npm run typecheck` | TypeScript check of both workspaces. |

---

## Demo accounts

Sign in with the e-mail address (the phone number works too). Every demo account uses the password **`password123`**, except the admin, which uses **`admin123`**.

| Role | Login | What to look at |
| --- | --- | --- |
| Customer | `customer@martly.app` | Sarah Johnson: Home and Office addresses, order history, wallet, a live order |
| Customer | `michael@example.com`, `aisha@example.com` | Manhattan customers |
| Customer | `david@example.com`, `emma@example.com` | Brooklyn customers |
| Seller | `vendor@martly.app` | Bella Napoli Pizzeria (Food) |
| Seller | `freshfields@martly.app` | FreshFields Market (Grocery) |
| Seller | `carewell@martly.app` | CareWell Pharmacy (Pharmacy) |
| Seller | `techhub@martly.app` | TechHub Electronics (Shop) |
| Seller, awaiting approval | `newstore@martly.app` | Urban Greens Salad Bar: approve it in Admin → Stores |
| Rider | `rider@martly.app` | James Carter, Manhattan |
| Rider | `priya.rider@martly.app` | Priya Patel, Brooklyn |
| Rider, awaiting approval | `newrider@martly.app` | Tom Baker: approve him in Admin → Riders |
| Admin | `admin@martly.app` | Everything |

**Coupons to try:** `WELCOME20`, `SAVE5`, `FREEDEL`, `FRESH10` (grocery), `HEALTH5` (pharmacy), `TECH50` (shop), `PIZZA15` (Bella Napoli).

**Paying online in development:** with no Stripe keys set, "Pay online" opens a built-in sandbox payment page where you choose whether the payment succeeds, fails or is canceled. Nothing is charged.

**Password reset in development:** the reset code is shown on screen and printed in the API log, so no SMS or e-mail service is needed. See [Before going live](#before-going-live).

**A full delivery, end to end:** sign in as the customer and order from Bella Napoli with cash on delivery. As the seller, confirm it, then mark it ready for pickup. As the rider, go online and accept the request, pick it up, then deliver it with the 4-digit code the customer sees on their order page. The customer can follow the rider on the map the whole way.

---

## What's included

**Customer storefront**
- Five modules (Grocery, Food, Pharmacy, Shop, Parcel), each with its own home page, categories, stores and items. Car rental is intentionally not included.
- Delivery zones drawn by the admin. A location picker with address search, GPS and saved addresses. Stores, fees and offers follow the chosen location.
- Search, categories, store pages, items with variations and add-ons, flash sales (campaigns), banners, offers and coupons, favourites.
- A separate cart per module. Checkout offers delivery or takeaway, ordering now or scheduling for later, a rider tip, coupons and a prescription upload for pharmacy orders. Payment is by cash on delivery, wallet or online (sandbox or Stripe).
- Live order tracking: status timeline, the rider on a map, chat with the store, rider or support, and a delivery code that confirms the handover.
- Cancel, reorder, refund requests with a photo, and ratings for the store, the rider and each item.
- Parcels: pickup and drop-off points, parcel type, sender- or receiver-pays, live tracking.
- Wallet top-ups, loyalty points, referral codes, notifications.
- "Become a seller" and "Become a delivery partner" sign-ups, each approved by the admin.
- Help/FAQ, contact, about, terms, privacy and refund pages. The admin can edit all of them.

**Seller center**
- Dashboard, plus a live order queue: confirm → processing → ready for pickup, and takeaway completion with the customer's code.
- Items with variations, add-ons, stock and availability. Coupons, joining campaigns, replying to reviews.
- Wallet, earnings and withdrawal requests. Chat, store settings (hours, delivery/takeaway, scheduling, minimum order, logo and cover) and an open/closed switch.

**Rider app** (phone-first)
- Online/offline switch with live GPS sharing. Nearby requests, limited to a maximum number of orders at once.
- Accept → pick up → deliver with the customer's code. Parcels too, including cash taken at pickup.
- Navigation links, chat, earnings, cash in hand and deposits, withdrawals, profile.

**Admin panel**
- Dashboard and an all-orders list with filters and rider assignment. A live map of riders.
- Business modules, categories, items, parcel types, banners, campaigns, coupons, in-app push messages.
- Store and rider approvals, customers, support chat, refunds, withdrawals.
- Reports with CSV export. Delivery zones drawn on the map. Business settings: branding, fees, commissions, payment methods, pages and FAQ. Loyalty and referral settings.

---

## How it's built

```
server/   Express 5 API · Prisma (SQLite) · Socket.IO realtime · JWT auth · zod validation
  prisma/schema.prisma        data model
  prisma/seed.ts              demo marketplace (stores, items, orders, people)
  src/routes/                 customer, vendor, driver, admin and auth endpoints
  src/lib/orderFlow.ts        order state machine and money settlement
  src/lib/payments.ts         sandbox gateway + Stripe Checkout
  src/lib/realtime.ts         Socket.IO rooms (order tracking, chat, rider locations)
web/      React 19 · Vite 7 · Tailwind CSS 4 · TanStack Query · zustand · Leaflet · Capacitor
  src/pages/{customer,vendor,driver,admin}/   one folder per portal
  src/components/ui/                          design system
docs/frontend-guide.md        conventions for working on the web app
```

**Order states:** `awaiting_payment → pending → confirmed → processing → handover → picked_up → delivered`, plus `canceled`, `failed`, `refund_requested` and `refunded`. Parcels go `pending → confirmed` (a rider accepts) `→ picked_up → delivered`.

**Money:**
- The store earns the item total minus the platform commission, plus tax.
- The rider earns the delivery fee minus the delivery commission, plus the full tip.
- Cash collected by riders is tracked as *cash in hand* until they deposit it.

Currency, commission rates, fees, zones and branding are all admin settings. The demo uses US dollars and New York zones.

---

## Android app

The web build is wrapped with [Capacitor](https://capacitorjs.com). You need Android Studio.

1. **Point the app at your API.** Create `web/.env.production` containing `VITE_API_URL=https://api.yourdomain.com`.
   - Use **HTTPS**: the app runs on `https://localhost` inside Android, so a plain `http://` API is blocked.
   - For testing on a phone before you deploy, an HTTPS tunnel to your computer works, for example `cloudflared tunnel --url http://localhost:4000`.
2. **First time only:** run `npx cap add android` inside `web/`. This creates `web/android/`, which git ignores.
3. **Add permissions.** In `web/android/app/src/main/AndroidManifest.xml`, add `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`. The location picker and the rider app need them.
4. **Build and open:** `npm run android:sync -w web` builds and copies the web app, then `npm run android:open -w web` opens Android Studio. Run it from there or build an APK/AAB.

Run `npm run android:sync -w web` again after every web change.

**Not included yet:**
- Native push notifications (Firebase). The app has in-app notifications and live updates while it is open.
- Background location for riders. Android pauses the web view in the background, so a production rider app should add a background-geolocation plugin.

---

## Before going live

- **Secrets:** set a random `JWT_SECRET` of 32+ characters in `server/.env`. In production the server refuses to start with a short one or with the placeholder from `.env.example`.
- **Demo data:** the seed creates accounts with publicly known passwords (listed above). Don't seed a live database, or change every demo password first. The product photos are placeholders from DummyJSON (see `server/prisma/seed-assets/README.md`), so replace them with your own catalog.
- **Password reset:** connect an SMS or e-mail provider where the code is generated (`forgot-password` in `server/src/routes/auth.ts`).
  - Production hides the code on screen automatically. Never set `SHOW_DEV_OTP=true` on a live site.
- **Payments:** set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, then point a Stripe webhook at `https://<your-api>/api/payments/stripe/webhook`.
  - The Stripe path has not been tested with real keys yet. Run a few test-mode payments first.
- **Maps:**
  - The default OpenStreetMap tiles are for light use only. Set `VITE_MAP_TILE_URL` and `VITE_MAP_ATTRIBUTION` in `web/.env` with a provider key (MapTiler, Stadia, Mapbox …).
  - Address search uses the free public Photon service (`web/src/lib/geo.ts`). For real traffic, switch to a paid geocoder or host Photon yourself.
- **Database:**
  - SQLite is fine for a single server and demos.
  - For real traffic, switch Prisma to PostgreSQL: change `provider` in `schema.prisma` and `DATABASE_URL`.
- **Scaling out:** rate limits (sign-in, sign-up, codes, uploads) are kept in memory per server. Uploads are stored on local disk in `server/uploads`. If you run more than one server, move both to shared storage (for example Redis and S3).
- **Deploying:** `npm run build` builds the web app into `web/dist`, and `npm start` serves the API and the built site from one Node process. The API currently accepts requests from any origin. If you don't need that, restrict CORS in `server/src/index.ts` to your domains plus `https://localhost` for the Android app.

---

## Notes for this machine (iCloud Drive)

This project lives in `~/Desktop`, which iCloud Drive syncs. While it was being built, macOS ran low on disk space and offloaded some project files to iCloud. That's why:

- The database is in `server/prisma/data.nosync/`, and on this Mac `server/.env` sets `UPLOAD_DIR=uploads.nosync` so uploads go to `server/uploads.nosync/`. The `.nosync` suffix tells iCloud to leave those folders alone. Elsewhere, uploads go to `server/uploads/`.
- `.icloud-offloaded/` holds the original copies of files that were offloaded at that time. Once everything works for you, you can delete it.

Moving the project to a folder iCloud doesn't sync (for example `~/Developer`) and freeing some disk space will avoid this entirely.
