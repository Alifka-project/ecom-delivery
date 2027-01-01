// Demo catalog: modules, categories, stores and items.
// Product photos come from seed-assets (downloaded once), medicine packs are generated SVGs.

export type ModuleKey = 'grocery' | 'food' | 'pharmacy' | 'shop' | 'parcel';
export type ZoneKey = 'manhattan' | 'brooklyn' | 'queens';

export interface SeedVariation {
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  options: { label: string; price: number }[];
}

export interface SeedItem {
  name?: string; // defaults to product title
  product?: string; // slug from seed-assets/products.json
  recipe?: number; // recipe image id
  pharma?: { strength: string; shape: 'box' | 'bottle' | 'tube' | 'device'; color: string; emoji?: string };
  price?: number;
  category: string;
  description?: string;
  discount?: number;
  discountType?: 'percent' | 'amount';
  unit?: string;
  stock?: number | null;
  veg?: boolean;
  brand?: string;
  rx?: boolean;
  recommended?: boolean;
  variations?: SeedVariation[];
  addons?: { name: string; price: number }[];
}

export interface SeedStore {
  key: string;
  name: string;
  module: ModuleKey;
  zone: ZoneKey;
  lat: number;
  lng: number;
  address: string;
  owner: { name: string; email: string; phone: string };
  emoji: string;
  color: string;
  tagline: string;
  description: string;
  cuisine?: string;
  coverRecipe?: number;
  coverEmojis?: string[];
  minDeliveryTime: number;
  maxDeliveryTime: number;
  minimumOrder: number;
  featured?: boolean;
  freeDelivery?: boolean;
  takeaway?: boolean;
  opensAt?: string;
  closesAt?: string;
  priceFactor?: number;
  commissionRate?: number;
  items: SeedItem[];
  status?: string;
}

export const MODULES: Array<{ key: ModuleKey; name: string; type: string; emoji: string; color: string; description: string }> = [
  { key: 'grocery', name: 'Grocery', type: 'grocery', emoji: '🛒', color: '#16A34A', description: 'Fresh produce, pantry staples & daily essentials' },
  { key: 'food', name: 'Food', type: 'food', emoji: '🍔', color: '#F97316', description: 'Your favourite restaurants, delivered hot' },
  { key: 'pharmacy', name: 'Pharmacy', type: 'pharmacy', emoji: '💊', color: '#0EA5E9', description: 'Medicines, wellness & personal care' },
  { key: 'shop', name: 'Shop', type: 'ecommerce', emoji: '🛍️', color: '#8B5CF6', description: 'Fashion, electronics, home & more' },
  { key: 'parcel', name: 'Parcel', type: 'parcel', emoji: '📦', color: '#F59E0B', description: 'Send packages anywhere in the city' },
];

export const CATEGORIES: Record<Exclude<ModuleKey, 'parcel'>, Array<{ name: string; image: { product?: string; recipe?: number; emoji?: string; color?: string } }>> = {
  grocery: [
    { name: 'Fruits & Vegetables', image: { product: 'strawberry' } },
    { name: 'Meat & Seafood', image: { product: 'beef-steak' } },
    { name: 'Dairy & Eggs', image: { product: 'milk' } },
    { name: 'Beverages', image: { product: 'juice' } },
    { name: 'Pantry Staples', image: { product: 'rice' } },
    { name: 'Household & Pets', image: { product: 'tissue-paper-box' } },
  ],
  food: [
    { name: 'Pizza', image: { recipe: 1 } },
    { name: 'Pasta', image: { recipe: 4 } },
    { name: 'Biryani & Rice', image: { recipe: 11 } },
    { name: 'Curries & Mains', image: { recipe: 20 } },
    { name: 'Asian Bowls', image: { recipe: 18 } },
    { name: 'Kebabs & Grills', image: { recipe: 24 } },
    { name: 'Salads', image: { recipe: 6 } },
    { name: 'Starters & Sides', image: { recipe: 7 } },
    { name: 'Soups', image: { recipe: 16 } },
    { name: 'Wraps & Rolls', image: { recipe: 29 } },
    { name: 'Desserts', image: { recipe: 23 } },
    { name: 'Drinks', image: { recipe: 25 } },
  ],
  pharmacy: [
    { name: 'Pain Relief', image: { emoji: '💊', color: '#2563EB' } },
    { name: 'Cold & Flu', image: { emoji: '🤧', color: '#0891B2' } },
    { name: 'Vitamins & Supplements', image: { emoji: '🍊', color: '#EA580C' } },
    { name: 'First Aid', image: { emoji: '🩹', color: '#DC2626' } },
    { name: 'Personal Care', image: { emoji: '🧴', color: '#7C3AED' } },
    { name: 'Medical Devices', image: { emoji: '🩺', color: '#059669' } },
    { name: 'Prescription Medicines', image: { emoji: '📋', color: '#475569' } },
  ],
  shop: [
    { name: "Men's Fashion", image: { product: 'man-plaid-shirt' } },
    { name: "Women's Fashion", image: { product: 'girl-summer-dress' } },
    { name: 'Bags & Accessories', image: { product: 'women-handbag-black' } },
    { name: 'Smartphones', image: { product: 'iphone-13-pro' } },
    { name: 'Laptops & Tablets', image: { product: 'apple-macbook-pro-14-inch-space-grey' } },
    { name: 'Gadgets & Audio', image: { product: 'apple-airpods' } },
    { name: 'Home & Kitchen', image: { product: 'boxed-blender' } },
    { name: 'Furniture & Decor', image: { product: 'table-lamp' } },
    { name: 'Sports & Fitness', image: { product: 'basketball' } },
    { name: 'Beauty', image: { product: 'red-lipstick' } },
  ],
};

