export type CategoryId =
  | "electronics"
  | "fashion"
  | "home-living"
  | "beauty"
  | "sports"
  | "books"
  | "toys"
  | "accessories";

/**
 * Category assigned to a mapped product. "other" is a fallback for missing or
 * unmapped categories and is intentionally not part of CATEGORIES or the
 * homepage category grid.
 */
export type ProductCategoryId = CategoryId | "other";

export type ProductVisualKey =
  | "headphones"
  | "smartwatch"
  | "handbag"
  | "sneaker"
  | "lamp"
  | "skincare"
  | "blocks"
  | "sunglasses"
  | "speaker"
  | "book"
  | "backpack"
  | "bottle"
  | "candle"
  | "wallet"
  | "cream"
  | "puzzle";

/**
 * Canonical product identifier: a lowercase RFC 4122 UUID string.
 */
export type ProductId = string;

const PRODUCT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Fixed UUIDs for the 16 existing mock products, keyed by their legacy numeric
 * IDs. Generated once as UUIDv5 using the RFC 4122 URL namespace and the
 * canonical name `https://shopsphere.in/products/legacy/{legacyId}`.
 * These constants are deterministic and must never be generated at runtime.
 */
export const LEGACY_PRODUCT_ID_TO_UUID: Readonly<Record<number, ProductId>> = {
  1: "9083070b-5c4d-5bab-830c-90ee46cddf3a", // Wireless Noise-Canceling Headphones
  2: "97b8bcd8-9d9e-5e03-a5fa-d8ec9ff07cc4", // Minimalist Smart Fitness Watch
  3: "24c27d88-2e10-5ccb-8da1-d01693344884", // Everyday Leather Crossbody Bag
  4: "17cea2d7-9bd9-58f9-9caa-80bd7303abe3", // Classic Knit Running Sneakers
  5: "d7a3c0ac-9445-57b2-aeb4-1a57544baaa7", // Ceramic Table Lamp with Linen Shade
  6: "efffb738-427f-5d1a-8b9a-f6665949d7c2", // Botanical Daily Skincare Serum Duo
  7: "82da5da6-da25-5650-93a6-e0c19dca9501", // Wooden Educational Building Blocks
  8: "a9d68ed1-70f0-5fa1-b8cd-bba49869bc2c", // Polarized Acetate Sunglasses
  9: "bf522451-f5e0-58b3-980c-360219f24084", // Portable Bluetooth Mini Speaker
  10: "bb7c1e83-d74e-52db-8c8f-ee1da66da4d4", // Minimalist Design & Strategy Hardcover
  11: "5276e59a-2c83-50bc-ac0a-bf0a761085ba", // Water-Resistant Commuter Backpack
  12: "00e33e68-1c9f-5447-887f-5122109dd809", // Insulated Stainless Steel Sports Bottle
  13: "0242bacd-67da-5c0c-a251-9ea5d55345fa", // Soy Wax Cedar & Linen Scented Candle
  14: "2e583f32-6e94-533a-add9-faf3b173b6a8", // Full-Grain Slim Bi-Fold Card Wallet
  15: "c631282b-a95e-597e-8c52-d47e03a499c5", // Daily Cloud Barrier Moisturizer Jar
  16: "a8b4217a-dd0b-5184-9a8b-1139f8af4b21", // Creative Geometry Logic Puzzle Board
};

/**
 * Explicit reverse mapping of each fixed product UUID back to its legacy
 * numeric fixture ID. Used only for compatibility during the ID migration.
 */
export const PRODUCT_UUID_TO_LEGACY_PRODUCT_ID: Readonly<
  Record<ProductId, number>
> = {
  "9083070b-5c4d-5bab-830c-90ee46cddf3a": 1,
  "97b8bcd8-9d9e-5e03-a5fa-d8ec9ff07cc4": 2,
  "24c27d88-2e10-5ccb-8da1-d01693344884": 3,
  "17cea2d7-9bd9-58f9-9caa-80bd7303abe3": 4,
  "d7a3c0ac-9445-57b2-aeb4-1a57544baaa7": 5,
  "efffb738-427f-5d1a-8b9a-f6665949d7c2": 6,
  "82da5da6-da25-5650-93a6-e0c19dca9501": 7,
  "a9d68ed1-70f0-5fa1-b8cd-bba49869bc2c": 8,
  "bf522451-f5e0-58b3-980c-360219f24084": 9,
  "bb7c1e83-d74e-52db-8c8f-ee1da66da4d4": 10,
  "5276e59a-2c83-50bc-ac0a-bf0a761085ba": 11,
  "00e33e68-1c9f-5447-887f-5122109dd809": 12,
  "0242bacd-67da-5c0c-a251-9ea5d55345fa": 13,
  "2e583f32-6e94-533a-add9-faf3b173b6a8": 14,
  "c631282b-a95e-597e-8c52-d47e03a499c5": 15,
  "a8b4217a-dd0b-5184-9a8b-1139f8af4b21": 16,
};

/** Normalize a product identifier to the canonical lowercase UUID form. */
export function normalizeProductId(id: string): ProductId {
  return id.trim().toLowerCase();
}

/** Validate that a value is a canonical UUID product identifier. */
export function isProductId(id: string): id is ProductId {
  return PRODUCT_ID_PATTERN.test(normalizeProductId(id));
}

