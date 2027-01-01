import { prisma } from '../db.js';

export const DEFAULT_SETTINGS = {
  businessName: 'Martly',
  businessTagline: 'Everything you need, delivered.',
  businessEmail: 'support@martly.app',
  businessPhone: '+1 (555) 010-2030',
  businessAddress: '350 5th Ave, New York, NY 10118',
  logo: '' as string,
  currencySymbol: '$',
  currencyCode: 'USD',
  currencyPosition: 'left' as 'left' | 'right',
  currencyDecimals: 2,
  defaultCommission: 10, // % of order amount kept by the platform
  deliveryCommission: 20, // % of delivery fee kept by the platform (rest goes to the rider)
  taxRate: 5, // % VAT/tax applied on order amount
  serviceFee: 0, // flat platform fee per order
  freeDeliveryOver: 50, // 0 = disabled
  codEnabled: true,
  walletEnabled: true,
  digitalPaymentEnabled: true,
  tipsEnabled: true,
  orderConfirmationModel: 'store' as 'store' | 'deliveryman',
  scheduleOrderEnabled: true,
  deliveryVerification: true, // rider must enter customer OTP
  dmMaxActiveOrders: 3,
  autoCancelUnpaidMinutes: 30,
  loyaltyEnabled: true,
  loyaltyPointsPerCurrency: 1, // points earned per 1 currency unit spent
  loyaltyExchangeRate: 100, // points needed for 1 currency unit
  loyaltyMinConvert: 100,
  referralEnabled: true,
  referralBonus: 5, // wallet credit to referrer when referee completes first order
  walletTopupEnabled: true,
  minTopup: 5,
  maxTopup: 1000,
  parcelPerKmCharge: 1.2,
  parcelMinCharge: 3,
  refundEnabled: true,
  refundDays: 7,
  maintenanceMode: false,
  appStoreUrl: '#',
  playStoreUrl: '#',
  socialFacebook: '#',
  socialInstagram: '#',
  socialX: '#',
  cancellationReasons: [
    'Ordered by mistake',
    'Delivery time is too long',
    'Want to change items',
    'Found a better price',
    'Other',
  ],
  storeCancellationReasons: ['Item out of stock', 'Store is too busy', 'Store closing soon', 'Other'],
  refundReasons: ['Item missing', 'Wrong item delivered', 'Damaged or spoiled item', 'Quality not as expected', 'Other'],
  pageAbout:
    "Martly brings your neighbourhood to your door. Groceries, restaurant meals, medicine, everyday shopping and parcels — ordered in one app and delivered by riders from your own area.\n\n## What we do\n- Grocery: fresh produce, pantry staples and household essentials from local markets.\n- Food: meals from the restaurants you love, cooked to order and delivered hot.\n- Pharmacy: medicines and personal care from licensed pharmacies.\n- Shop: electronics, fashion, home and gifts from independent stores.\n- Parcel: send a package across town with live tracking from pickup to drop-off.\n\n## How it works\nLocal stores sell on Martly and prepare your order. Independent delivery partners pick it up and bring it to you, and you can follow every step live on the map.\n\n## Our promise\n- Fair prices, shown upfront, with no surprises at checkout.\n- Real people on chat, phone and e-mail when you need help.\n- A fair deal for the stores and riders who make it all happen.",
  pageTerms:
    "These terms apply whenever you use Martly as a customer, seller or delivery partner. By creating an account or placing an order you agree to them.\n\n## Your account\n- Keep your sign-in details private. You are responsible for activity on your account.\n- Give accurate contact and delivery information so we can complete your orders.\n- We may suspend accounts that are used for fraud, abuse or harassment.\n\n## Orders and prices\n- Prices, delivery fees and taxes are shown before you confirm an order.\n- Stores may cancel an order when an item is unavailable; any payment is refunded to your wallet.\n- Scheduled orders are prepared for the time you choose, subject to store hours.\n\n## Payments\n- You can pay by cash on delivery, with your Martly wallet or by card, depending on your zone.\n- Wallet balance cannot be withdrawn as cash, but never expires.\n\n## Sellers\nSellers are responsible for the quality, safety and legality of the products they list, and for keeping prices and stock up to date.\n\n## Delivery partners\nDelivery partners are independent contractors. They choose when to work and must hold any licence their vehicle requires.\n\n## Changes\nWe may update these terms. We will let you know in the app before important changes take effect.",
  pagePrivacy:
    "Your privacy matters to us. This policy explains what we collect, why, and the choices you have.\n\n## What we collect\n- Account details: your name, phone number and e-mail address.\n- Delivery addresses and the location you choose on the map.\n- Orders, payments and messages you send through the app.\n\n## How we use it\n- To show stores that deliver to you and to complete your orders.\n- To let stores and your rider contact you about an order in progress.\n- To prevent fraud and keep the platform safe.\n\n## Location\nWe use your location to find nearby stores and to deliver your orders. While a rider is delivering to you, their live position is shared with you until the order is complete.\n\n## Sharing\nWe share only what is needed: your name, phone and address go to the store and rider handling your order. Card payments are processed by our payment provider; we never see or store your full card number. We never sell your personal data.\n\n## Your choices\nYou can update your profile and addresses at any time. To delete your account, contact support@martly.app.",
  pageRefund:
    "If something isn't right with your order, we'll make it right.\n\n## When you can ask for a refund\n- An item is missing or the wrong item was delivered.\n- An item arrived damaged, spoiled or past its date.\n- The order was cancelled after you paid.\n\n## How to request one\n1. Open My orders and select the order.\n2. Choose Request a refund, pick the reason and add a short note or photo.\n3. We review every request, usually within 24 hours.\n\nRequests must be made within the refund window shown on the order (7 days after delivery by default).\n\n## How refunds are paid\nApproved refunds are credited to your Martly wallet straight away, so you can use them on your next order. Orders cancelled before delivery are refunded automatically.\n\n## Questions\nChat with us from the app or e-mail support@martly.app.",
  faqs: [
    { q: "How do I track my order?", a: "Open My orders and select the order. You'll see each step as it happens, and once a rider picks it up you can follow them live on the map." },
    { q: "Which payment methods can I use?", a: "Cash on delivery, your Martly wallet and card payments. Availability can vary by zone and is shown at checkout." },
    { q: "Why can't I see any stores?", a: "Stores only appear when your delivery location is inside one of our service zones. Tap the location at the top of the page and choose another address." },
    { q: "Can I schedule an order for later?", a: "Yes. At checkout choose Schedule for later, then pick a day and time. The store starts preparing your order shortly before the time you choose." },
    { q: "Something is wrong with my order. What should I do?", a: "Open the order and choose Request a refund within the refund window. Pick what went wrong and add a photo if you can. Approved refunds go straight to your wallet." },
    { q: "How do I send a parcel?", a: "Choose Parcel in the menu, enter the pickup and drop-off addresses and the parcel type, and you'll see the price before you book. You can track the rider just like any other order." },
    { q: "How do loyalty points work?", a: "You earn points on every completed order. Convert them to wallet balance from Account → Loyalty points." },
    { q: "How can I sell on Martly?", a: "Choose Become a seller, fill in your store details and drop a pin on your location. Our team reviews every application, usually within 24 hours." },
    { q: "How do I become a delivery partner?", a: "Choose Deliver with us at the top of the page, pick your zone and vehicle and upload your ID. Once approved, sign in to the rider app and go online to start earning." },
  ],
};