export const PARCEL_CATEGORIES = [
  { name: 'Documents', description: 'Letters, contracts, files and envelopes', emoji: '📄', color: '#2563EB' },
  { name: 'Small Package', description: 'Boxes up to 5 kg', emoji: '📦', color: '#F59E0B' },
  { name: 'Electronics', description: 'Phones, laptops and gadgets — handled with care', emoji: '💻', color: '#7C3AED', perKmCharge: 1.5, minCharge: 5 },
  { name: 'Food & Groceries', description: 'Home-cooked meals, groceries and cakes', emoji: '🍱', color: '#16A34A' },
  { name: 'Clothing & Gifts', description: 'Clothes, flowers and presents', emoji: '🎁', color: '#DB2777' },
  { name: 'Fragile Items', description: 'Glassware, ceramics and artwork', emoji: '🏺', color: '#DC2626', perKmCharge: 1.8, minCharge: 6 },
];

// ----------------------------------------------------------------------------
// Variation presets

const pizzaVar: SeedVariation[] = [
  { name: 'Size', type: 'single', required: true, options: [{ label: 'Small 10"', price: 0 }, { label: 'Medium 12"', price: 3 }, { label: 'Large 14"', price: 6 }] },
  { name: 'Crust', type: 'single', required: false, options: [{ label: 'Classic', price: 0 }, { label: 'Thin crust', price: 0 }, { label: 'Stuffed crust', price: 2.5 }] },
];
const pizzaAddons = [
  { name: 'Extra mozzarella', price: 1.5 },
  { name: 'Mushrooms', price: 1 },
  { name: 'Black olives', price: 1 },
  { name: 'Jalapeños', price: 0.8 },
  { name: 'Pepperoni', price: 2 },
];
const pastaVar: SeedVariation[] = [{ name: 'Portion', type: 'single', required: true, options: [{ label: 'Regular', price: 0 }, { label: 'Large', price: 3.5 }] }];
const pastaAddons = [
  { name: 'Garlic bread', price: 2.5 },
  { name: 'Extra parmesan', price: 1 },
  { name: 'Grilled chicken', price: 3 },
];
const biryaniVar: SeedVariation[] = [
  { name: 'Portion', type: 'single', required: true, options: [{ label: 'Single', price: 0 }, { label: 'Family pack (serves 3)', price: 14 }] },
  { name: 'Spice level', type: 'single', required: true, options: [{ label: 'Mild', price: 0 }, { label: 'Medium', price: 0 }, { label: 'Hot 🌶️', price: 0 }] },
];
const curryAddons = [
  { name: 'Butter naan', price: 1.5 },
  { name: 'Garlic naan', price: 2 },
  { name: 'Steamed rice', price: 2.5 },
  { name: 'Raita', price: 1 },
];
const bowlVar: SeedVariation[] = [{ name: 'Size', type: 'single', required: true, options: [{ label: 'Regular', price: 0 }, { label: 'Large', price: 3 }] }];
const bowlAddons = [
  { name: 'Soft-boiled egg', price: 1.5 },
  { name: 'Extra noodles', price: 2 },
  { name: 'Crispy tofu', price: 1.5 },
  { name: 'Chili oil', price: 0.5 },
];
const drinkVar: SeedVariation[] = [{ name: 'Size', type: 'single', required: true, options: [{ label: 'Regular 350ml', price: 0 }, { label: 'Large 500ml', price: 1.5 }] }];
const grillVar: SeedVariation[] = [{ name: 'Served with', type: 'single', required: true, options: [{ label: 'Fries', price: 0 }, { label: 'Rice pilaf', price: 0 }, { label: 'Side salad', price: 0.5 }] }];
const sauces = [
  { name: 'Garlic sauce', price: 0.6 },
  { name: 'Hummus', price: 1.5 },
  { name: 'Extra pita', price: 1 },
];
const clothVar: SeedVariation[] = [{ name: 'Size', type: 'single', required: true, options: ['S', 'M', 'L', 'XL'].map((s) => ({ label: s, price: 0 })) }];
const shoeVar: SeedVariation[] = [{ name: 'Size', type: 'single', required: true, options: ['39', '40', '41', '42', '43', '44'].map((s) => ({ label: `EU ${s}`, price: 0 })) }];
const phoneVar: SeedVariation[] = [{ name: 'Storage', type: 'single', required: true, options: [{ label: '128 GB', price: 0 }, { label: '256 GB', price: 100 }, { label: '512 GB', price: 220 }] }];
const laptopVar: SeedVariation[] = [{ name: 'Memory', type: 'single', required: true, options: [{ label: '16 GB RAM', price: 0 }, { label: '32 GB RAM', price: 300 }] }];

// ----------------------------------------------------------------------------
// Item lists