/**
 * Resolve a legacy numeric fixture ID (for example "1") to its fixed UUID.
 * Returns undefined for anything other than a mapped legacy fixture ID.
 */
export function getLegacyProductUUID(legacyId: string): ProductId | undefined {
  if (!/^[1-9]\d*$/.test(legacyId)) return undefined;
  const numericId = Number(legacyId);
  if (!Number.isSafeInteger(numericId)) return undefined;
  return LEGACY_PRODUCT_ID_TO_UUID[numericId];
}

export interface Category {
  id: CategoryId;
  name: string;
  subtitle: string;
  itemCount: string;
  tintClass: string;
  iconColorClass: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  date: string;
  title: string;
  comment: string;
  verified: boolean;
}

export interface SellerInfo {
  name: string;
  rating: number;
  totalReviews: number;
  location: string;
  responseTime: string;
  verified: boolean;
}

export interface ProductGalleryView {
  id: string;
  label: string;
  frameClass: string;
  imageClass: string;
}

export interface Product {
  id: ProductId;
  name: string;
  brand: string;
  seller: string;
  category: ProductCategoryId;
  categoryLabel: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviews: number;
  inStock: boolean;
  isFeatured: boolean;
  isNew?: boolean;
  dateAdded: string;
  visualKey: ProductVisualKey;
  imageSrc?: string;
  backdropClass: string;
  badge?: string;
  description: string;
  highlights: string[];
  specs: ProductSpec[];
  sellerInfo: SellerInfo;
  sampleReviews: ProductReview[];
  galleryViews: ProductGalleryView[];
}

export type SortOption =
  | "featured"
  | "price-asc"
  | "price-desc"
  | "newest"
  | "rating";

export const CATEGORIES: Category[] = [
  {
    id: "electronics",
    name: "Electronics",
    subtitle: "Audio, watches & tech",
    itemCount: "4.2k items",
    tintClass: "bg-blue-50",
    iconColorClass: "text-blue-600",
  },
  {
    id: "fashion",
    name: "Fashion",
    subtitle: "Bags, apparel & styles",
    itemCount: "8.6k items",
    tintClass: "bg-indigo-50",
    iconColorClass: "text-indigo-600",
  },
  {
    id: "home-living",
    name: "Home & Living",
    subtitle: "Lighting, decor & more",
    itemCount: "5.4k items",
    tintClass: "bg-sky-50",
    iconColorClass: "text-sky-600",
  },
  {
    id: "beauty",
    name: "Beauty",
    subtitle: "Skincare & essentials",
    itemCount: "3.1k items",
    tintClass: "bg-rose-50",
    iconColorClass: "text-rose-500",
  },
  {
    id: "sports",
    name: "Sports",
    subtitle: "Footwear & fitness gear",
    itemCount: "2.8k items",
    tintClass: "bg-emerald-50",
    iconColorClass: "text-emerald-600",
  },
  {
    id: "books",
    name: "Books",
    subtitle: "Fiction, business & art",
    itemCount: "6.3k items",
    tintClass: "bg-amber-50",
    iconColorClass: "text-amber-600",
  },
  {
    id: "toys",
    name: "Toys",
    subtitle: "Learning & wooden play",
    itemCount: "2.1k items",
    tintClass: "bg-cyan-50",
    iconColorClass: "text-cyan-600",
  },
  {
    id: "accessories",
    name: "Accessories",
    subtitle: "Eyewear & everyday carry",
    itemCount: "4.7k items",
    tintClass: "bg-violet-50",
    iconColorClass: "text-violet-600",
  },
];

const DEFAULT_GALLERY_VIEWS: ProductGalleryView[] = [
  {
    id: "studio",
    label: "Studio Front",
    frameClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    imageClass: "object-cover object-center scale-100",
  },
  {
    id: "detail",
    label: "Detail Close-Up",
    frameClass: "from-[#EFF6FF] via-[#F8FAFC] to-[#E2E8F0]",
    imageClass: "object-cover object-center scale-125",
  },
  {
    id: "angle",
    label: "Upper View",
    frameClass: "from-[#F8FAFC] via-[#F1F5F9] to-[#E9EEF4]",
    imageClass: "object-cover object-top scale-115",
  },
  {
    id: "ambient",
    label: "Soft Daylight",
    frameClass: "from-[#F0F7FF] via-[#FFFFFF] to-[#EFF6FF]",
    imageClass: "object-cover object-bottom scale-110 brightness-105",
  },
];