export type Settings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof Settings;

let cache: Settings | null = null;

export async function getSettings(): Promise<Settings> {
  if (cache) return cache;
  const rows = await prisma.setting.findMany();
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      merged[row.key] = JSON.parse(row.value);
    } catch {
      /* ignore malformed */
    }
  }
  cache = merged as Settings;
  return cache;
}

export async function updateSettings(patch: Partial<Settings>) {
  const keys = Object.keys(patch).filter((k) => k in DEFAULT_SETTINGS) as SettingKey[];
  await prisma.$transaction(
    keys.map((key) =>
      prisma.setting.upsert({
        where: { key },
        create: { key, value: JSON.stringify(patch[key]) },
        update: { value: JSON.stringify(patch[key]) },
      }),
    ),
  );
  cache = null;
  return getSettings();
}

const PUBLIC_KEYS: SettingKey[] = [
  'businessName', 'businessTagline', 'businessEmail', 'businessPhone', 'businessAddress', 'logo',
  'currencySymbol', 'currencyCode', 'currencyPosition', 'currencyDecimals', 'taxRate', 'serviceFee',
  'freeDeliveryOver', 'codEnabled', 'walletEnabled', 'digitalPaymentEnabled', 'tipsEnabled',
  'scheduleOrderEnabled', 'deliveryVerification', 'loyaltyEnabled', 'loyaltyPointsPerCurrency',
  'loyaltyExchangeRate', 'loyaltyMinConvert', 'referralEnabled', 'referralBonus', 'walletTopupEnabled',
  'minTopup', 'maxTopup', 'parcelPerKmCharge', 'parcelMinCharge', 'refundEnabled', 'refundDays',
  'maintenanceMode', 'appStoreUrl', 'playStoreUrl', 'socialFacebook', 'socialInstagram', 'socialX',
  'cancellationReasons', 'storeCancellationReasons', 'refundReasons', 'faqs', 'orderConfirmationModel',
];

export async function getPublicSettings() {
  const s = await getSettings();
  return Object.fromEntries(PUBLIC_KEYS.map((k) => [k, s[k]]));
}

/** Formats an amount using the admin's currency settings, e.g. "$12.50". */
export function formatMoney(amount: number, s: Pick<Settings, 'currencySymbol' | 'currencyPosition' | 'currencyDecimals'>) {
  const n = (Math.round((amount + Number.EPSILON) * 100) / 100).toFixed(s.currencyDecimals ?? 2);
  return s.currencyPosition === 'right' ? `${n}${s.currencySymbol}` : `${s.currencySymbol}${n}`;
}