const groceryAll: SeedItem[] = [
  { product: 'apple', name: 'Red Apples', category: 'Fruits & Vegetables', unit: '1 kg', discount: 10, recommended: true },
  { product: 'cucumber', name: 'Fresh Cucumber', category: 'Fruits & Vegetables', unit: '500 g' },
  { product: 'green-bell-pepper', name: 'Green Bell Pepper', category: 'Fruits & Vegetables', unit: '500 g' },
  { product: 'green-chili-pepper', name: 'Green Chili Pepper', category: 'Fruits & Vegetables', unit: '250 g' },
  { product: 'kiwi', name: 'Golden Kiwi', category: 'Fruits & Vegetables', unit: '500 g', discount: 15 },
  { product: 'lemon', name: 'Lemons', category: 'Fruits & Vegetables', unit: '6 pcs' },
  { product: 'mulberry', name: 'Fresh Mulberries', category: 'Fruits & Vegetables', unit: '250 g', stock: 4 },
  { product: 'potatoes', name: 'Potatoes', category: 'Fruits & Vegetables', unit: '2 kg' },
  { product: 'red-onions', name: 'Red Onions', category: 'Fruits & Vegetables', unit: '1 kg' },
  { product: 'strawberry', name: 'Strawberries', category: 'Fruits & Vegetables', unit: '250 g', discount: 20, recommended: true },
  { product: 'beef-steak', name: 'Ribeye Beef Steak', category: 'Meat & Seafood', unit: '500 g', recommended: true },
  { product: 'chicken-meat', name: 'Whole Chicken', category: 'Meat & Seafood', unit: '1 kg', discount: 1, discountType: 'amount' },
  { product: 'fish-steak', name: 'Salmon Fish Steak', category: 'Meat & Seafood', unit: '500 g' },
  { product: 'eggs', name: 'Farm Fresh Eggs', category: 'Dairy & Eggs', unit: '12 pcs', recommended: true },
  { product: 'milk', name: 'Whole Milk', category: 'Dairy & Eggs', unit: '1 L' },
  { product: 'ice-cream', name: 'Vanilla Ice Cream', category: 'Dairy & Eggs', unit: '500 ml', discount: 10 },
  { product: 'juice', name: 'Orange Juice', category: 'Beverages', unit: '1 L' },
  { product: 'nescafe-coffee', name: 'Instant Coffee Jar', category: 'Beverages', unit: '200 g', brand: 'Morning Brew' },
  { product: 'soft-drinks', name: 'Soft Drinks Pack', category: 'Beverages', unit: '6 × 330 ml', discount: 5 },
  { product: 'water', name: 'Mineral Water', category: 'Beverages', unit: '1.5 L' },
  { product: 'cooking-oil', name: 'Sunflower Cooking Oil', category: 'Pantry Staples', unit: '1 L' },
  { product: 'honey-jar', name: 'Pure Wildflower Honey', category: 'Pantry Staples', unit: '500 g' },
  { product: 'rice', name: 'Basmati Rice', category: 'Pantry Staples', unit: '5 kg', variations: [{ name: 'Pack size', type: 'single', required: true, options: [{ label: '5 kg', price: 0 }, { label: '10 kg', price: 5.5 }] }] },
  { product: 'protein-powder', name: 'Whey Protein Powder', category: 'Pantry Staples', unit: '1 kg', discount: 12 },
  { product: 'cat-food', name: 'Premium Cat Food', category: 'Household & Pets', unit: '2 kg' },
  { product: 'dog-food', name: 'Adult Dog Food', category: 'Household & Pets', unit: '3 kg' },
  { product: 'tissue-paper-box', name: 'Soft Tissue Boxes', category: 'Household & Pets', unit: '3 boxes', stock: 0 },
];

const pharmaAll: SeedItem[] = [
  { name: 'Paracetamol 500mg', pharma: { strength: '20 tablets', shape: 'box', color: '#2563EB' }, price: 3.49, category: 'Pain Relief', recommended: true, description: 'Fast relief from headache, fever and mild to moderate pain.' },
  { name: 'Ibuprofen 400mg', pharma: { strength: '24 tablets', shape: 'box', color: '#1D4ED8' }, price: 4.99, category: 'Pain Relief', description: 'Anti-inflammatory pain relief for muscle aches, back pain and period pain.' },
  { name: 'Aspirin 300mg', pharma: { strength: '16 tablets', shape: 'box', color: '#3B82F6' }, price: 2.99, category: 'Pain Relief' },
  { name: 'Pain Relief Gel', pharma: { strength: '50 g', shape: 'tube', color: '#0EA5E9' }, price: 6.49, category: 'Pain Relief', discount: 10, description: 'Topical gel for sprains, strains and joint pain.' },
  { name: 'Cough Syrup', pharma: { strength: '100 ml', shape: 'bottle', color: '#0891B2' }, price: 5.99, category: 'Cold & Flu', recommended: true, description: 'Soothing relief for dry and chesty coughs.' },
  { name: 'Cetirizine 10mg', pharma: { strength: '30 tablets', shape: 'box', color: '#06B6D4', emoji: '🤧' }, price: 6.99, category: 'Cold & Flu', description: 'Non-drowsy antihistamine for hay fever and allergies.' },
  { name: 'Saline Nasal Spray', pharma: { strength: '20 ml', shape: 'bottle', color: '#0E7490' }, price: 4.49, category: 'Cold & Flu' },
  { name: 'Honey Lemon Lozenges', pharma: { strength: '24 lozenges', shape: 'box', color: '#CA8A04', emoji: '🍯' }, price: 3.99, category: 'Cold & Flu' },
  { name: 'Vitamin C 1000mg', pharma: { strength: '30 tablets', shape: 'bottle', color: '#EA580C' }, price: 8.99, category: 'Vitamins & Supplements', discount: 15, recommended: true, description: 'Supports a healthy immune system.' },
  { name: 'Vitamin D3 1000 IU', pharma: { strength: '60 softgels', shape: 'bottle', color: '#F59E0B' }, price: 9.49, category: 'Vitamins & Supplements' },
  { name: 'Daily Multivitamin', pharma: { strength: '60 tablets', shape: 'bottle', color: '#16A34A' }, price: 12.99, category: 'Vitamins & Supplements', discount: 10 },
  { name: 'Omega-3 Fish Oil', pharma: { strength: '90 softgels', shape: 'bottle', color: '#0284C7' }, price: 14.99, category: 'Vitamins & Supplements' },
  { name: 'Zinc 50mg', pharma: { strength: '60 tablets', shape: 'bottle', color: '#64748B' }, price: 7.49, category: 'Vitamins & Supplements' },
  { name: 'Adhesive Bandages', pharma: { strength: '100 assorted', shape: 'box', color: '#DC2626', emoji: '🩹' }, price: 4.99, category: 'First Aid' },
  { name: 'Antiseptic Solution', pharma: { strength: '250 ml', shape: 'bottle', color: '#B91C1C' }, price: 5.49, category: 'First Aid' },
  { name: 'Sterile Gauze Pads', pharma: { strength: '25 pads', shape: 'box', color: '#EF4444', emoji: '🩹' }, price: 3.99, category: 'First Aid' },
  { name: 'First Aid Kit', pharma: { strength: '42 pieces', shape: 'device', color: '#DC2626', emoji: '🧰' }, price: 24.99, category: 'First Aid', recommended: true },
  { name: 'Hand Sanitizer', pharma: { strength: '500 ml', shape: 'bottle', color: '#7C3AED' }, price: 4.99, category: 'Personal Care', discount: 20 },
  { name: 'Face Masks', pharma: { strength: '50 pcs', shape: 'box', color: '#6366F1', emoji: '😷' }, price: 9.99, category: 'Personal Care' },
  { product: 'attitude-super-leaves-hand-soap', name: 'Botanical Hand Soap', category: 'Personal Care', price: 8.99, brand: 'Leafy' },
  { product: 'olay-ultra-moisture-shea-butter-body-wash', name: 'Shea Butter Body Wash', category: 'Personal Care', price: 12.99, brand: 'Silk & Shea' },
  { product: 'vaseline-men-body-and-face-lotion', name: 'Body & Face Lotion', category: 'Personal Care', price: 9.99, brand: 'DermaCare' },
  { name: 'Digital Thermometer', pharma: { strength: '', shape: 'device', color: '#059669', emoji: '🌡️' }, price: 12.99, category: 'Medical Devices' },
  { name: 'Blood Pressure Monitor', pharma: { strength: '', shape: 'device', color: '#047857', emoji: '🩺' }, price: 39.99, category: 'Medical Devices', discount: 10 },
  { name: 'Pulse Oximeter', pharma: { strength: '', shape: 'device', color: '#10B981', emoji: '❤️' }, price: 24.99, category: 'Medical Devices' },
  { name: 'Glucose Test Strips', pharma: { strength: '50 strips', shape: 'box', color: '#0D9488', emoji: '🩸' }, price: 19.99, category: 'Medical Devices' },
  { name: 'Amoxicillin 500mg', pharma: { strength: '21 capsules', shape: 'box', color: '#475569' }, price: 9.99, category: 'Prescription Medicines', rx: true, description: 'Antibiotic. Prescription required.' },
  { name: 'Omeprazole 20mg', pharma: { strength: '28 capsules', shape: 'box', color: '#334155' }, price: 7.99, category: 'Prescription Medicines', rx: true, description: 'Reduces stomach acid. Prescription required.' },
  { name: 'Metformin 500mg', pharma: { strength: '60 tablets', shape: 'box', color: '#1E293B' }, price: 6.49, category: 'Prescription Medicines', rx: true },
  { name: 'Atorvastatin 10mg', pharma: { strength: '30 tablets', shape: 'box', color: '#52525B' }, price: 11.99, category: 'Prescription Medicines', rx: true },
  { name: 'Salbutamol Inhaler', pharma: { strength: '100 mcg', shape: 'device', color: '#2563EB', emoji: '🫁' }, price: 14.99, category: 'Prescription Medicines', rx: true },
];