export const PRODUCTS: Product[] = [
  {
    id: "9083070b-5c4d-5bab-830c-90ee46cddf3a",
    name: "Wireless Noise-Canceling Headphones",
    brand: "SoundLab",
    seller: "SoundLab India",
    category: "electronics",
    categoryLabel: "Electronics",
    price: 3499,
    originalPrice: 5999,
    rating: 4.8,
    reviews: 342,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-11-18",
    visualKey: "headphones",
    imageSrc: "/images/product-headphones.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "Bestseller",
    description:
      "Engineered for crisp studio-grade sound and all-day comfort, these over-ear wireless headphones pair adaptive active noise cancellation with plush memory-foam cushions and up to 40 hours of battery life.",
    highlights: [
      "Hybrid Active Noise Cancellation up to 38dB",
      "Up to 40 hours playback on a single USB-C charge",
      "Bluetooth 5.3 with dual-device seamless switching",
      "Ultra-soft protein leather cushions with foldable frame",
    ],
    specs: [
      { label: "Connectivity", value: "Bluetooth 5.3 / 3.5mm Aux" },
      { label: "Battery Life", value: "Up to 40 hours" },
      { label: "Driver Size", value: "40mm Dynamic" },
      { label: "Weight", value: "248g" },
      { label: "Warranty", value: "1 Year Brand Warranty" },
    ],
    sellerInfo: {
      name: "SoundLab India",
      rating: 4.8,
      totalReviews: 1420,
      location: "Bengaluru, Karnataka",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-1-1",
        author: "Aarav Mehta",
        rating: 5,
        date: "12 Dec 2026",
        title: "Clean sound and zero ear fatigue",
        comment:
          "Use them for daily work calls and evening walks. The matte white finish looks super premium and ANC handles city traffic effortlessly.",
        verified: true,
      },
      {
        id: "r-1-2",
        author: "Priya Nair",
        rating: 5,
        date: "03 Dec 2026",
        title: "Battery genuinely lasts all week",
        comment:
          "Charged them once on Monday and still had power left by Saturday. Very comfortable clamping force even with glasses.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "97b8bcd8-9d9e-5e03-a5fa-d8ec9ff07cc4",
    name: "Minimalist Smart Fitness Watch",
    brand: "PulseTech",
    seller: "PulseTech Store",
    category: "electronics",
    categoryLabel: "Electronics",
    price: 2799,
    originalPrice: 4499,
    rating: 4.7,
    reviews: 218,
    inStock: true,
    isFeatured: true,
    isNew: true,
    dateAdded: "2026-12-09",
    visualKey: "smartwatch",
    imageSrc: "/images/product-smartwatch.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "Trending",
    description:
      "Track workouts, heart rate, sleep stages, and daily notifications from a sleek brushed-aluminum case paired with a breathable royal-blue sport strap designed for everyday versatility.",
    highlights: [
      "1.85-inch HD curved-glass AMOLED display",
      "24/7 heart rate, SpO2 & sleep quality monitoring",
      "IP68 water and dust resistant for daily training",
      "Up to 10 days battery life with magnetic charger",
    ],
    specs: [
      { label: "Display", value: '1.85" Curved AMOLED' },
      { label: "Water Resistance", value: "IP68 Rated" },
      { label: "Strap Width", value: "22mm Quick-Release" },
      { label: "Compatibility", value: "Android & iOS" },
      { label: "Warranty", value: "1 Year Manufacturer Warranty" },
    ],
    sellerInfo: {
      name: "PulseTech Store",
      rating: 4.7,
      totalReviews: 980,
      location: "Mumbai, Maharashtra",
      responseTime: "Replies within 1 hour",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-2-1",
        author: "Rohan Verma",
        rating: 5,
        date: "15 Dec 2026",
        title: "Looks far more expensive than its price",
        comment:
          "The brushed silver frame and blue strap match both gym clothes and office shirts. Notifications arrive instantly.",
        verified: true,
      },
      {
        id: "r-2-2",
        author: "Sneha Iyer",
        rating: 4,
        date: "01 Dec 2026",
        title: "Great daily tracker",
        comment:
          "Step count and sleep tracking are reliable. Display stays bright even outdoors in afternoon sunlight.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "24c27d88-2e10-5ccb-8da1-d01693344884",
    name: "Everyday Leather Crossbody Bag",
    brand: "UrbanCraft",
    seller: "UrbanCraft Atelier",
    category: "fashion",
    categoryLabel: "Fashion",
    price: 1899,
    originalPrice: 2999,
    rating: 4.9,
    reviews: 164,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-11-28",
    visualKey: "handbag",
    imageSrc: "/images/product-handbag.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "Top Rated",
    description:
      "Structured yet effortless, this grained leather crossbody bag keeps daily essentials organized with a brushed silver clasp, dual interior compartments, and an adjustable shoulder strap.",
    highlights: [
      "Pebbled vegan-friendly structured outer grain",
      "Brushed silver turn-lock closure with magnetic snap",
      "Zippered inner pocket + quick-access card sleeve",
      "Detachable adjustable strap for crossbody or shoulder wear",
    ],
    specs: [
      { label: "Dimensions", value: "23 × 17 × 8 cm" },
      { label: "Color", value: "Slate Blue-Gray" },
      { label: "Hardware", value: "Brushed Silver Alloy" },
      { label: "Closure", value: "Front Turn-Lock Clasp" },
      { label: "Care", value: "Wipe with soft dry cloth" },
    ],
    sellerInfo: {
      name: "UrbanCraft Atelier",
      rating: 4.9,
      totalReviews: 740,
      location: "Jaipur, Rajasthan",
      responseTime: "Replies within 3 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-3-1",
        author: "Ananya Kapoor",
        rating: 5,
        date: "14 Dec 2026",
        title: "Gorgeous muted slate tone",
        comment:
          "Fits my phone, wallet, sunglasses, and lipstick neatly without bulging. Stitching and clasp feel solidly crafted.",
        verified: true,
      },
      {
        id: "r-3-2",
        author: "Meera Deshmukh",
        rating: 5,
        date: "27 Nov 2026",
        title: "Holds its shape beautifully",
        comment:
          "Ordered for office travel and got compliments on day one. Really pleased with the clean packaging too.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "17cea2d7-9bd9-58f9-9caa-80bd7303abe3",
    name: "Classic Knit Running Sneakers",
    brand: "StrideLab",
    seller: "StrideLab Co.",
    category: "sports",
    categoryLabel: "Sports",
    price: 2499,
    originalPrice: 3999,
    rating: 4.6,
    reviews: 289,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-10-30",
    visualKey: "sneaker",
    backdropClass: "from-[#EEF2F6] via-[#F1F5F9] to-[#E9EEF4]",
    description:
      "Lightweight engineered knit uppers meet a responsive sculpted foam midsole to cushion every stride—built for morning runs, gym sessions, and all-day city walking.",
    highlights: [
      "Breathable seamless knit upper keeps feet cool",
      "Dual-density responsive foam midsole cushioning",
      "High-grip rubber outsole for wet and dry roads",
      "Padded ankle collar with supportive heel counter",
    ],
    specs: [
      { label: "Upper Material", value: "Engineered Mesh Knit" },
      { label: "Sole", value: "EVA Foam + Rubber Grip" },
      { label: "Closure", value: "Flat Woven Lace-Up" },
      { label: "Fit", value: "True to UK Size" },
      { label: "Weight", value: "265g (per shoe)" },
    ],
    sellerInfo: {
      name: "StrideLab Co.",
      rating: 4.6,
      totalReviews: 1150,
      location: "Pune, Maharashtra",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-4-1",
        author: "Karan Joshi",
        rating: 5,
        date: "08 Dec 2026",
        title: "Super light and bouncy",
        comment:
          "Great cushioning for 5K morning jogs and comfortable enough to wear all afternoon afterward.",
        verified: true,
      },
      {
        id: "r-4-2",
        author: "Vikram Singh",
        rating: 4,
        date: "22 Nov 2026",
        title: "Solid grip and crisp color",
        comment:
          "True to size and easy to wipe clean around the midsole. Cobalt accent looks sharp.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "d7a3c0ac-9445-57b2-aeb4-1a57544baaa7",
    name: "Ceramic Table Lamp with Linen Shade",
    brand: "Northlight",
    seller: "Northlight Studio",
    category: "home-living",
    categoryLabel: "Home & Living",
    price: 1649,
    originalPrice: 2499,
    rating: 4.8,
    reviews: 112,
    inStock: true,
    isFeatured: true,
    isNew: true,
    dateAdded: "2026-12-12",
    visualKey: "lamp",
    imageSrc: "/images/product-lamp.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "New",
    description:
      "Warm up your bedside table, study desk, or living-room console with this ribbed matte ceramic lamp topped with a softly textured natural cream linen drum shade.",
    highlights: [
      "Hand-finished ribbed matte stoneware ceramic base",
      "Natural cream linen drum shade diffuses warm glow",
      "Braided power cord with inline rocker switch",
      "Compatible with standard E27 LED warm bulbs",
    ],
    specs: [
      { label: "Height", value: "38 cm" },
      { label: "Base Material", value: "Matte Glazed Ceramic" },
      { label: "Shade", value: "Natural Cream Linen" },
      { label: "Socket", value: "E27 (Bulb included)" },
      { label: "Cord Length", value: "1.6 meters" },
    ],
    sellerInfo: {
      name: "Northlight Studio",
      rating: 4.8,
      totalReviews: 520,
      location: "New Delhi, Delhi",
      responseTime: "Replies within 4 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-5-1",
        author: "Divya Rao",
        rating: 5,
        date: "17 Dec 2026",
        title: "Instant cozy lighting",
        comment:
          "The ribbed ceramic texture looks artisan-made and casts a wonderfully calm glow for reading at night.",
        verified: true,
      },
      {
        id: "r-5-2",
        author: "Siddharth Kulkarni",
        rating: 5,
        date: "04 Dec 2026",
        title: "Arrived safely packaged",
        comment:
          "Foam-protected box ensured zero scratches. Pairs nicely with light oak furniture.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "efffb738-427f-5d1a-8b9a-f6665949d7c2",
    name: "Botanical Daily Skincare Serum Duo",
    brand: "PureLeaf",
    seller: "PureLeaf Botanics",
    category: "beauty",
    categoryLabel: "Beauty",
    price: 1299,
    originalPrice: 1899,
    rating: 4.7,
    reviews: 196,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-11-22",
    visualKey: "skincare",
    imageSrc: "/images/product-skincare.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    description:
      "A gentle AM/PM skincare pair featuring a hydrating hyaluronic blue botanical serum for morning glow and a soothing niacinamide milky essence for overnight barrier care.",
    highlights: [
      "Hydrating morning serum + barrier-calming evening essence",
      "Dermatologically tested, fragrance-free & non-comedogenic",
      "Two 30ml frosted glass dropper bottles for clean dosing",
      "Suitable for normal, dry, and combination skin types",
    ],
    specs: [
      { label: "Volume", value: "2 × 30 ml" },
      { label: "Key Actives", value: "Hyaluronic Acid & Niacinamide" },
      { label: "Skin Type", value: "All Skin Types" },
      { label: "Packaging", value: "Recyclable Frosted Glass" },
      { label: "Shelf Life", value: "24 Months" },
    ],
    sellerInfo: {
      name: "PureLeaf Botanics",
      rating: 4.7,
      totalReviews: 890,
      location: "Hyderabad, Telangana",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-6-1",
        author: "Riya Sharma",
        rating: 5,
        date: "11 Dec 2026",
        title: "Lightweight and absorbs fast",
        comment:
          "No sticky residue under sunscreen or moisturizer. My skin feels noticeably calmer after two weeks.",
        verified: true,
      },
      {
        id: "r-6-2",
        author: "Neha Menon",
        rating: 4,
        date: "29 Nov 2026",
        title: "Love the frosted glass bottles",
        comment:
          "Very gentle formula for sensitive skin. The milky evening serum is a winter favorite.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "82da5da6-da25-5650-93a6-e0c19dca9501",
    name: "Wooden Educational Building Blocks",
    brand: "KiddoNest",
    seller: "KiddoNest Toys",
    category: "toys",
    categoryLabel: "Toys",
    price: 949,
    originalPrice: 1499,
    rating: 4.9,
    reviews: 147,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-11-12",
    visualKey: "blocks",
    imageSrc: "/images/product-blocks.jpg",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "Eco Pick",
    description:
      "Encourage open-ended creativity, spatial thinking, and fine motor skills with 36 smoothly sanded beechwood arches, cubes, cylinders, and triangles finished in non-toxic pastel water paints.",
    highlights: [
      "36 geometric blocks crafted from smooth natural beechwood",
      "Child-safe non-toxic matte water-based pastel pigments",
      "Rounded splinter-free edges safe for ages 2+",
      "Includes breathable cotton drawstring storage pouch",
    ],
    specs: [
      { label: "Pieces", value: "36 Geometric Blocks" },
      { label: "Material", value: "FSC Natural Beechwood" },
      { label: "Recommended Age", value: "2 to 7 Years" },
      { label: "Finish", value: "Non-Toxic Water Paint" },
      { label: "Safety", value: "BIS & EN-71 Certified" },
    ],
    sellerInfo: {
      name: "KiddoNest Toys",
      rating: 4.9,
      totalReviews: 630,
      location: "Kochi, Kerala",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-7-1",
        author: "Pooja Krishnan",
        rating: 5,
        date: "16 Dec 2026",
        title: "Heirloom quality wooden set",
        comment:
          "Edges are velvety smooth and colors are calm and modern. Our toddler builds bridges and towers every afternoon.",
        verified: true,
      },
      {
        id: "r-7-2",
        author: "Arjun Malhotra",
        rating: 5,
        date: "25 Nov 2026",
        title: "Ideal birthday gift",
        comment:
          "Sturdy pieces with zero chemical smell. Glad it comes with a cotton storage bag too.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "a9d68ed1-70f0-5fa1-b8cd-bba49869bc2c",
    name: "Polarized Acetate Sunglasses",
    brand: "OpticEdge",
    seller: "OpticEdge Studio",
    category: "accessories",
    categoryLabel: "Accessories",
    price: 1199,
    originalPrice: 1999,
    rating: 4.7,
    reviews: 205,
    inStock: true,
    isFeatured: true,
    dateAdded: "2026-11-05",
    visualKey: "sunglasses",
    backdropClass: "from-[#EEF2F6] via-[#F1F5F9] to-[#E9EEF4]",
    description:
      "Hand-polished matte navy acetate frames meet crisp UV400 polarized lenses that cut harsh glare while preserving natural outdoor contrast for drives, beach trips, and daily commutes.",
    highlights: [
      "UV400 TAC polarized lenses reduce road & water glare",
      "Lightweight plant-based matte navy acetate frame",
      "Five-barrel stainless steel hinges for lasting fit",
      "Ships with microfiber cleaning cloth & hard case",
    ],
    specs: [
      { label: "Lens Protection", value: "100% UV400 Polarized" },
      { label: "Frame Material", value: "Matte Acetate" },
      { label: "Lens Width", value: "52 mm" },
      { label: "Bridge / Temple", value: "18 mm / 145 mm" },
      { label: "Fit", value: "Unisex Medium Fit" },
    ],
    sellerInfo: {
      name: "OpticEdge Studio",
      rating: 4.7,
      totalReviews: 815,
      location: "Chandigarh",
      responseTime: "Replies within 3 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-8-1",
        author: "Kabir Anand",
        rating: 5,
        date: "09 Dec 2026",
        title: "Crisp vision during bright drives",
        comment:
          "Polarization cuts windshield glare cleanly and the matte navy frame feels light on the nose bridge.",
        verified: true,
      },
      {
        id: "r-8-2",
        author: "Tanvi Shah",
        rating: 4,
        date: "20 Nov 2026",
        title: "Minimal and well built",
        comment:
          "Great everyday silhouette that suits round and oval faces nicely. Hard case feels sturdy.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "bf522451-f5e0-58b3-980c-360219f24084",
    name: "Portable Bluetooth Mini Speaker",
    brand: "SoundLab",
    seller: "SoundLab India",
    category: "electronics",
    categoryLabel: "Electronics",
    price: 1799,
    originalPrice: 2899,
    rating: 4.6,
    reviews: 184,
    inStock: true,
    isFeatured: false,
    isNew: true,
    dateAdded: "2026-12-15",
    visualKey: "speaker",
    backdropClass: "from-[#EFF6FF] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "New",
    description:
      "Rich 360-degree sound wrapped in woven slate-blue acoustic fabric. Splash-proof and compact enough for desk setups, kitchen playlists, and weekend trips.",
    highlights: [
      "12W balanced driver with passive bass radiator",
      "IPX6 splash resistance with woven carry loop",
      "Up to 14 hours continuous wireless playback",
      "Stereo pair mode connects two speakers effortlessly",
    ],
    specs: [
      { label: "Output Power", value: "12W RMS" },
      { label: "Battery", value: "14 Hours (USB-C)" },
      { label: "Water Resistance", value: "IPX6 Splash-Proof" },
      { label: "Bluetooth", value: "Version 5.3" },
      { label: "Warranty", value: "1 Year Brand Warranty" },
    ],
    sellerInfo: {
      name: "SoundLab India",
      rating: 4.8,
      totalReviews: 1420,
      location: "Bengaluru, Karnataka",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-9-1",
        author: "Devika Nair",
        rating: 5,
        date: "18 Dec 2026",
        title: "Punches well above its size",
        comment:
          "Clear vocals and warm bass for a compact desk speaker. Looks neat beside a monitor.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "bb7c1e83-d74e-52db-8c8f-ee1da66da4d4",
    name: "Minimalist Design & Strategy Hardcover",
    brand: "PageCraft",
    seller: "PageCraft Books",
    category: "books",
    categoryLabel: "Books",
    price: 599,
    originalPrice: 899,
    rating: 4.9,
    reviews: 312,
    inStock: true,
    isFeatured: false,
    dateAdded: "2026-10-18",
    visualKey: "book",
    backdropClass: "from-[#FBF7EE] via-[#F1F5F9] to-[#EEF2F6]",
    badge: "Reader's Pick",
    description:
      "A thoughtfully illustrated hardcover guide exploring clarity in product design, everyday decision-making, and calm modern work—printed on thick matte cream archival paper.",
    highlights: [
      "312 pages of crisp case studies and visual frameworks",
      "Linen-textured hardcover with sewn lay-flat binding",
      "Printed on eco-certified 110gsm matte cream paper",
      "Ideal for founders, designers, and curious readers",
    ],
    specs: [
      { label: "Format", value: "Hardcover (Lay-Flat)" },
      { label: "Pages", value: "312 Pages" },
      { label: "Language", value: "English" },
      { label: "Dimensions", value: "16 × 23 cm" },
      { label: "Publisher", value: "PageCraft Press" },
    ],
    sellerInfo: {
      name: "PageCraft Books",
      rating: 4.9,
      totalReviews: 1050,
      location: "Kolkata, West Bengal",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-10-1",
        author: "Raghav Menon",
        rating: 5,
        date: "07 Dec 2026",
        title: "One of the best hardcover editions I own",
        comment:
          "Binding lies completely flat on a desk and the essays are sharp and genuinely practical.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "5276e59a-2c83-50bc-ac0a-bf0a761085ba",
    name: "Water-Resistant Commuter Backpack",
    brand: "UrbanCraft",
    seller: "UrbanCraft Atelier",
    category: "fashion",
    categoryLabel: "Fashion",
    price: 2899,
    originalPrice: 4499,
    rating: 4.8,
    reviews: 129,
    inStock: true,
    isFeatured: false,
    isNew: true,
    dateAdded: "2026-12-10",
    visualKey: "backpack",
    backdropClass: "from-[#EEF2F6] via-[#F1F5F9] to-[#E8F0FE]",
    badge: "New",
    description:
      "Clean architectural silhouette engineered for daily commutes and short flights. Includes a padded 16-inch laptop sleeve, hidden passport pocket, and weather-sealed zippers.",
    highlights: [
      "Padded suspended sleeve fits up to 16-inch laptops",
      "Water-resistant recycled matte twill fabric",
      "Breathable contoured mesh back panel & luggage pass-through",
      "22L everyday capacity without bulky exterior straps",
    ],
    specs: [
      { label: "Capacity", value: "22 Liters" },
      { label: "Laptop Sleeve", value: 'Up to 16"' },
      { label: "Material", value: "Recycled Matte Twill" },
      { label: "Weight", value: "780g" },
      { label: "Warranty", value: "2 Year Seam Warranty" },
    ],
    sellerInfo: {
      name: "UrbanCraft Atelier",
      rating: 4.9,
      totalReviews: 740,
      location: "Jaipur, Rajasthan",
      responseTime: "Replies within 3 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-11-1",
        author: "Kunal Desai",
        rating: 5,
        date: "14 Dec 2026",
        title: "Clean enough for client meetings",
        comment:
          "Stands upright by itself when placed down and holds my laptop, charger pouch, and gym tee comfortably.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "00e33e68-1c9f-5447-887f-5122109dd809",
    name: "Insulated Stainless Steel Sports Bottle",
    brand: "StrideLab",
    seller: "StrideLab Co.",
    category: "sports",
    categoryLabel: "Sports",
    price: 799,
    originalPrice: 1299,
    rating: 4.5,
    reviews: 243,
    inStock: true,
    isFeatured: false,
    dateAdded: "2026-09-24",
    visualKey: "bottle",
    backdropClass: "from-[#ECF4F2] via-[#F1F5F9] to-[#E8F0FE]",
    description:
      "Double-wall vacuum insulated flask keeps drinks icy cold for 24 hours or warm for 12 hours, finished with a sweat-proof matte powder coat and leak-proof flip lid.",
    highlights: [
      "Food-grade 304 stainless steel interior (BPA-free)",
      "Double-wall vacuum keeps beverages cold up to 24h",
      "Wide mouth fits ice cubes and cleans effortlessly",
      "Soft silicone carry handle fits gym bags & bike cages",
    ],
    specs: [
      { label: "Capacity", value: "750 ml" },
      { label: "Material", value: "304 Stainless Steel" },
      { label: "Insulation", value: "24h Cold / 12h Hot" },
      { label: "Finish", value: "Matte Powder Coat" },
      { label: "Lid", value: "Leak-Proof Spout Cap" },
    ],
    sellerInfo: {
      name: "StrideLab Co.",
      rating: 4.6,
      totalReviews: 1150,
      location: "Pune, Maharashtra",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-12-1",
        author: "Shruti Patel",
        rating: 5,
        date: "02 Dec 2026",
        title: "Zero condensation inside my bag",
        comment:
          "Stays genuinely cold throughout my commute and workout. Love the matte slate-blue finish.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "0242bacd-67da-5c0c-a251-9ea5d55345fa",
    name: "Soy Wax Cedar & Linen Scented Candle",
    brand: "Northlight",
    seller: "Northlight Studio",
    category: "home-living",
    categoryLabel: "Home & Living",
    price: 699,
    originalPrice: 1099,
    rating: 4.4,
    reviews: 94,
    inStock: false,
    isFeatured: false,
    dateAdded: "2026-10-08",
    visualKey: "candle",
    backdropClass: "from-[#FAF7F2] via-[#F1F5F9] to-[#E8EEF5]",
    badge: "Restocking",
    description:
      "Hand-poured natural soy wax candle infused with calming white cedar, fresh linen, and subtle bergamot notes—housed in a reusable frosted ceramic vessel.",
    highlights: [
      "100% plant-derived soy wax with clean cotton wick",
      "Up to 45 hours even, low-soot fragrance burn",
      "Subtle calm notes of cedarwood, linen & bergamot",
      "Reusable minimalist ceramic jar after burn",
    ],
    specs: [
      { label: "Net Weight", value: "220g" },
      { label: "Burn Time", value: "Approx. 45 Hours" },
      { label: "Wax Type", value: "Natural Soy Wax" },
      { label: "Vessel", value: "Matte Ceramic Jar" },
      { label: "Origin", value: "Hand-poured in India" },
    ],
    sellerInfo: {
      name: "Northlight Studio",
      rating: 4.8,
      totalReviews: 520,
      location: "New Delhi, Delhi",
      responseTime: "Replies within 4 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-13-1",
        author: "Maya Rao",
        rating: 4,
        date: "19 Nov 2026",
        title: "Refined, non-overpowering scent",
        comment:
          "Smells clean and relaxing like a boutique hotel lobby. Hoping it restocks soon!",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "2e583f32-6e94-533a-add9-faf3b173b6a8",
    name: "Full-Grain Slim Bi-Fold Card Wallet",
    brand: "OpticEdge",
    seller: "OpticEdge Studio",
    category: "accessories",
    categoryLabel: "Accessories",
    price: 899,
    originalPrice: 1499,
    rating: 4.8,
    reviews: 176,
    inStock: true,
    isFeatured: false,
    dateAdded: "2026-10-12",
    visualKey: "wallet",
    backdropClass: "from-[#EEF2FF] via-[#F1F5F9] to-[#E8EEF5]",
    description:
      "Cut to eliminate pocket bulk, this slim bi-fold wallet holds up to 8 cards, folded currency, and features subtle built-in RFID blocking lining for everyday security.",
    highlights: [
      "Slim 9mm profile disappears neatly in front pockets",
      "6 card slots, hidden slip pocket & full-length note sleeve",
      "Integrated RFID-blocking protective inner layer",
      "Smooth stitched edge finishing with navy matte tone",
    ],
    specs: [
      { label: "Dimensions", value: "10.5 × 8.2 × 0.9 cm" },
      { label: "Capacity", value: "Up to 8 Cards + Bills" },
      { label: "RFID Protection", value: "Yes (13.56 MHz)" },
      { label: "Color", value: "Midnight Navy" },
      { label: "Warranty", value: "1 Year Stitching Warranty" },
    ],
    sellerInfo: {
      name: "OpticEdge Studio",
      rating: 4.7,
      totalReviews: 815,
      location: "Chandigarh",
      responseTime: "Replies within 3 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-14-1",
        author: "Aditya Verma",
        rating: 5,
        date: "05 Dec 2026",
        title: "Finally ditched my bulky wallet",
        comment:
          "Fits comfortably in tailored trousers and holds everything I actually carry daily.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "c631282b-a95e-597e-8c52-d47e03a499c5",
    name: "Daily Cloud Barrier Moisturizer Jar",
    brand: "PureLeaf",
    seller: "PureLeaf Botanics",
    category: "beauty",
    categoryLabel: "Beauty",
    price: 999,
    originalPrice: 1449,
    rating: 4.3,
    reviews: 88,
    inStock: true,
    isFeatured: false,
    dateAdded: "2026-09-14",
    visualKey: "cream",
    backdropClass: "from-[#FDF2F4] via-[#F1F5F9] to-[#F0F7FF]",
    description:
      "A whipped gel-cream moisturizer formulated with ceramides and oat extract to deliver weightless hydration while comforting dry or stressed skin barriers.",
    highlights: [
      "Ceramide + colloidal oat complex locks in hydration",
      "Fast-absorbing whipped cloud-gel texture",
      "Fragrance-free, paraben-free, vegan formulation",
      "Refillable frosted glass 50ml jar",
    ],
    specs: [
      { label: "Net Volume", value: "50 ml" },
      { label: "Texture", value: "Lightweight Gel-Cream" },
      { label: "Key Ingredients", value: "Ceramides, Oat, Squalane" },
      { label: "Skin Type", value: "Dry to Combination" },
      { label: "Shelf Life", value: "24 Months" },
    ],
    sellerInfo: {
      name: "PureLeaf Botanics",
      rating: 4.7,
      totalReviews: 890,
      location: "Hyderabad, Telangana",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-15-1",
        author: "Sana Sheikh",
        rating: 4,
        date: "26 Nov 2026",
        title: "Soothing under makeup",
        comment:
          "Feels cooling on application and layers seamlessly under daily SPF without pilling.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
  {
    id: "a8b4217a-dd0b-5184-9a8b-1139f8af4b21",
    name: "Creative Geometry Logic Puzzle Board",
    brand: "KiddoNest",
    seller: "KiddoNest Toys",
    category: "toys",
    categoryLabel: "Toys",
    price: 1149,
    originalPrice: 1799,
    rating: 4.8,
    reviews: 73,
    inStock: false,
    isFeatured: false,
    dateAdded: "2026-10-02",
    visualKey: "puzzle",
    backdropClass: "from-[#F0F9FF] via-[#F1F5F9] to-[#FBF6EC]",
    badge: "Restocking",
    description:
      "Screen-free wooden tangram and shape-sorting board with 24 graduated pattern cards designed to nurture focus, pattern recognition, and collaborative family play.",
    highlights: [
      "Solid wooden tray with 14 interlocking pastel pieces",
      "24 illustrated challenge cards from beginner to expert",
      "Develops spatial reasoning & problem-solving confidence",
      "Smooth non-toxic finish safe for ages 4+",
    ],
    specs: [
      { label: "Pieces", value: "14 Blocks + 24 Cards" },
      { label: "Board Size", value: "22 × 22 cm" },
      { label: "Material", value: "Smooth Beechwood" },
      { label: "Age Group", value: "4+ Years" },
      { label: "Safety", value: "BIS Certified" },
    ],
    sellerInfo: {
      name: "KiddoNest Toys",
      rating: 4.9,
      totalReviews: 630,
      location: "Kochi, Kerala",
      responseTime: "Replies within 2 hours",
      verified: true,
    },
    sampleReviews: [
      {
        id: "r-16-1",
        author: "Ritu Agarwal",
        rating: 5,
        date: "18 Nov 2026",
        title: "Fun for both kids and adults",
        comment:
          "The harder pattern cards actually make a fun evening brain teaser. Beautiful wooden craftsmanship.",
        verified: true,
      },
    ],
    galleryViews: DEFAULT_GALLERY_VIEWS,
  },
];

export const FEATURED_PRODUCTS: Product[] = PRODUCTS.filter(
  (product) => product.isFeatured
);

export const BRANDS: string[] = Array.from(
  new Set(PRODUCTS.map((product) => product.brand))
).sort();

export const PRICE_RANGE_PRESETS = [
  { id: "all", label: "All Prices", min: 0, max: 10000 },
  { id: "under-1000", label: "Under ₹1,000", min: 0, max: 1000 },
  { id: "1000-2500", label: "₹1,000 – ₹2,500", min: 1000, max: 2500 },
  { id: "2500-5000", label: "₹2,500 – ₹5,000", min: 2500, max: 5000 },
];

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "newest", label: "Newest" },
  { value: "rating", label: "Top Rated" },
];

export function getProductById(id: string): Product | undefined {
  const normalizedId = normalizeProductId(id);
  return PRODUCTS.find((product) => product.id === normalizedId);
}

export function getRelatedProducts(product: Product, limit = 4): Product[] {
  const sameCategory = PRODUCTS.filter(
    (item) => item.id !== product.id && item.category === product.category
  );
  const others = PRODUCTS.filter(
    (item) => item.id !== product.id && item.category !== product.category
  ).sort((a, b) => b.rating - a.rating);
  return [...sameCategory, ...others].slice(0, limit);
}

export const FREE_DELIVERY_THRESHOLD = 499;
export const STANDARD_DELIVERY_FEE = 49;

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function getDiscountPercent(price: number, originalPrice: number): number {
  if (originalPrice <= price) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}
