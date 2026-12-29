import {
  CATEGORIES,
  type Product,
  type ProductCategoryId,
  type ProductGalleryView,
  type ProductId,
  type SellerInfo,
} from "./marketplace";
import {
  FALLBACK_BRAND,
  FALLBACK_CATEGORY_ID,
  FALLBACK_CATEGORY_LABEL,
  deriveBadge,
  getCategoryLabel,
  isCanonicalProductId,
  isProductNew,
  isSupportedCurrency,
  normalizePricePair,
  sanitizeImageUrl,
  selectBackdropClass,
  selectVisualKey,
} from "./product-mapper";

/* -------------------------------------------------------------------------- */
/* Public catalog view row shape (exact columns from the view)                */
/* -------------------------------------------------------------------------- */

/**
 * One row from public.public_catalog_products. Numeric columns are typed as
 * number | string because PostgREST may return PostgreSQL numeric values as
 * decimal strings. search_text is optional here because product mapping does
 * not need it; listing queries can use it for filtering without selecting it.
 */
export interface CatalogViewRow {
  id: string;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  storefront_category_slug: string;
  storefront_category_label: string;
  name: string;
  slug: string | null;
  description: string | null;
  short_description: string | null;
  price: number | string;
  compare_at_price: number | string | null;
  currency: string;
  brand: string;
  is_featured: boolean;
  created_at: string;
  updated_at: string | null;
  seller_business_name: string;
  seller_city: string | null;
  seller_state: string | null;
  seller_country: string | null;
  primary_image_url: string | null;
  primary_image_display_order: number | null;
  primary_image_is_primary: boolean | null;
  rating: number | string;
  review_count: number | string;
  in_stock: boolean;
  search_text?: string;
}

const MAX_NAME_LENGTH = 200;
const MAX_BRAND_LENGTH = 80;
const MAX_SELLER_NAME_LENGTH = 150;
const MAX_LOCATION_PART_LENGTH = 120;
const UNAVAILABLE_SELLER_LOCATION = "Location unavailable";
const NON_NEGATIVE_DECIMAL_PATTERN = /^(?:\d+\.?\d*|\.\d+)$/;
const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/;

/**
 * Strict ISO-8601 timestamp shape emitted by PostgreSQL/PostgREST for
 * timestamptz values: a full date and time with a required Z or ±HH:MM offset
 * and up to microsecond precision. A timezone is required so parsing never
 * depends on the server's local timezone.
 */
const POSTGRES_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/;

/* -------------------------------------------------------------------------- */
/* Small pure validation helpers                                              */
/* -------------------------------------------------------------------------- */

function asPlainObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function getDaysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

/**
 * Parse a strict PostgreSQL ISO timestamp. Rejects locale formats, date-only
 * values, missing or invalid timezone offsets, impossible calendar dates, and
 * out-of-range time components instead of letting Date.parse normalize them.
 */
function parseTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (candidate.length === 0) return null;

  const match = POSTGRES_TIMESTAMP_PATTERN.exec(candidate);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const zone = match[8];

  if (month < 1 || month > 12) return null;
  if (day < 1 || day > getDaysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  if (zone !== "Z") {
    const sign = zone[0];
    const zoneHour = Number(zone.slice(1, 3));
    const zoneMinute = Number(zone.slice(4, 6));
    // PostgreSQL accepts UTC offsets from -15:59:59 through +15:59:59.
    if (
      (sign !== "+" && sign !== "-") ||
      zoneHour > 15 ||
      zoneMinute > 59
    ) {
      return null;
    }
  }

  const milliseconds = Date.parse(candidate);
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

function parseNonNegativeDecimal(value: unknown): number | null {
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

function parseNonNegativeInteger(value: unknown): number | null {
  let numericValue: number;

  if (typeof value === "number") {
    numericValue = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (!NON_NEGATIVE_INTEGER_PATTERN.test(trimmed)) return null;
    numericValue = Number(trimmed);
  } else {
    return null;
  }

  if (!Number.isSafeInteger(numericValue) || numericValue < 0) return null;
  return numericValue;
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

function mapDescription(row: CatalogViewRow): string {
  const read = (value: unknown): string =>
    typeof value === "string" ? value.replace(/\u0000/g, "").trim() : "";

  return read(row.description) || read(row.short_description);
}

function normalizeRating(value: unknown): number {
  const parsed = parseNonNegativeDecimal(value);
  if (parsed === null || parsed > 5) return 0;
  return Math.round(parsed * 10) / 10;
}

function resolveStorefrontCategory(value: unknown): ProductCategoryId {
  if (typeof value !== "string") return FALLBACK_CATEGORY_ID;
  const match = CATEGORIES.find((category) => category.id === value);
  return match ? match.id : FALLBACK_CATEGORY_ID;
}

/* -------------------------------------------------------------------------- */
/* Row validation                                                             */
/* -------------------------------------------------------------------------- */

export type CatalogRowValidationError =
  | "invalid_catalog_row"
  | "invalid_product_id"
  | "invalid_product_name"
  | "invalid_price"
  | "unsupported_currency"
  | "invalid_created_at"
  | "invalid_updated_at"
  | "invalid_seller_name";

export interface CatalogRowValidationResult {
  valid: boolean;
  errors: CatalogRowValidationError[];
}

/**
 * Validate the required invariants of a public_catalog_products row.
 *
 * Missing or unsafe optional fields (image URL, brand, category, rating,
 * review count, location) do not invalidate the row; the mapper uses honest
 * neutral fallbacks for those fields instead.
 */
export function validateCatalogRow(row: unknown): CatalogRowValidationResult {
  const candidate = asPlainObject(row);
  if (!candidate) {
    return { valid: false, errors: ["invalid_catalog_row"] };
  }

  const errors: CatalogRowValidationError[] = [];

  if (!isCanonicalProductId(candidate.id)) {
    errors.push("invalid_product_id");
  }
  if (cleanSingleLine(candidate.name, MAX_NAME_LENGTH) === null) {
    errors.push("invalid_product_name");
  }
  if (normalizePricePair(candidate.price, candidate.compare_at_price) === null) {
    errors.push("invalid_price");
  }
  if (!isSupportedCurrency(candidate.currency)) {
    errors.push("unsupported_currency");
  }
  if (parseTimestamp(candidate.created_at) === null) {
    errors.push("invalid_created_at");
  }
  if (
    candidate.updated_at !== undefined &&
    candidate.updated_at !== null &&
    parseTimestamp(candidate.updated_at) === null
  ) {
    errors.push("invalid_updated_at");
  }
  if (
    cleanSingleLine(candidate.seller_business_name, MAX_SELLER_NAME_LENGTH) ===
    null
  ) {
    errors.push("invalid_seller_name");
  }

  return { valid: errors.length === 0, errors };
}

/* -------------------------------------------------------------------------- */
/* Catalog row mapper                                                         */
/* -------------------------------------------------------------------------- */

function mapCatalogSellerInfo(row: CatalogViewRow, name: string): SellerInfo {
  const locationParts = [
    cleanSingleLine(row.seller_city, MAX_LOCATION_PART_LENGTH),
    cleanSingleLine(row.seller_state, MAX_LOCATION_PART_LENGTH),
    cleanSingleLine(row.seller_country, MAX_LOCATION_PART_LENGTH),
  ].filter((part): part is string => part !== null);

  return {
    name,
    rating: 0,
    totalReviews: 0,
    location:
      locationParts.length > 0
        ? locationParts.join(", ")
        : UNAVAILABLE_SELLER_LOCATION,
    responseTime: "",
    verified: true,
  };
}

function buildCatalogGalleryViews(
  category: ProductCategoryId,
  hasImage: boolean
): ProductGalleryView[] {
  return [
    {
      id: "primary",
      label: hasImage ? "Product Image" : "Product Preview",
      frameClass: selectBackdropClass(category),
      imageClass: "object-cover object-center scale-100",
    },
  ];
}

export interface CatalogProductMappingOptions {
  now?: Date;
}

/**
 * Map one public_catalog_products row to the existing Product shape.
 *
 * - Returns null for malformed required fields instead of throwing.
 * - Seller rating, seller review count, and response time are unavailable in
 *   the view and use neutral sentinels (0, 0, "") that the UI must hide.
 * - Only the single primary image is mapped; galleryViews contains one honest
 *   presentation slot and never invents additional product images.
 * - Highlights, specs, and individual review rows are not exposed by the view
 *   and are mapped to empty arrays.
 */
export function mapCatalogProductRow(
  row: unknown,
  options: CatalogProductMappingOptions = {}
): Product | null {
  if (!validateCatalogRow(row).valid) return null;

  const catalogRow = row as CatalogViewRow;
  const name = cleanSingleLine(catalogRow.name, MAX_NAME_LENGTH);
  const sellerName = cleanSingleLine(
    catalogRow.seller_business_name,
    MAX_SELLER_NAME_LENGTH
  );
  const createdAtMs = parseTimestamp(catalogRow.created_at);
  const prices = normalizePricePair(
    catalogRow.price,
    catalogRow.compare_at_price
  );
  if (name === null || sellerName === null || createdAtMs === null || !prices) {
    return null;
  }

  const category = resolveStorefrontCategory(catalogRow.storefront_category_slug);
  const categoryLabel =
    category === FALLBACK_CATEGORY_ID
      ? FALLBACK_CATEGORY_LABEL
      : getCategoryLabel(category);
  const brand =
    cleanSingleLine(catalogRow.brand, MAX_BRAND_LENGTH) ?? FALLBACK_BRAND;
  const imageSrc = sanitizeImageUrl(catalogRow.primary_image_url);
  const inStock = catalogRow.in_stock === true;
  const isFeatured = catalogRow.is_featured === true;
  const rating = normalizeRating(catalogRow.rating);
  const reviews = parseNonNegativeInteger(catalogRow.review_count) ?? 0;
  const now = options.now ?? new Date();
  const isNew = isProductNew(catalogRow.created_at, now);
  const badge = deriveBadge({
    attributes: null,
    createdAt: catalogRow.created_at,
    inStock,
    now,
  });
  const sellerInfo = mapCatalogSellerInfo(catalogRow, sellerName);
  const id: ProductId = catalogRow.id;

  return {
    id,
    name,
    brand,
    seller: sellerName,
    category,
    categoryLabel,
    price: prices.price,
    originalPrice: prices.originalPrice,
    rating,
    reviews,
    inStock,
    isFeatured,
    isNew,
    dateAdded: new Date(createdAtMs).toISOString(),
    visualKey: selectVisualKey(category),
    ...(imageSrc !== undefined ? { imageSrc } : {}),
    backdropClass: selectBackdropClass(category),
    ...(badge !== undefined ? { badge } : {}),
    description: mapDescription(catalogRow),
    highlights: [],
    specs: [],
    sellerInfo,
    sampleReviews: [],
    galleryViews: buildCatalogGalleryViews(category, imageSrc !== undefined),
  };
}