const fashion: SeedItem[] = [
  ...['blue-black-check-shirt', 'gigabyte-aorus-men-tshirt', 'man-plaid-shirt', 'man-short-sleeve-shirt', 'men-check-shirt'].map((p) => ({ product: p, category: "Men's Fashion", variations: clothVar })),
  ...['nike-air-jordan-1-red-and-black', 'nike-baseball-cleats', 'puma-future-rider-trainers', 'sports-sneakers-off-white-red'].map((p) => ({ product: p, category: "Men's Fashion", variations: shoeVar })),
  ...['black-women-s-gown', 'corset-leather-with-skirt', 'corset-with-black-skirt', 'dress-pea', 'marni-red-black-suit', 'blue-frock', 'girl-summer-dress', 'gray-dress', 'short-frock', 'tartan-dress'].map((p) => ({ product: p, category: "Women's Fashion", variations: clothVar })),
  ...['black-brown-slipper', 'calvin-klein-heel-shoes', 'golden-shoes-woman', 'pampi-shoes', 'red-shoes'].map((p) => ({ product: p, category: "Women's Fashion", variations: shoeVar })),
  ...['blue-women-s-handbag', 'heshe-women-s-leather-bag', 'white-faux-leather-backpack', 'women-handbag-black', 'black-sun-glasses', 'classic-sun-glasses', 'green-and-black-glasses', 'party-glasses', 'sunglasses', 'green-crystal-earring', 'green-oval-earring', 'tropical-earring', 'brown-leather-belt-watch', 'watch-gold-for-women', 'women-s-wrist-watch'].map((p) => ({ product: p, category: 'Bags & Accessories' })),
  ...['essence-mascara-lash-princess', 'eyeshadow-palette-with-mirror', 'powder-canister', 'red-lipstick', 'red-nail-polish'].map((p) => ({ product: p, category: 'Beauty' })),
];

const tech: SeedItem[] = [
  ...['iphone-13-pro', 'iphone-x', 'samsung-galaxy-s10', 'samsung-galaxy-s8', 'oppo-f19-pro-plus', 'realme-xt', 'vivo-x21', 'realme-c35'].map((p) => ({ product: p, category: 'Smartphones', variations: phoneVar })),
  ...['apple-macbook-pro-14-inch-space-grey', 'asus-zenbook-pro-dual-screen-laptop', 'huawei-matebook-x-pro', 'lenovo-yoga-920', 'new-dell-xps-13-9300-laptop'].map((p) => ({ product: p, category: 'Laptops & Tablets', variations: laptopVar })),
  ...['ipad-mini-2021-starlight', 'samsung-galaxy-tab-s8-plus-grey', 'samsung-galaxy-tab-white'].map((p) => ({ product: p, category: 'Laptops & Tablets' })),
  ...['amazon-echo-plus', 'apple-airpods', 'apple-airpods-max-silver', 'apple-airpower-wireless-charger', 'apple-homepod-mini-cosmic-grey', 'apple-iphone-charger', 'apple-magsafe-battery-pack', 'apple-watch-series-4-gold', 'beats-flex-wireless-earphones', 'iphone-12-silicone-case-with-magsafe-plum', 'selfie-lamp-with-iphone', 'selfie-stick-monopod'].map((p) => ({ product: p, category: 'Gadgets & Audio' })),
];

