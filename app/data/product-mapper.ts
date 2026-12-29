import {
  CATEGORIES,
  isProductId,
  normalizeProductId,
  type CategoryId,
  type Product,
  type ProductCategoryId,
  type ProductGalleryView,
  type ProductId,
  type ProductReview,
  type ProductSpec,
  type ProductVisualKey,
  type SellerInfo,
} from "./marketplace";

/* -------------------------------------------------------------------------- */
/* Database row shapes (exact selected columns, never select-star)            */
/* -------------------------------------------------------------------------- */

export interface CategoryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  is_active: boolean;
}

export interface ProductRow {
  id: string;
  seller_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  short_description: string | null;
  price: number | string;
  compare_at_price: number | string | null;
  currency: string;
  status: string;
  attributes: unknown;
  tags: string[];
  created_at: string;
}

export interface ProductImageRow {
  id: string;
  product_id: string;
  url: string;
  alt_text: string | null;
  display_order: number;
  is_primary: boolean;
  created_at: string;
}

export interface ProductVariantRow {
  id: string;
  product_id: string;
  price: number | null;
  compare_at_price: number | null;
  is_active: boolean;
}

export interface PublicInventoryRow {
  product_id: string;
  variant_id: string | null;
  in_stock: boolean;
}

export interface PublicSellerStorefrontRow {
  id: string;
  business_name: string;
  business_description: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

export interface PublicProductReviewRow {
  id: string;
  product_id: string;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified_purchase: boolean;
  created_at: string;
  updated_at: string;
}

export type ReviewRatingRow = Pick<
  PublicProductReviewRow,
  "product_id" | "rating"
>;

/* -------------------------------------------------------------------------- */
/* Public constants and approved fallbacks                                    */
/* -------------------------------------------------------------------------- */

export const FALLBACK_BRAND = "Unbranded";
export const FALLBACK_CATEGORY_ID: ProductCategoryId = "other";
export const FALLBACK_CATEGORY_LABEL = "Other";
export const SUPPORTED_CURRENCY = "INR";
export const NEW_BADGE_WINDOW_DAYS = 30;
export const DEFAULT_SAMPLE_REVIEW_LIMIT = 10;
export const FEATURED_PRODUCTS_LIMIT = 8;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_BRAND_LENGTH = 80;
const MAX_BADGE_LENGTH = 40;
const MAX_NAME_LENGTH = 200;
const MAX_LOCATION_PART_LENGTH = 120;
const MAX_IMAGE_URL_LENGTH = 2048;
const MAX_HIGHLIGHTS = 12;
const MAX_HIGHLIGHT_LENGTH = 300;
const MAX_SPECS = 20;
const MAX_SPEC_LABEL_LENGTH = 100;
const MAX_SPEC_VALUE_LENGTH = 500;

const CANONICAL_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const NON_NEGATIVE_DECIMAL_PATTERN = /^(?:\d+\.?\d*|\.\d+)$/;

const MONTH_ABBREVIATIONS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const UNAVAILABLE_SELLER_LOCATION = "Location unavailable";

export const DEFAULT_GALLERY_VIEWS: readonly ProductGalleryView[] = [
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

/** Fixed, predefined visual keys keyed by storefront category. */
const VISUAL_KEY_BY_CATEGORY: ReadonlyMap<ProductCategoryId, ProductVisualKey> =
  new Map<ProductCategoryId, ProductVisualKey>([
    ["electronics", "headphones"],
    ["fashion", "handbag"],
    ["home-living", "lamp"],
    ["beauty", "skincare"],
    ["sports", "sneaker"],
    ["books", "book"],
    ["toys", "blocks"],
    ["accessories", "sunglasses"],
    ["other", "headphones"],
  ]);

const DEFAULT_VISUAL_KEY: ProductVisualKey = "headphones";

/** Fixed Tailwind class palette; never assembled from database text. */
const BACKDROP_CLASS_BY_CATEGORY: ReadonlyMap<ProductCategoryId, string> = new Map<
  ProductCategoryId,
  string
>([
  ["electronics", "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"],
  ["fashion", "from-[#EEF2F6] via-[#F1F5F9] to-[#E8F0FE]"],
  ["home-living", "from-[#FAF7F2] via-[#F1F5F9] to-[#E8EEF5]"],
  ["beauty", "from-[#FDF2F4] via-[#F1F5F9] to-[#F0F7FF]"],
  ["sports", "from-[#ECF4F2] via-[#F1F5F9] to-[#E8F0FE]"],
  ["books", "from-[#FBF7EE] via-[#F1F5F9] to-[#EEF2F6]"],
  ["toys", "from-[#F0F9FF] via-[#F1F5F9] to-[#FBF6EC]"],
  ["accessories", "from-[#EEF2FF] via-[#F1F5F9] to-[#E8EEF5]"],
  ["other", "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"],
]);

const DEFAULT_BACKDROP_CLASS = BACKDROP_CLASS_BY_CATEGORY.get("other")!;

/* -------------------------------------------------------------------------- */
/* Small pure helpers                                                         */
/* -------------------------------------------------------------------------- */

function asPlainObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const milliseconds = Date.parse(trimmed);
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

/**
 * Parse a finite non-negative number from a Supabase numeric value, which may
 * arrive as a number or a decimal string. Rejects empty/whitespace strings,
 * negative values, NaN, Infinity, and non-numeric strings.
 */
function parseNonNegativeNumber(value: unknown): number | null {
  let numericValue: number;

  if (typeof value === "number") {
    numericValue = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (!NON_NEGATIVE_DECIMAL_PATTERN.test(trimmed)) return null;
    numericValue = Number(trimmed);
  } else {
    return null;
  }

  if (!Number.isFinite(numericValue) || numericValue < 0) return null;
  return numericValue === 0 ? 0 : numericValue;
}

function cleanSingleLine(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length === 0 || cleaned.length > maxLength) return null;
  return cleaned;
}

function compareStringsAscending(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isCanonicalUuid(value: unknown): value is string {
  return typeof value === "string" && CANONICAL_UUID_PATTERN.test(value);
}

/** True only for a canonical lowercase UUID product identifier. */
export function isCanonicalProductId(value: unknown): value is ProductId {
  return (
    typeof value === "string" &&
    value === normalizeProductId(value) &&
    isProductId(value)
  );
}

function getDefaultGalleryViews(): ProductGalleryView[] {
  return DEFAULT_GALLERY_VIEWS.map((view) => ({ ...view }));
}

/* -------------------------------------------------------------------------- */
/* Attributes (untrusted jsonb) validation                                    */
/* -------------------------------------------------------------------------- */

export function extractBrand(attributes: unknown): string {
  const parsed = asPlainObject(attributes);
  if (!parsed) return FALLBACK_BRAND;
  return cleanSingleLine(parsed.brand, MAX_BRAND_LENGTH) ?? FALLBACK_BRAND;
}

/**
 * Collect unique brand filter options from mapped products. The fallback
 * "Unbranded" value is intentionally excluded from filter options.
 */
export function getBrandFilterOptions(
  products: readonly Pick<Product, "brand">[]
): string[] {
  const brands = new Set<string>();
  for (const product of products) {
    const brand = cleanSingleLine(product?.brand, MAX_BRAND_LENGTH);
    if (brand === null || brand === FALLBACK_BRAND) continue;
    brands.add(brand);
  }
  return Array.from(brands).sort(compareStringsAscending);
}

export function extractFeaturedMarker(attributes: unknown): boolean {
  const parsed = asPlainObject(attributes);
  return parsed?.featured === true;
}

export function extractEditorialBadge(attributes: unknown): string | undefined {
  const parsed = asPlainObject(attributes);
  if (!parsed) return undefined;
  return cleanSingleLine(parsed.badge, MAX_BADGE_LENGTH) ?? undefined;
}

export function extractHighlights(attributes: unknown): string[] {
  const parsed = asPlainObject(attributes);
  if (!parsed || !Array.isArray(parsed.highlights)) return [];

  const highlights: string[] = [];
  const seen = new Set<string>();

  for (const entry of parsed.highlights) {
    if (highlights.length >= MAX_HIGHLIGHTS) break;
    const cleaned = cleanSingleLine(entry, MAX_HIGHLIGHT_LENGTH);
    if (cleaned === null || seen.has(cleaned)) continue;
    seen.add(cleaned);
    highlights.push(cleaned);
  }

  return highlights;
}

export function extractSpecs(attributes: unknown): ProductSpec[] {
  const parsed = asPlainObject(attributes);
  if (!parsed || !Array.isArray(parsed.specs)) return [];

  const specs: ProductSpec[] = [];
  const seenLabels = new Set<string>();

  for (const entry of parsed.specs) {
    if (specs.length >= MAX_SPECS) break;
    const record = asPlainObject(entry);
    if (!record) continue;

    const label = cleanSingleLine(record.label, MAX_SPEC_LABEL_LENGTH);
    const value = cleanSingleLine(record.value, MAX_SPEC_VALUE_LENGTH);
    if (label === null || value === null || seenLabels.has(label)) continue;

    seenLabels.add(label);
    specs.push({ label, value });
  }

  return specs;
}

/* -------------------------------------------------------------------------- */
/* Pricing                                                                    */
/* -------------------------------------------------------------------------- */

export interface NormalizedPricePair {
  price: number;
  originalPrice: number;
}

/**
 * Validate the current price and normalize compare-at price. Valid numeric
 * strings from Supabase are parsed. A missing, malformed, lower, or equal
 * compare-at price produces originalPrice = price so no misleading discount
 * is ever displayed.
 */
export function normalizePricePair(
  price: unknown,
  compareAtPrice: unknown
): NormalizedPricePair | null {
  const normalizedPrice = parseNonNegativeNumber(price);
  if (normalizedPrice === null) return null;

  const parsedCompareAt = parseNonNegativeNumber(compareAtPrice);
  const validCompareAt =
    parsedCompareAt !== null && parsedCompareAt >= normalizedPrice;

  return {
    price: normalizedPrice,
    originalPrice: validCompareAt ? parsedCompareAt : normalizedPrice,
  };
}

export function isSupportedCurrency(currency: unknown): currency is "INR" {
  return currency === SUPPORTED_CURRENCY;
}

/* -------------------------------------------------------------------------- */
/* Categories                                                                 */
/* -------------------------------------------------------------------------- */

export interface ResolvedCategory {
  category: ProductCategoryId;
  categoryLabel: string;
}

export function getCategoryLabel(category: ProductCategoryId): string {
  return (
    CATEGORIES.find((candidate) => candidate.id === category)?.name ??
    FALLBACK_CATEGORY_LABEL
  );
}

function isStorefrontCategoryId(value: string): value is CategoryId {
  return CATEGORIES.some((category) => category.id === value);
}

const FALLBACK_RESOLVED_CATEGORY: ResolvedCategory = {
  category: FALLBACK_CATEGORY_ID,
  categoryLabel: FALLBACK_CATEGORY_LABEL,
};

function getFallbackResolvedCategory(): ResolvedCategory {
  return { ...FALLBACK_RESOLVED_CATEGORY };
}

/**
 * Resolve a category UUID to a storefront category by walking up the category
 * hierarchy to its active root and matching one of the eight storefront slugs.
 * Missing, inactive, duplicate/ambiguous, broken, cyclic, or unmapped
 * hierarchies fall back to "other" without dropping the product.
 */
export function resolveCategory(
  categoryId: string | null | undefined,
  categories: readonly CategoryRow[]
): ResolvedCategory {
  if (typeof categoryId !== "string" || categoryId.length === 0) {
    return getFallbackResolvedCategory();
  }

  // A null map entry marks an ambiguous duplicate category ID.
  const byId = new Map<string, CategoryRow | null>();
  for (const category of categories) {
    if (category && typeof category.id === "string") {
      if (byId.has(category.id)) {
        byId.set(category.id, null);
      } else {
        byId.set(category.id, category);
      }
    }
  }

  let current = byId.get(categoryId);
  if (!current) return getFallbackResolvedCategory();

  const visited = new Set<string>();

  while (current) {
    if (visited.has(current.id)) return getFallbackResolvedCategory();
    visited.add(current.id);

    if (current.is_active !== true) return getFallbackResolvedCategory();

    if (current.parent_id === null || current.parent_id === undefined) {
      const rootSlug =
        typeof current.slug === "string" ? current.slug.trim() : "";
      if (!isStorefrontCategoryId(rootSlug)) {
        return getFallbackResolvedCategory();
      }
      return {
        category: rootSlug,
        categoryLabel: getCategoryLabel(rootSlug),
      };
    }

    if (typeof current.parent_id !== "string") {
      return getFallbackResolvedCategory();
    }

    const parent = byId.get(current.parent_id);
    if (!parent) return getFallbackResolvedCategory();
    current = parent;
  }

  return getFallbackResolvedCategory();
}

/* -------------------------------------------------------------------------- */
/* Product validation                                                         */
/* -------------------------------------------------------------------------- */

export type ProductRowValidationError =
  | "invalid_product_row"
  | "invalid_product_id"
  | "invalid_seller_id"
  | "invalid_product_name"
  | "invalid_price"
  | "unsupported_currency"
  | "product_not_active"
  | "invalid_created_at";

export interface ProductRowValidationResult {
  valid: boolean;
  errors: ProductRowValidationError[];
}

function normalizeProductName(value: unknown): string | null {
  return cleanSingleLine(value, MAX_NAME_LENGTH);
}

/** Validate the invariants required to map a product row safely. */
export function validateProductRow(row: unknown): ProductRowValidationResult {
  const candidate = asPlainObject(row);
  if (!candidate) {
    return { valid: false, errors: ["invalid_product_row"] };
  }

  const errors: ProductRowValidationError[] = [];

  if (!isCanonicalUuid(candidate.id)) errors.push("invalid_product_id");
  if (!isCanonicalUuid(candidate.seller_id)) errors.push("invalid_seller_id");
  if (normalizeProductName(candidate.name) === null) {
    errors.push("invalid_product_name");
  }
  if (parseNonNegativeNumber(candidate.price) === null) {
    errors.push("invalid_price");
  }
  if (!isSupportedCurrency(candidate.currency)) errors.push("unsupported_currency");
  if (candidate.status !== "active") errors.push("product_not_active");
  if (parseTimestamp(candidate.created_at) === null) {
    errors.push("invalid_created_at");
  }

  return { valid: errors.length === 0, errors };
}

/* -------------------------------------------------------------------------- */
/* New / badge derivation                                                     */
/* -------------------------------------------------------------------------- */

/** True when created_at is not in the future and within the approved window. */
export function isProductNew(
  createdAt: unknown,
  now: Date = new Date()
): boolean {
  const createdMs = parseTimestamp(createdAt);
  const nowMs = now.getTime();
  if (createdMs === null || !Number.isFinite(nowMs)) return false;

  const age = nowMs - createdMs;
  return age >= 0 && age <= NEW_BADGE_WINDOW_DAYS * MS_PER_DAY;
}

export interface BadgeDerivationInput {
  attributes: unknown;
  createdAt: string;
  inStock: boolean;
  now?: Date;
}

/**
 * Editorial attributes.badge wins; otherwise a product created within the last
 * 30 days gets "New". Out-of-stock products never show a badge, and no other
 * editorial claim is ever invented.
 */
export function deriveBadge(input: BadgeDerivationInput): string | undefined {
  if (input.inStock !== true) return undefined;

  const editorial = extractEditorialBadge(input.attributes);
  if (editorial) return editorial;

  return isProductNew(input.createdAt, input.now) ? "New" : undefined;
}

/* -------------------------------------------------------------------------- */
/* Inventory                                                                  */
/* -------------------------------------------------------------------------- */

export interface InventorySummary {
  inStock: boolean;
  variantStock: Record<string, boolean>;
}

/**
 * Aggregate public inventory rows for one product.
 * - A product-level row (variant_id null) takes priority as the product truth.
 * - Otherwise the product is in stock when any active variant is in stock.
 * - Zero rows (or only inactive/mismatched variants) means out of stock.
 */
export function aggregateInventory(
  productId: string,
  inventory: readonly PublicInventoryRow[],
  variants: readonly ProductVariantRow[]
): InventorySummary {
  const variantStock: Record<string, boolean> = {};
  if (!isCanonicalUuid(productId)) {
    return { inStock: false, variantStock };
  }

  const productInventory = inventory.filter(
    (row) =>
      row &&
      row.product_id === productId &&
      typeof row.in_stock === "boolean"
  );

  const activeVariantIds = new Set<string>();
  for (const variant of variants) {
    if (
      variant &&
      variant.product_id === productId &&
      variant.is_active === true &&
      isCanonicalUuid(variant.id)
    ) {
      activeVariantIds.add(variant.id);
      variantStock[variant.id] = false;
    }
  }

  for (const row of productInventory) {
    if (typeof row.variant_id !== "string") continue;
    if (!activeVariantIds.has(row.variant_id)) continue;
    if (row.in_stock === true) {
      variantStock[row.variant_id] = true;
    }
  }

  const productLevelRows = productInventory.filter(
    (row) => row.variant_id === null
  );

  if (productLevelRows.length > 0) {
    return {
      inStock: productLevelRows.some((row) => row.in_stock === true),
      variantStock,
    };
  }

  const inStock = Array.from(activeVariantIds).some(
    (variantId) => variantStock[variantId] === true
  );
  return { inStock, variantStock };
}

/* -------------------------------------------------------------------------- */
/* Images                                                                     */
/* -------------------------------------------------------------------------- */

const LOCAL_IMAGE_ORIGIN = "https://shopsphere.invalid";

/**
 * Validate an image URL before it can reach next/image.
 * Accepts only absolute https URLs (without embedded credentials) or
 * same-origin root-relative paths ("/images/..."). Everything else is rejected.
 */
export function sanitizeImageUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;

  const candidate = value.trim();
  if (candidate.length === 0 || candidate.length > MAX_IMAGE_URL_LENGTH) {
    return undefined;
  }
  if (/[\s\u0000-\u001F\u007F]/.test(candidate)) return undefined;
  if (candidate.includes("\\")) return undefined;

  if (candidate.startsWith("/")) {
    if (candidate.startsWith("//")) return undefined;
    try {
      const parsed = new URL(candidate, LOCAL_IMAGE_ORIGIN);
      if (parsed.origin !== LOCAL_IMAGE_ORIGIN) return undefined;
      return candidate;
    } catch {
      return undefined;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== "https:") return undefined;
  if (parsed.hostname.length === 0) return undefined;
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    return undefined;
  }

  return candidate;
}

function getImageOrderValue(image: ProductImageRow): number {
  return typeof image.display_order === "number" &&
    Number.isFinite(image.display_order) &&
    image.display_order >= 0
    ? image.display_order
    : Number.MAX_SAFE_INTEGER;
}

function compareImageRows(a: ProductImageRow, b: ProductImageRow): number {
  if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;

  const orderDifference = getImageOrderValue(a) - getImageOrderValue(b);
  if (orderDifference !== 0) return orderDifference;

  const aCreated = parseTimestamp(a.created_at);
  const bCreated = parseTimestamp(b.created_at);
  if (aCreated !== null && bCreated !== null && aCreated !== bCreated) {
    return aCreated - bCreated;
  }
  if (aCreated === null && bCreated !== null) return 1;
  if (aCreated !== null && bCreated === null) return -1;

  return compareStringsAscending(String(a.id), String(b.id));
}

/**
 * Return renderable images ordered primary first, then display_order,
 * created_at, and id ascending. Invalid URLs and other products are excluded.
 */
export function orderProductImages(
  images: readonly ProductImageRow[],
  productId?: string
): ProductImageRow[] {
  return images
    .filter((image) => {
      if (!image || typeof image !== "object") return false;
      if (productId !== undefined && image.product_id !== productId) {
        return false;
      }
      return sanitizeImageUrl(image.url) !== undefined;
    })
    .sort(compareImageRows);
}

export function selectPrimaryImage(
  images: readonly ProductImageRow[],
  productId?: string
): ProductImageRow | undefined {
  return orderProductImages(images, productId)[0];
}

export function selectPrimaryImageUrl(
  images: readonly ProductImageRow[],
  productId?: string
): string | undefined {
  const primary = selectPrimaryImage(images, productId);
  return primary ? sanitizeImageUrl(primary.url) : undefined;
}

/* -------------------------------------------------------------------------- */
/* Visual presentation fallbacks                                              */
/* -------------------------------------------------------------------------- */

export function selectVisualKey(
  category: ProductCategoryId
): ProductVisualKey {
  return VISUAL_KEY_BY_CATEGORY.get(category) ?? DEFAULT_VISUAL_KEY;
}

export function selectBackdropClass(category: ProductCategoryId): string {
  return BACKDROP_CLASS_BY_CATEGORY.get(category) ?? DEFAULT_BACKDROP_CLASS;
}

/* -------------------------------------------------------------------------- */
/* Seller                                                                     */
/* -------------------------------------------------------------------------- */

function normalizeLocationPart(value: unknown): string | null {
  return cleanSingleLine(value, MAX_LOCATION_PART_LENGTH);
}

/**
 * Map a public_seller_storefronts row (approved sellers only). Presence in the
 * view is the only source of the verified flag. Public rating, store review
 * count, and response time are unavailable and mapped to neutral sentinels
 * (0, 0, "") that the UI must hide when displaying live data.
 */
export function mapSellerInfo(
  seller: PublicSellerStorefrontRow | null | undefined,
  expectedSellerId?: string
): SellerInfo | null {
  if (!seller || !isCanonicalUuid(seller.id)) return null;
  if (expectedSellerId !== undefined && seller.id !== expectedSellerId) {
    return null;
  }

  const name = cleanSingleLine(seller.business_name, 150);
  if (name === null) return null;

  const locationParts = [
    normalizeLocationPart(seller.city),
    normalizeLocationPart(seller.state),
    normalizeLocationPart(seller.country),
  ].filter((part): part is string => part !== null);

  const location =
    locationParts.length > 0
      ? locationParts.join(", ")
      : UNAVAILABLE_SELLER_LOCATION;

  return {
    name,
    rating: 0,
    totalReviews: 0,
    location,
    responseTime: "",
    verified: true,
  };
}

/* -------------------------------------------------------------------------- */
/* Reviews                                                                    */
/* -------------------------------------------------------------------------- */

export interface ReviewAggregate {
  rating: number;
  reviews: number;
}

function isValidReviewRating(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

/**
 * Average published review ratings (rounded to one decimal) and count them.
 * Invalid ratings are ignored; an optional productId scopes the calculation.
 * No reviews yields { rating: 0, reviews: 0 }.
 */
export function aggregateReviews(
  reviews: readonly ReviewRatingRow[],
  productId?: string
): ReviewAggregate {
  let count = 0;
  let sum = 0;

  for (const review of reviews) {
    if (!review) continue;
    if (productId !== undefined && review.product_id !== productId) continue;
    if (!isValidReviewRating(review.rating)) continue;
    count += 1;
    sum += review.rating;
  }

  if (count === 0) return { rating: 0, reviews: 0 };

  return {
    rating: Math.round((sum / count) * 10) / 10,
    reviews: count,
  };
}

function formatReviewDate(timestamp: unknown): string | null {
  const milliseconds = parseTimestamp(timestamp);
  if (milliseconds === null) return null;

  const date = new Date(milliseconds);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = MONTH_ABBREVIATIONS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Map a public_product_reviews row. Reviewer identity is not exposed publicly,
 * so verified reviewers become "Verified Buyer" and other reviewers become
 * "ShopSphere Customer".
 */
export function mapPublicReview(
  row: PublicProductReviewRow
): ProductReview | null {
  if (!row || !isCanonicalUuid(row.id)) return null;
  if (!isValidReviewRating(row.rating)) return null;

  const date = formatReviewDate(row.created_at);
  if (date === null) return null;

  const verified = row.is_verified_purchase === true;
  const title = typeof row.title === "string" ? row.title.trim() : "";
  const comment = typeof row.body === "string" ? row.body.trim() : "";

  return {
    id: row.id,
    author: verified ? "Verified Buyer" : "ShopSphere Customer",
    rating: row.rating,
    date,
    title,
    comment,
    verified,
  };
}

export interface SampleReviewMappingOptions {
  productId?: string;
  limit?: number;
}

/**
 * Map published review rows for product-detail cards, newest first with a
 * stable id tie-breaker. Invalid rows are skipped.
 */
export function mapSampleReviews(
  reviews: readonly PublicProductReviewRow[],
  options: SampleReviewMappingOptions = {}
): ProductReview[] {
  const { productId, limit } = options;

  const candidates: Array<{
    mapped: ProductReview;
    createdAt: number;
    sourceId: string;
  }> = [];

  for (const row of reviews) {
    if (!row) continue;
    if (productId !== undefined && row.product_id !== productId) continue;
    const mapped = mapPublicReview(row);
    if (!mapped) continue;
    const createdAt = parseTimestamp(row.created_at);
    if (createdAt === null) continue;
    candidates.push({ mapped, createdAt, sourceId: row.id });
  }

  candidates.sort(
    (a, b) =>
      b.createdAt - a.createdAt || compareStringsAscending(a.sourceId, b.sourceId)
  );

  const limited =
    limit === undefined
      ? candidates
      : candidates.slice(
          0,
          Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0
        );

  return limited.map((candidate) => candidate.mapped);
}

/* -------------------------------------------------------------------------- */
/* Featured ordering and selection                                            */
/* -------------------------------------------------------------------------- */

export function compareFeaturedProducts(a: Product, b: Product): number {
  if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
  if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
  if (a.rating !== b.rating) return b.rating - a.rating;
  if (a.reviews !== b.reviews) return b.reviews - a.reviews;

  const aDate = parseTimestamp(a.dateAdded);
  const bDate = parseTimestamp(b.dateAdded);
  if (aDate !== null && bDate !== null && aDate !== bDate) {
    return bDate - aDate;
  }
  if (aDate === null && bDate !== null) return 1;
  if (aDate !== null && bDate === null) return -1;

  return compareStringsAscending(a.id, b.id);
}

export function sortProductsByFeaturedOrder(
  products: readonly Product[]
): Product[] {
  return [...products].sort(compareFeaturedProducts);
}

/**
 * Homepage featured selection: if any product has the explicit featured marker,
 * return only marked products in deterministic order; otherwise return the top
 * products by the fallback order. Catalog sorting uses
 * sortProductsByFeaturedOrder and never hides products.
 */
export function selectFeaturedProducts(
  products: readonly Product[],
  limit: number = FEATURED_PRODUCTS_LIMIT
): Product[] {
  const safeLimit =
    Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  if (safeLimit === 0) return [];

  const sorted = sortProductsByFeaturedOrder(products);
  const marked = sorted.filter((product) => product.isFeatured === true);
  const pool = marked.length > 0 ? marked : sorted;
  return pool.slice(0, safeLimit);
}

/* -------------------------------------------------------------------------- */
/* Product mapper                                                             */
/* -------------------------------------------------------------------------- */

export interface ProductMappingContext {
  categories: readonly CategoryRow[];
  /** Matching row from public_seller_storefronts for the product's seller_id. */
  seller?: PublicSellerStorefrontRow | null;
  images?: readonly ProductImageRow[];
  variants?: readonly ProductVariantRow[];
  inventory?: readonly PublicInventoryRow[];
  /** Published review ratings used for the average/count (bounded per page). */
  reviewRatings?: readonly ReviewRatingRow[];
  /** Published review rows used for sample review cards (bounded per page). */
  sampleReviews?: readonly PublicProductReviewRow[];
  sampleReviewLimit?: number;
  now?: Date;
}

/**
 * Validate and map one Supabase product row plus its related public rows into
 * the existing frontend Product shape. Returns null when required invariants
 * fail (invalid id/name/price/currency/status/date, or missing approved seller
 * storefront) so a malformed row is skipped instead of crashing the catalog.
 */
export function mapProductRow(
  row: unknown,
  context: ProductMappingContext
): Product | null {
  if (!validateProductRow(row).valid) return null;
  const productRow = row as ProductRow;

  const name = normalizeProductName(productRow.name);
  const createdAtMs = parseTimestamp(productRow.created_at);
  if (name === null || createdAtMs === null) return null;

  const sellerInfo = mapSellerInfo(context.seller, productRow.seller_id);
  if (!sellerInfo) return null;

  const prices = normalizePricePair(
    productRow.price,
    productRow.compare_at_price
  );
  if (!prices) return null;

  const { category, categoryLabel } = resolveCategory(
    productRow.category_id,
    context.categories
  );

  const inventory = aggregateInventory(
    productRow.id,
    context.inventory ?? [],
    context.variants ?? []
  );
  const reviewSummary = aggregateReviews(
    context.reviewRatings ?? [],
    productRow.id
  );
  const sampleReviews = mapSampleReviews(context.sampleReviews ?? [], {
    productId: productRow.id,
    limit: context.sampleReviewLimit ?? DEFAULT_SAMPLE_REVIEW_LIMIT,
  });

  const now = context.now ?? new Date();
  const isNew = isProductNew(productRow.created_at, now);
  const badge = deriveBadge({
    attributes: productRow.attributes,
    createdAt: productRow.created_at,
    inStock: inventory.inStock,
    now,
  });
  const imageSrc = selectPrimaryImageUrl(
    context.images ?? [],
    productRow.id
  );

  const description =
    typeof productRow.description === "string" &&
    productRow.description.trim().length > 0
      ? productRow.description.trim()
      : typeof productRow.short_description === "string"
      ? productRow.short_description.trim()
      : "";

  const product: Product = {
    id: productRow.id,
    name,
    brand: extractBrand(productRow.attributes),
    seller: sellerInfo.name,
    category,
    categoryLabel,
    price: prices.price,
    originalPrice: prices.originalPrice,
    rating: reviewSummary.rating,
    reviews: reviewSummary.reviews,
    inStock: inventory.inStock,
    isFeatured: extractFeaturedMarker(productRow.attributes),
    isNew,
    dateAdded: new Date(createdAtMs).toISOString(),
    visualKey: selectVisualKey(category),
    ...(imageSrc !== undefined ? { imageSrc } : {}),
    backdropClass: selectBackdropClass(category),
    ...(badge !== undefined ? { badge } : {}),
    description,
    highlights: extractHighlights(productRow.attributes),
    specs: extractSpecs(productRow.attributes),
    sellerInfo,
    sampleReviews,
    galleryViews: getDefaultGalleryViews(),
  };

  return product;
}