const home: SeedItem[] = [
  ...['annibale-colombo-bed', 'annibale-colombo-sofa', 'bedside-table-african-cherry', 'knoll-saarinen-executive-conference-chair', 'wooden-bathroom-sink-with-mirror', 'decoration-swing', 'family-tree-photo-frame', 'house-showpiece-plant', 'plant-pot', 'table-lamp'].map((p) => ({ product: p, category: 'Furniture & Decor' })),
  ...['bamboo-spatula', 'boxed-blender', 'carbon-steel-wok', 'chopping-board', 'citrus-squeezer-yellow', 'electric-stove', 'hand-blender', 'knife', 'lunch-box', 'microwave-oven', 'pan', 'plate', 'silver-pot-with-glass-cap', 'spice-rack', 'wooden-rolling-pin', 'glass', 'black-whisk', 'mug-tree-stand'].map((p) => ({ product: p, category: 'Home & Kitchen' })),
];

const sports: SeedItem[] = ['american-football', 'baseball-ball', 'baseball-glove', 'basketball', 'basketball-rim', 'cricket-ball', 'cricket-bat', 'cricket-helmet', 'cricket-wicket', 'feather-shuttlecock', 'football', 'golf-ball', 'iron-golf', 'metal-baseball-bat', 'tennis-ball', 'tennis-racket', 'volleyball'].map((p) => ({ product: p, category: 'Sports & Fitness' }));

// ----------------------------------------------------------------------------
// Stores

export const STORES: SeedStore[] = [
  // ---- Food
  {
    key: 'bella', name: 'Bella Napoli Pizzeria', module: 'food', zone: 'manhattan', lat: 40.7308, lng: -73.9973,
    address: '112 MacDougal St, Greenwich Village, New York', owner: { name: 'Marco Rossi', email: 'vendor@martly.app', phone: '+15550100001' },
    emoji: '🍕', color: '#E11D48', tagline: 'Wood-fired Neapolitan pizza since 1998', description: 'Hand-stretched dough, San Marzano tomatoes and fior di latte, baked in a 450°C wood-fired oven.',
    cuisine: 'Italian, Pizza, Pasta', coverRecipe: 45, minDeliveryTime: 25, maxDeliveryTime: 40, minimumOrder: 10, featured: true, commissionRate: 12,
    items: [
      { recipe: 1, name: 'Classic Margherita Pizza', price: 11.99, category: 'Pizza', veg: true, discount: 10, recommended: true, variations: pizzaVar, addons: pizzaAddons, description: 'San Marzano tomato, fior di latte, fresh basil and extra-virgin olive oil.' },
      { recipe: 45, name: 'Buffalo Mozzarella Pizza', price: 14.49, category: 'Pizza', veg: true, variations: pizzaVar, addons: pizzaAddons, description: 'Creamy buffalo mozzarella, cherry tomatoes and basil pesto drizzle.' },
      { recipe: 4, name: 'Chicken Alfredo Pasta', price: 13.99, category: 'Pasta', variations: pastaVar, addons: pastaAddons, description: 'Fettuccine in a silky parmesan cream sauce with grilled chicken.' },
      { recipe: 10, name: 'Shrimp Scampi Pasta', price: 15.99, category: 'Pasta', variations: pastaVar, addons: pastaAddons, description: 'Linguine with garlic butter shrimp, lemon and parsley.' },
      { recipe: 46, name: 'Pesto Pasta with Cherry Tomatoes', price: 12.49, category: 'Pasta', veg: true, variations: pastaVar, addons: pastaAddons, description: 'Basil pesto, blistered cherry tomatoes and toasted pine nuts.' },
      { recipe: 7, name: 'Tomato Basil Bruschetta', price: 6.99, category: 'Starters & Sides', veg: true, description: 'Grilled sourdough topped with marinated tomatoes and basil.' },
      { recipe: 41, name: 'Caprese Bruschetta', price: 7.49, category: 'Starters & Sides', veg: true },
      { recipe: 9, name: 'Caprese Salad', price: 8.99, category: 'Salads', veg: true, description: 'Fresh mozzarella, heirloom tomatoes, basil and balsamic glaze.' },
      { recipe: 23, name: 'Classic Tiramisu', price: 6.49, category: 'Desserts', veg: true, discount: 1, discountType: 'amount', description: 'Espresso-soaked ladyfingers layered with mascarpone cream.' },
    ],
  },
  {
    key: 'spice', name: 'Spice Route Kitchen', module: 'food', zone: 'manhattan', lat: 40.744, lng: -73.981,
    address: '104 Lexington Ave, Murray Hill, New York', owner: { name: 'Imran Qureshi', email: 'spiceroute@martly.app', phone: '+15550100002' },
    emoji: '🍛', color: '#EA580C', tagline: 'Slow-cooked curries & dum biryani', description: 'Family recipes from Lahore and Delhi, cooked fresh every day with whole spices.',
    cuisine: 'Indian, Pakistani, Biryani', coverRecipe: 11, minDeliveryTime: 30, maxDeliveryTime: 45, minimumOrder: 12, featured: true,
    items: [
      { recipe: 11, name: 'Chicken Dum Biryani', price: 12.99, category: 'Biryani & Rice', recommended: true, variations: biryaniVar, addons: [{ name: 'Raita', price: 1 }, { name: 'Boiled egg', price: 0.8 }, { name: 'Mirchi salan', price: 1.5 }], description: 'Fragrant basmati layered with tender chicken, saffron and fried onions.' },
      { recipe: 20, name: 'Butter Chicken (Murgh Makhani)', price: 13.99, category: 'Curries & Mains', recommended: true, addons: curryAddons, description: 'Tandoori chicken simmered in a rich tomato, butter and cream sauce.' },
      { recipe: 12, name: 'Chicken Karahi', price: 13.49, category: 'Curries & Mains', addons: curryAddons, discount: 10 },
      { recipe: 13, name: 'Aloo Keema', price: 11.49, category: 'Curries & Mains', addons: curryAddons },
      { recipe: 14, name: 'Chapli Kebabs', price: 9.99, category: 'Kebabs & Grills', description: 'Peshawari-style spiced minced beef patties, served with mint chutney.' },
      { recipe: 15, name: 'Saag with Makki di Roti', price: 10.49, category: 'Curries & Mains', veg: true, addons: curryAddons },
      { recipe: 28, name: 'Masala Dosa', price: 8.99, category: 'Starters & Sides', veg: true, description: 'Crispy rice crêpe filled with spiced potato, with sambar and chutneys.' },
      { recipe: 22, name: 'Mango Lassi', price: 3.99, category: 'Drinks', veg: true, variations: drinkVar },
    ],
  },
  {
    key: 'tokyo', name: 'Tokyo Bowl & Wok', module: 'food', zone: 'manhattan', lat: 40.729, lng: -73.987,
    address: '33 St Marks Pl, East Village, New York', owner: { name: 'Kenji Watanabe', email: 'tokyobowl@martly.app', phone: '+15550100003' },
    emoji: '🍜', color: '#DC2626', tagline: 'Ramen, bowls & wok classics', description: '18-hour tonkotsu broth, hand-pulled noodles and fiery wok dishes from across Asia.',
    cuisine: 'Japanese, Korean, Thai', coverRecipe: 16, minDeliveryTime: 20, maxDeliveryTime: 35, minimumOrder: 8, freeDelivery: true,
    items: [
      { recipe: 16, name: 'Tonkotsu Ramen', price: 13.99, category: 'Soups', recommended: true, variations: bowlVar, addons: bowlAddons, description: 'Creamy pork bone broth, chashu, ajitama egg, nori and scallions.' },
      { recipe: 18, name: 'Korean Bibimbap', price: 12.99, category: 'Asian Bowls', variations: bowlVar, addons: bowlAddons, discount: 15 },
      { recipe: 42, name: 'Teriyaki Chicken Stir-Fry', price: 12.49, category: 'Asian Bowls', variations: bowlVar, addons: bowlAddons },
      { recipe: 2, name: 'Vegetarian Stir-Fry', price: 10.99, category: 'Asian Bowls', veg: true, variations: bowlVar, addons: bowlAddons },
      { recipe: 8, name: 'Beef & Broccoli Stir-Fry', price: 13.49, category: 'Asian Bowls', variations: bowlVar },
      { recipe: 44, name: 'Shrimp & Asparagus Stir-Fry', price: 14.49, category: 'Asian Bowls', variations: bowlVar },
      { recipe: 21, name: 'Thai Green Curry', price: 12.99, category: 'Curries & Mains', addons: [{ name: 'Jasmine rice', price: 2 }] },
      { recipe: 37, name: 'Thai Coconut Shrimp Curry', price: 14.99, category: 'Curries & Mains', addons: [{ name: 'Jasmine rice', price: 2 }] },
      { recipe: 48, name: 'Cucumber Avocado Rolls', price: 8.99, category: 'Wraps & Rolls', veg: true },
      { recipe: 32, name: 'Vietnamese Spring Rolls', price: 7.99, category: 'Starters & Sides', veg: true },
      { recipe: 34, name: 'Matcha Green Tea Ice Cream', price: 5.49, category: 'Desserts', veg: true },
    ],
  },
  {
    key: 'medi', name: 'Mediterraneo Grill', module: 'food', zone: 'manhattan', lat: 40.787, lng: -73.9754,
    address: '2450 Broadway, Upper West Side, New York', owner: { name: 'Elena Kostas', email: 'mediterraneo@martly.app', phone: '+15550100004' },
    emoji: '🥙', color: '#0D9488', tagline: 'Charcoal grills, mezze & fresh salads', description: 'Sunny flavors from Greece, Turkey, Lebanon and Morocco.',
    cuisine: 'Mediterranean, Greek, Turkish', coverRecipe: 24, minDeliveryTime: 25, maxDeliveryTime: 40, minimumOrder: 10,
    items: [
      { recipe: 24, name: 'Turkish Adana Kebab Plate', price: 14.99, category: 'Kebabs & Grills', recommended: true, variations: grillVar, addons: sauces },
      { recipe: 29, name: 'Lebanese Falafel Wrap', price: 9.49, category: 'Wraps & Rolls', veg: true, addons: sauces, discount: 10 },
      { recipe: 19, name: 'Greek Moussaka', price: 13.99, category: 'Curries & Mains' },
      { recipe: 17, name: 'Moroccan Chickpea Tagine', price: 11.99, category: 'Curries & Mains', veg: true },
      { recipe: 38, name: 'Greek Spanakopita', price: 7.99, category: 'Starters & Sides', veg: true },
      { recipe: 6, name: 'Quinoa Avocado Salad', price: 9.99, category: 'Salads', veg: true },
      { recipe: 33, name: 'Mediterranean Quinoa Salad', price: 9.49, category: 'Salads', veg: true },
      { recipe: 39, name: 'Moroccan Couscous Salad', price: 8.99, category: 'Salads', veg: true },
      { recipe: 49, name: 'Chickpea & Feta Salad', price: 8.49, category: 'Salads', veg: true },
      { recipe: 47, name: 'Chicken Souvlaki Skewers', price: 12.99, category: 'Kebabs & Grills', variations: grillVar, addons: sauces },
      { recipe: 27, name: 'Beetroot Borscht', price: 7.99, category: 'Soups', veg: true },
    ],
  },
  {
    key: 'sweet', name: 'Sweet Spot Café', module: 'food', zone: 'manhattan', lat: 40.7465, lng: -74.0014,
    address: '410 W 23rd St, Chelsea, New York', owner: { name: 'Chloé Martin', email: 'sweetspot@martly.app', phone: '+15550100005' },
    emoji: '🧁', color: '#DB2777', tagline: 'Desserts, smoothies & good vibes', description: 'Small-batch bakes, fresh fruit smoothies and Brazilian sweets.',
    cuisine: 'Desserts, Bakery, Smoothies', coverRecipe: 3, minDeliveryTime: 15, maxDeliveryTime: 30, minimumOrder: 5, opensAt: '07:00', closesAt: '23:00',
    items: [
      { recipe: 3, name: 'Chocolate Chip Cookies (6 pcs)', price: 4.99, category: 'Desserts', veg: true, recommended: true },
      { recipe: 25, name: 'Blueberry Banana Smoothie', price: 5.99, category: 'Drinks', veg: true, variations: drinkVar },
      { recipe: 50, name: 'Pineapple Coconut Smoothie', price: 5.99, category: 'Drinks', veg: true, variations: drinkVar, discount: 10 },
      { recipe: 35, name: 'Chocolate Brigadeiros (8 pcs)', price: 6.49, category: 'Desserts', veg: true },
      { recipe: 23, name: 'Tiramisu Cup', price: 5.99, category: 'Desserts', veg: true },
      { recipe: 34, name: 'Matcha Soft Serve', price: 4.99, category: 'Desserts', veg: true },
      { recipe: 22, name: 'Mango Lassi', price: 3.49, category: 'Drinks', veg: true, variations: drinkVar },
    ],
  },
  {
    key: 'casa', name: 'Casa Fiesta Cantina', module: 'food', zone: 'brooklyn', lat: 40.714, lng: -73.961,
    address: '210 Bedford Ave, Williamsburg, Brooklyn', owner: { name: 'Sofía Hernández', email: 'casafiesta@martly.app', phone: '+15550100006' },
    emoji: '🌮', color: '#CA8A04', tagline: 'Street-style Mexican & Latin bites', description: 'Corn tortillas pressed daily, slow-braised meats and bright salsas.',
    cuisine: 'Mexican, Latin American', coverRecipe: 36, minDeliveryTime: 20, maxDeliveryTime: 35, minimumOrder: 8, featured: true,
    items: [
      { recipe: 36, name: 'Chicken Enchiladas', price: 12.99, category: 'Curries & Mains', recommended: true },
      { recipe: 5, name: 'Mango Salsa Chicken', price: 13.49, category: 'Kebabs & Grills' },
      { recipe: 26, name: 'Mexican Street Corn (Elote)', price: 5.49, category: 'Starters & Sides', veg: true, discount: 10 },
      { recipe: 43, name: 'Mango Avocado Salsa & Chips', price: 6.99, category: 'Starters & Sides', veg: true },
      { recipe: 31, name: 'Patatas Bravas', price: 6.49, category: 'Starters & Sides', veg: true },
      { recipe: 35, name: 'Brigadeiros', price: 5.99, category: 'Desserts', veg: true },
      { recipe: 40, name: 'Virgin Mint Mojito', price: 4.49, category: 'Drinks', veg: true, variations: drinkVar },
      { recipe: 30, name: 'Lime Caipirinha Mocktail', price: 4.49, category: 'Drinks', veg: true },
    ],
  },
  // ---- Grocery
  {
    key: 'freshfields', name: 'FreshFields Market', module: 'grocery', zone: 'manhattan', lat: 40.7549, lng: -73.984,
    address: '1450 Broadway, Midtown, New York', owner: { name: 'Hannah Brooks', email: 'freshfields@martly.app', phone: '+15550100011' },
    emoji: '🥬', color: '#16A34A', coverEmojis: ['🥕', '🍎', '🥦', '🍋', '🥚', '🍓', '🧀', '🥖'], tagline: 'Farm-fresh groceries in 30 minutes',
    description: 'Your neighbourhood supermarket — fresh produce, butcher counter, dairy and pantry essentials.', minDeliveryTime: 20, maxDeliveryTime: 35, minimumOrder: 5, featured: true,
    items: groceryAll,
  },
  {
    key: 'greenbasket', name: 'Green Basket Organics', module: 'grocery', zone: 'manhattan', lat: 40.7736, lng: -73.9566,
    address: '1270 Lexington Ave, Upper East Side, New York', owner: { name: 'Oliver Grant', email: 'greenbasket@martly.app', phone: '+15550100012' },
    emoji: '🧺', color: '#65A30D', coverEmojis: ['🥑', '🥝', '🍇', '🥒', '🌽', '🍯'], tagline: 'Certified organic, locally sourced',
    description: 'Organic fruits, vegetables, dairy and pantry goods from farms within 200 miles.', minDeliveryTime: 25, maxDeliveryTime: 45, minimumOrder: 15, priceFactor: 1.18, freeDelivery: true,
    items: groceryAll.filter((i) => ['Fruits & Vegetables', 'Dairy & Eggs', 'Pantry Staples'].includes(i.category)).map((i) => ({ ...i, name: `Organic ${i.name}`, stock: i.stock === 0 ? 25 : i.stock })),
  },
  {
    key: 'dailyneeds', name: 'Daily Needs Mart', module: 'grocery', zone: 'brooklyn', lat: 40.671, lng: -73.9814,
    address: '312 7th Ave, Park Slope, Brooklyn', owner: { name: 'Rahul Mehta', email: 'dailyneeds@martly.app', phone: '+15550100013' },
    emoji: '🛒', color: '#0F766E', coverEmojis: ['🛒', '🥛', '🍞', '🧻', '🥫', '🍌'], tagline: 'Everyday essentials, open 24/7',
    description: 'Groceries, household supplies and pet food at everyday low prices.', minDeliveryTime: 15, maxDeliveryTime: 30, minimumOrder: 0, priceFactor: 0.95,
    items: groceryAll.map((i) => ({ ...i, stock: i.stock === 0 ? 40 : i.stock })),
  },
  // ---- Pharmacy
  {
    key: 'carewell', name: 'CareWell Pharmacy', module: 'pharmacy', zone: 'manhattan', lat: 40.7527, lng: -73.9772,
    address: '360 Madison Ave, Midtown East, New York', owner: { name: 'Dr. Grace Lee', email: 'carewell@martly.app', phone: '+15550100021' },
    emoji: '💊', color: '#0EA5E9', coverEmojis: ['💊', '🩺', '🩹', '🧴', '🌡️', '💉'], tagline: 'Licensed pharmacy • 24/7 delivery',
    description: 'Prescription and over-the-counter medicines, vitamins and health devices. Pharmacist on call around the clock.', minDeliveryTime: 15, maxDeliveryTime: 30, minimumOrder: 0, featured: true,
    items: pharmaAll,
  },
  {
    key: 'healthplus', name: 'HealthPlus Drugstore', module: 'pharmacy', zone: 'brooklyn', lat: 40.693, lng: -73.987,
    address: '345 Jay St, Downtown Brooklyn', owner: { name: 'Samuel Okafor', email: 'healthplus@martly.app', phone: '+15550100022' },
    emoji: '⚕️', color: '#14B8A6', coverEmojis: ['⚕️', '💊', '🧴', '🩹', '🍊'], tagline: 'Your neighbourhood drugstore',
    description: 'Wellness essentials, vitamins and personal care with friendly pharmacist advice.', minDeliveryTime: 20, maxDeliveryTime: 35, minimumOrder: 5, priceFactor: 0.97,
    items: pharmaAll,
  },
  // ---- Shop
  {
    key: 'urbanwear', name: 'UrbanWear Studio', module: 'shop', zone: 'manhattan', lat: 40.7233, lng: -74.003,
    address: '89 Spring St, SoHo, New York', owner: { name: 'Mia Thompson', email: 'urbanwear@martly.app', phone: '+15550100031' },
    emoji: '👗', color: '#7C3AED', coverEmojis: ['👗', '👟', '👜', '🕶️', '👕', '💄'], tagline: 'Curated fashion & accessories',
    description: 'Streetwear, dresses, shoes and accessories from independent and global labels.', minDeliveryTime: 45, maxDeliveryTime: 90, minimumOrder: 0, featured: true,
    items: fashion,
  },
  {
    key: 'techhub', name: 'TechHub Electronics', module: 'shop', zone: 'manhattan', lat: 40.7411, lng: -73.9897,
    address: '5 W 21st St, Flatiron, New York', owner: { name: 'Daniel Kim', email: 'techhub@martly.app', phone: '+15550100032' },
    emoji: '📱', color: '#2563EB', coverEmojis: ['📱', '💻', '🎧', '⌚', '🔋', '🖥️'], tagline: 'Phones, laptops & smart gadgets',
    description: 'Authorized reseller of smartphones, laptops, tablets and accessories with same-day delivery.', minDeliveryTime: 40, maxDeliveryTime: 80, minimumOrder: 0, featured: true,
    items: tech,
  },
  {
    key: 'homenest', name: 'HomeNest Living', module: 'shop', zone: 'manhattan', lat: 40.7163, lng: -74.0086,
    address: '120 Hudson St, Tribeca, New York', owner: { name: 'Laura Bennett', email: 'homenest@martly.app', phone: '+15550100033' },
    emoji: '🛋️', color: '#B45309', coverEmojis: ['🛋️', '🪴', '🍳', '🕯️', '🖼️', '🛏️'], tagline: 'Furniture, decor & kitchenware',
    description: 'Beautiful things for every room — from cookware to statement furniture.', minDeliveryTime: 60, maxDeliveryTime: 120, minimumOrder: 0,
    items: home,
  },
  {
    key: 'prosport', name: 'ProSport Arena', module: 'shop', zone: 'brooklyn', lat: 40.6944, lng: -73.9213,
    address: '1100 Broadway, Bushwick, Brooklyn', owner: { name: 'Marcus Johnson', email: 'prosport@martly.app', phone: '+15550100034' },
    emoji: '🏀', color: '#16A34A', coverEmojis: ['🏀', '⚽', '🎾', '🏏', '⛳', '🏐'], tagline: 'Gear for every game',
    description: 'Balls, bats, rackets and training gear for every sport.', minDeliveryTime: 45, maxDeliveryTime: 90, minimumOrder: 0,
    items: sports,
  },
  // ---- Pending application (for the admin approval flow)
  {
    key: 'urbangreens', name: 'Urban Greens Salad Bar', module: 'food', zone: 'manhattan', lat: 40.7638, lng: -73.9918,
    address: '640 9th Ave, Hell’s Kitchen, New York', owner: { name: 'Noah Fischer', email: 'newstore@martly.app', phone: '+15550100041' },
    emoji: '🥗', color: '#22C55E', coverRecipe: 33, tagline: 'Build-your-own salads & grain bowls', description: 'Healthy bowls made to order.',
    cuisine: 'Healthy, Salads', minDeliveryTime: 15, maxDeliveryTime: 30, minimumOrder: 8, status: 'pending',
    items: [
      { recipe: 49, name: 'Chickpea Power Bowl', price: 10.99, category: 'Salads', veg: true },
      { recipe: 6, name: 'Avocado Quinoa Bowl', price: 11.49, category: 'Salads', veg: true },
    ],
  },
];

export const ZONES: Record<ZoneKey, { name: string; polygon: [number, number][]; minDeliveryCharge: number; perKmCharge: number; maxDeliveryCharge?: number }> = {
  manhattan: {
    name: 'Manhattan',
    polygon: [
      [40.7, -74.018], [40.71, -74.017], [40.735, -74.012], [40.757, -74.006], [40.775, -73.995], [40.8, -73.975], [40.83, -73.956],
      [40.856, -73.942], [40.878, -73.926], [40.874, -73.91], [40.85, -73.93], [40.82, -73.933], [40.8, -73.929], [40.783, -73.94],
      [40.765, -73.952], [40.745, -73.968], [40.728, -73.971], [40.71, -73.977], [40.703, -74.005],
    ],
    minDeliveryCharge: 1.99,
    perKmCharge: 0.79,
    maxDeliveryCharge: 9.99,
  },
  brooklyn: {
    name: 'Brooklyn',
    polygon: [
      [40.74, -73.96], [40.7, -73.905], [40.68, -73.87], [40.64, -73.87], [40.58, -73.9], [40.57, -74.01], [40.61, -74.04],
      [40.65, -74.02], [40.69, -74.0], [40.705, -73.99], [40.72, -73.97],
    ],
    minDeliveryCharge: 2.49,
    perKmCharge: 0.69,
    maxDeliveryCharge: 11.99,
  },
  queens: {
    name: 'Queens (West)',
    polygon: [[40.8, -73.905], [40.78, -73.78], [40.7, -73.73], [40.66, -73.77], [40.68, -73.868], [40.7, -73.903], [40.74, -73.94], [40.775, -73.925]],
    minDeliveryCharge: 2.99,
    perKmCharge: 0.75,
  },
};
