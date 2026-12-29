import {
  CATEGORIES,
  type CategoryId,
  type Product,
  type ProductId,
  type SortOption,
} from "./marketplace";
import {
  FALLBACK_BRAND,
  FEATURED_PRODUCTS_LIMIT,
  isCanonicalProductId,
  normalizePricePair,
} from "./product-mapper";

/* -------------------------------------------------------------------------- */
/* Catalog access contract                                                    */
/* -------------------------------------------------------------------------- */

/** The only relation catalog code may query. */
export const PUBLIC_CATALOG_VIEW = "public_catalog_products" as const;

/**
 * Explicit projection for mapping catalog products. Never replace with "*".
 * search_text is used only for filtering and does not need to be selected.
 */
export const CATALOG_PRODUCT_SELECT_COLUMNS = [
  "id",
  "category_id",
  "category_slug",
  "category_name",
  "storefront_category_slug",
  "storefront_category_label",
  "name",
  "slug",
  "description",
  "short_description",
  "price",
  "compare_at_price",
  "currency",
  "brand",
  "is_featured",
  "created_at",
  "updated_at",
  "seller_business_name",
  "seller_city",
  "seller_state",
  "seller_country",
  "primary_image_url",
  "primary_image_display_order",
  "primary_image_is_primary",
  "rating",
  "review_count",
  "in_stock",
] as const;

export const CATALOG_PRODUCT_PROJECTION =
  CATALOG_PRODUCT_SELECT_COLUMNS.join(", ");

/** Narrow explicit projection for the bounded facet scan. */
export const CATALOG_FACET_SELECT_COLUMNS = ["id", "brand", "price"] as const;
export const CATALOG_FACET_PROJECTION =
  CATALOG_FACET_SELECT_COLUMNS.join(", ");

/* -------------------------------------------------------------------------- */
/* Safe serializable repository result types                                  */
/* -------------------------------------------------------------------------- */

export type CatalogResultErrorCode =
  | "configuration_error"
  | "query_failed"
  | "invalid_request";

export interface CatalogError {
  readonly code: CatalogResultErrorCode;
  readonly message: string;
}

export interface CatalogSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export interface CatalogFailure {
  readonly ok: false;
  readonly error: CatalogError;
}

export type CatalogResult<T> = CatalogSuccess<T> | CatalogFailure;

export function catalogSuccess<T>(data: T): CatalogSuccess<T> {
  return { ok: true, data };
}

export function catalogFailure(
  code: CatalogResultErrorCode,
  message: string
): CatalogFailure {
  return { ok: false, error: { code, message } };
}

/* -------------------------------------------------------------------------- */
/* Search normalization and LIKE escaping                                     */
/* -------------------------------------------------------------------------- */

export const MAX_CATALOG_SEARCH_LENGTH = 200;

/**
 * Normalize user search input for the catalog view: replace control
 * characters with spaces, collapse whitespace, trim, and cap the length.
 */
export function normalizeCatalogSearch(value: unknown): string {
  if (typeof value !== "string") return "";

  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CATALOG_SEARCH_LENGTH)
    .trim();
}

/**
 * Escape PostgreSQL LIKE/ILIKE wildcard and escape characters so user input
 * is always treated as a literal substring.
 */
export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Build a literal contains pattern for `.ilike("search_text", pattern)`.
 * Returns null when the normalized search term is empty.
 */
export function buildCatalogSearchPattern(value: unknown): string | null {
  const normalized = normalizeCatalogSearch(value);
  if (normalized.length === 0) return null;
  return `%${escapeIlikePattern(normalized)}%`;
}

/* -------------------------------------------------------------------------- */
/* Deterministic catalog ordering                                             */
/* -------------------------------------------------------------------------- */

export type CatalogSortColumn =
  | "is_featured"
  | "in_stock"
  | "rating"
  | "review_count"
  | "created_at"
  | "price"
  | "id";

export interface CatalogSortClause {
  readonly column: CatalogSortColumn;
  readonly ascending: boolean;
}

function sortClause(
  column: CatalogSortColumn,
  ascending: boolean
): CatalogSortClause {
  return Object.freeze({ column, ascending });
}

/**
 * Approved featured ordering from the public catalog view contract:
 * is_featured desc, in_stock desc, rating desc, review_count desc,
 * created_at desc, id asc.
 */
export const FEATURED_PRODUCT_ORDER: readonly CatalogSortClause[] =
  Object.freeze([
    sortClause("is_featured", false),
    sortClause("in_stock", false),
    sortClause("rating", false),
    sortClause("review_count", false),
    sortClause("created_at", false),
    sortClause("id", true),
  ]);

/**
 * Ranking used when no product has the explicit featured marker. It uses the
 * same documented order without requiring a featured filter, so top products
 * by stock, rating, review count, recency, and id are returned.
 */
export const FEATURED_FALLBACK_ORDER: readonly CatalogSortClause[] =
  Object.freeze([
    sortClause("is_featured", false),
    sortClause("in_stock", false),
    sortClause("rating", false),
    sortClause("review_count", false),
    sortClause("created_at", false),
    sortClause("id", true),
  ]);

/**
 * Deterministic sort definitions for catalog listings. Every order ends with
 * id asc so offset pagination can never duplicate or skip tied rows.
 */
export const CATALOG_SORT_ORDERS: Readonly<
  Record<SortOption, readonly CatalogSortClause[]>
> = Object.freeze({
  featured: FEATURED_PRODUCT_ORDER,
  "price-asc": Object.freeze([
    sortClause("price", true),
    sortClause("id", true),
  ]),
  "price-desc": Object.freeze([
    sortClause("price", false),
    sortClause("id", true),
  ]),
  newest: Object.freeze([
    sortClause("created_at", false),
    sortClause("id", true),
  ]),
  rating: Object.freeze([
    sortClause("rating", false),
    sortClause("review_count", false),
    sortClause("id", true),
  ]),
});

export function getCatalogSortOrder(
  sort: SortOption
): readonly CatalogSortClause[] {
  return CATALOG_SORT_ORDERS[sort] ?? FEATURED_PRODUCT_ORDER;
}

/* -------------------------------------------------------------------------- */
/* Listing parameter contract, URL parsing, and pagination                    */
/* -------------------------------------------------------------------------- */

/** Fixed catalog listing page size approved for storefront pagination. */
export const CATALOG_PAGE_SIZE = 12;

/**
 * Hard upper bound applied before clamping to the actual last page. Keeping
 * multiplication within Number.MAX_SAFE_INTEGER prevents malformed URL pages
 * from producing unsafe offsets before the exact count is known.
 */
const MAX_NORMALIZED_CATALOG_PAGE = Math.floor(
  Number.MAX_SAFE_INTEGER / CATALOG_PAGE_SIZE
);

const MAX_CATALOG_BRAND_LENGTH = 80;
export const MAX_CATALOG_BRAND_FILTERS = 20;

/** Rating thresholds exposed by the existing storefront filter controls. */
export const CATALOG_RATING_FILTER_VALUES = Object.freeze([
  0, 3.5, 4, 4.5,
] as const);

export const CATALOG_LISTING_PARAM_KEYS = Object.freeze({
  search: "q",
  category: "category",
  brand: "brand",
  minPrice: "minPrice",
  maxPrice: "maxPrice",
  minRating: "minRating",
  inStockOnly: "inStock",
  sort: "sort",
  page: "page",
} as const);

export interface CatalogListingParams {
  readonly search: string;
  readonly category: CategoryId | "all";
  readonly brands: readonly string[];
  /** Lower bound; 0 means no lower price filter. */
  readonly minPrice: number;
  /** Upper bound; null means no upper price filter. */
  readonly maxPrice: number | null;
  readonly minRating: number;
  readonly inStockOnly: boolean;
  readonly sort: SortOption;
  readonly page: number;
}

export interface CatalogListingParamsInput {
  readonly search?: unknown;
  readonly category?: unknown;
  readonly brands?: unknown;
  readonly minPrice?: unknown;
  readonly maxPrice?: unknown;
  readonly minRating?: unknown;
  readonly inStockOnly?: unknown;
  readonly sort?: unknown;
  readonly page?: unknown;
}

type CatalogSearchParamValue =
  | string
  | readonly string[]
  | null
  | undefined;

export type CatalogSearchParamsInput =
  | URLSearchParams
  | Readonly<Record<string, CatalogSearchParamValue>>;

export interface CatalogListing {
  readonly products: Product[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface CatalogPageRange {
  readonly from: number;
  readonly to: number;
}

const EMPTY_CATALOG_BRANDS: readonly string[] = Object.freeze([]);

export const DEFAULT_CATALOG_LISTING_PARAMS: CatalogListingParams =
  Object.freeze({
    search: "",
    category: "all",
    brands: EMPTY_CATALOG_BRANDS,
    minPrice: 0,
    maxPrice: null,
    minRating: 0,
    inStockOnly: false,
    sort: "featured",
    page: 1,
  });

const NON_NEGATIVE_DECIMAL_PATTERN = /^(?:\d+\.?\d*|\.\d+)$/;
const MAX_RATING_FILTER_VALUE = 5;

function compareStringsAscending(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function parseCatalogNonNegativeNumber(value: unknown): number | null {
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

function normalizeCatalogCategory(value: unknown): CategoryId | "all" {
  if (typeof value !== "string") return "all";
  return CATEGORIES.find((category) => category.id === value)?.id ?? "all";
}

function cleanCatalogBrandFilter(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    cleaned.length === 0 ||
    cleaned.length > MAX_CATALOG_BRAND_LENGTH ||
    cleaned === FALLBACK_BRAND
  ) {
    return null;
  }
  return cleaned;
}

/** Normalize repeated brand parameters, deduplicate, sort, and cap them. */
export function normalizeCatalogBrandFilters(value: unknown): string[] {
  const values =
    typeof value === "string"
      ? [value]
      : Array.isArray(value)
        ? value
        : [];

  const brands = new Set<string>();
  for (const entry of values) {
    const cleaned = cleanCatalogBrandFilter(entry);
    if (cleaned !== null) brands.add(cleaned);
  }

  return Array.from(brands)
    .sort(compareStringsAscending)
    .slice(0, MAX_CATALOG_BRAND_FILTERS);
}

function normalizeCatalogMinRating(value: unknown): number {
  const parsed = parseCatalogNonNegativeNumber(value);
  if (parsed === null || parsed > MAX_RATING_FILTER_VALUE) return 0;
  return CATALOG_RATING_FILTER_VALUES.includes(
    parsed as (typeof CATALOG_RATING_FILTER_VALUES)[number]
  )
    ? parsed
    : 0;
}

function normalizeCatalogBooleanFlag(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

export function isCatalogSortOption(value: unknown): value is SortOption {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(CATALOG_SORT_ORDERS, value)
  );
}

function normalizeCatalogSortOption(value: unknown): SortOption {
  return isCatalogSortOption(value) ? value : "featured";
}

/**
 * Normalize a requested page into a positive safe integer. Invalid values
 * default to page 1; clamping to the real last page happens once an exact
 * result count is known.
 */
export function normalizeCatalogPage(value: unknown): number {
  let numericValue: number;

  if (typeof value === "number") {
    numericValue = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return 1;
    numericValue = Number(trimmed);
  } else {
    return 1;
  }

  if (
    !Number.isSafeInteger(numericValue) ||
    numericValue < 1
  ) {
    return 1;
  }

  return Math.min(numericValue, MAX_NORMALIZED_CATALOG_PAGE);
}

export function getCatalogTotalPages(totalCount: number): number {
  if (!Number.isSafeInteger(totalCount) || totalCount < 0) return 1;
  return Math.max(1, Math.ceil(totalCount / CATALOG_PAGE_SIZE));
}

export function clampCatalogPage(
  page: number,
  totalCount: number
): number {
  const totalPages = getCatalogTotalPages(totalCount);
  return Math.min(normalizeCatalogPage(page), totalPages);
}

export function getCatalogPageRange(page: number): CatalogPageRange {
  const safePage = normalizeCatalogPage(page);
  const from = (safePage - 1) * CATALOG_PAGE_SIZE;
  return { from, to: from + CATALOG_PAGE_SIZE - 1 };
}

export function normalizeCatalogListingParams(
  input: CatalogListingParamsInput = {}
): CatalogListingParams {
  const source =
    typeof input === "object" && input !== null ? input : {};

  const search = normalizeCatalogSearch(source.search);
  const category = normalizeCatalogCategory(source.category);
  const brands = normalizeCatalogBrandFilters(source.brands);
  const parsedMinPrice = parseCatalogNonNegativeNumber(source.minPrice);
  const minPrice = parsedMinPrice ?? 0;
  let maxPrice = parseCatalogNonNegativeNumber(source.maxPrice);
  if (maxPrice !== null && maxPrice < minPrice) {
    // A malformed inverted URL range retains the explicit minimum and drops
    // the impossible upper bound instead of building a contradictory query.
    maxPrice = null;
  }
  const minRating = normalizeCatalogMinRating(source.minRating);
  const inStockOnly = normalizeCatalogBooleanFlag(source.inStockOnly);
  const sort = normalizeCatalogSortOption(source.sort);
  const page = normalizeCatalogPage(source.page);

  return {
    search,
    category,
    brands,
    minPrice,
    maxPrice,
    minRating,
    inStockOnly,
    sort,
    page,
  };
}

function readCatalogParamValues(
  input: CatalogSearchParamsInput | null | undefined,
  key: string
): string[] {
  if (!input) return [];
  if (input instanceof URLSearchParams) return input.getAll(key);

  const value = input[key];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is string => typeof entry === "string"
    );
  }
  return [];
}

function readFirstCatalogParam(
  input: CatalogSearchParamsInput | null | undefined,
  key: string
): string | undefined {
  return readCatalogParamValues(input, key)[0];
}

/**
 * Parse URL query parameters into normalized listing params. Existing `q` and
 * `category` parameters are preserved; repeated `brand` parameters are
 * supported alongside canonical price, rating, stock, sort, and page keys.
 */
export function parseCatalogListingParams(
  input?: CatalogSearchParamsInput | null
): CatalogListingParams {
  return normalizeCatalogListingParams({
    search: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.search
    ),
    category: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.category
    ),
    brands: readCatalogParamValues(
      input,
      CATALOG_LISTING_PARAM_KEYS.brand
    ),
    minPrice: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.minPrice
    ),
    maxPrice: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.maxPrice
    ),
    minRating: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.minRating
    ),
    inStockOnly: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.inStockOnly
    ),
    sort: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.sort
    ),
    page: readFirstCatalogParam(
      input,
      CATALOG_LISTING_PARAM_KEYS.page
    ),
  });
}

/**
 * Serialize normalized listing params into a canonical query string (without
 * a leading `?`). Default values are omitted and each selected brand is
 * emitted as a repeated `brand` parameter.
 */
export function serializeCatalogListingParams(
  input: CatalogListingParamsInput = {}
): string {
  const params = normalizeCatalogListingParams(input);
  const searchParams = new URLSearchParams();

  if (params.search !== "") {
    searchParams.set(CATALOG_LISTING_PARAM_KEYS.search, params.search);
  }
  if (params.category !== "all") {
    searchParams.set(
      CATALOG_LISTING_PARAM_KEYS.category,
      params.category
    );
  }
  for (const brand of params.brands) {
    searchParams.append(CATALOG_LISTING_PARAM_KEYS.brand, brand);
  }
  if (params.minPrice > 0) {
    searchParams.set(
      CATALOG_LISTING_PARAM_KEYS.minPrice,
      String(params.minPrice)
    );
  }
  if (params.maxPrice !== null) {
    searchParams.set(
      CATALOG_LISTING_PARAM_KEYS.maxPrice,
      String(params.maxPrice)
    );
  }
  if (params.minRating > 0) {
    searchParams.set(
      CATALOG_LISTING_PARAM_KEYS.minRating,
      String(params.minRating)
    );
  }
  if (params.inStockOnly) {
    searchParams.set(CATALOG_LISTING_PARAM_KEYS.inStockOnly, "1");
  }
  if (params.sort !== "featured") {
    searchParams.set(CATALOG_LISTING_PARAM_KEYS.sort, params.sort);
  }
  if (params.page > 1) {
    searchParams.set(CATALOG_LISTING_PARAM_KEYS.page, String(params.page));
  }

  return searchParams.toString();
}

/* -------------------------------------------------------------------------- */
/* Bounded request parameters                                                 */
/* -------------------------------------------------------------------------- */

/** Homepage featured retrieval is bounded to the existing limit of 8. */
export function normalizeFeaturedProductLimit(
  limit: number = FEATURED_PRODUCTS_LIMIT
): number {
  if (!Number.isFinite(limit)) return FEATURED_PRODUCTS_LIMIT;
  return Math.min(
    Math.max(Math.floor(limit), 0),
    FEATURED_PRODUCTS_LIMIT
  );
}

export const MAX_CART_LOOKUP_IDS = 100;

export interface NormalizedCatalogProductIds {
  readonly validIds: ProductId[];
  readonly rejectedIds: string[];
}

/**
 * Validate canonical lowercase product UUIDs, deduplicate them, and cap the
 * batch size before a cart lookup reaches Supabase. Invalid and over-limit
 * values are reported separately and never queried.
 */
export function normalizeCatalogProductIds(
  values: readonly unknown[],
  maxIds: number = MAX_CART_LOOKUP_IDS
): NormalizedCatalogProductIds {
  const safeMax =
    Number.isSafeInteger(maxIds) && maxIds > 0
      ? Math.min(maxIds, MAX_CART_LOOKUP_IDS)
      : MAX_CART_LOOKUP_IDS;
  const seen = new Set<string>();
  const validIds: ProductId[] = [];
  const rejectedIds: string[] = [];

  for (const value of values) {
    if (typeof value !== "string" || !isCanonicalProductId(value)) {
      rejectedIds.push(typeof value === "string" ? value : String(value));
      continue;
    }
    if (seen.has(value)) continue;
    if (validIds.length >= safeMax) {
      rejectedIds.push(value);
      continue;
    }
    seen.add(value);
    validIds.push(value);
  }

  return { validIds, rejectedIds };
}

/* -------------------------------------------------------------------------- */
/* Facet counts and bounded brand/price scan                                  */
/* -------------------------------------------------------------------------- */

/**
 * Hard limit for scanning rows to derive brand counts and price bounds.
 * PostgREST cannot group the view, so those two facets require a row scan.
 * Total and category counts remain exact head-count queries.
 */
export const MAX_FACET_SCAN_ROWS = 10_000;
export const FACET_SCAN_PAGE_SIZE = 1_000;

export interface CatalogBrandCount {
  readonly brand: string;
  readonly count: number;
}

export interface CatalogPriceBounds {
  readonly min: number;
  readonly max: number;
}

export interface CatalogFacetRow {
  readonly brand: unknown;
  readonly price: unknown;
}

export type CatalogFacetScanIncompleteReason =
  | "catalog_exceeds_scan_limit"
  | "scan_incomplete";

/**
 * Discriminated scan result. Incomplete scans never carry brand counts or
 * price bounds, so partial scan data cannot be mistaken for exact facets.
 */
export type CatalogFacetScanResult =
  | {
      readonly status: "complete";
      readonly scannedRows: number;
      readonly maxScanRows: number;
      readonly brandCounts: readonly CatalogBrandCount[];
      readonly priceBounds: CatalogPriceBounds | null;
    }
  | {
      readonly status: "incomplete";
      readonly reason: CatalogFacetScanIncompleteReason;
      readonly scannedRows: number;
      readonly maxScanRows: number;
      readonly brandCounts: null;
      readonly priceBounds: null;
    };

export interface CatalogFacets {
  readonly totalCount: number;
  readonly categoryCounts: Readonly<Record<CategoryId, number>>;
  readonly scan: CatalogFacetScanResult;
}

export interface AggregateCatalogFacetScanInput {
  readonly totalCount: number;
  readonly rows: readonly CatalogFacetRow[];
  readonly scanCompleted: boolean;
  /** Optional lower test/reuse bound; clamped to MAX_FACET_SCAN_ROWS. */
  readonly maxScanRows?: number;
}

function normalizeMaxScanRows(value: number | undefined): number {
  if (value === undefined) return MAX_FACET_SCAN_ROWS;
  if (!Number.isSafeInteger(value) || value <= 0) return MAX_FACET_SCAN_ROWS;
  return Math.min(value, MAX_FACET_SCAN_ROWS);
}

function normalizeFacetBrandValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length === 0 || cleaned.length > 80) return null;
  return cleaned;
}

function isFacetRowObject(value: unknown): value is CatalogFacetRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function incompleteFacetScan(
  reason: CatalogFacetScanIncompleteReason,
  scannedRows: number,
  maxScanRows: number
): CatalogFacetScanResult {
  return {
    status: "incomplete",
    reason,
    scannedRows,
    maxScanRows,
    brandCounts: null,
    priceBounds: null,
  };
}

/**
 * Build scan-derived facets only when the complete catalog was scanned within
 * the hard row limit without errors. Otherwise discard all partial scan data
 * and return an explicitly incomplete result with null brand/price facets.
 *
 * Brand counts exclude the fallback "Unbranded" label because it is not a
 * selectable brand filter option. Prices are validated like product prices.
 */
export function aggregateCatalogFacetScan(
  input: AggregateCatalogFacetScanInput
): CatalogFacetScanResult {
  const maxScanRows = normalizeMaxScanRows(input.maxScanRows);
  const totalCount = input.totalCount;
  const scannedRows = input.rows.length;

  if (!Number.isSafeInteger(totalCount) || totalCount < 0) {
    return incompleteFacetScan("scan_incomplete", scannedRows, maxScanRows);
  }
  if (totalCount > maxScanRows || scannedRows > maxScanRows) {
    return incompleteFacetScan(
      "catalog_exceeds_scan_limit",
      scannedRows,
      maxScanRows
    );
  }
  if (!input.scanCompleted || scannedRows !== totalCount) {
    return incompleteFacetScan("scan_incomplete", scannedRows, maxScanRows);
  }

  const brandCounts = new Map<string, number>();
  let minPrice: number | null = null;
  let maxPrice: number | null = null;

  for (const row of input.rows) {
    if (!isFacetRowObject(row)) {
      return incompleteFacetScan("scan_incomplete", scannedRows, maxScanRows);
    }

    const brand = normalizeFacetBrandValue(row.brand);
    if (brand === null) {
      return incompleteFacetScan("scan_incomplete", scannedRows, maxScanRows);
    }
    if (brand !== FALLBACK_BRAND) {
      brandCounts.set(brand, (brandCounts.get(brand) ?? 0) + 1);
    }

    const price = normalizePricePair(row.price, null)?.price;
    if (price === undefined) {
      return incompleteFacetScan("scan_incomplete", scannedRows, maxScanRows);
    }
    minPrice = minPrice === null ? price : Math.min(minPrice, price);
    maxPrice = maxPrice === null ? price : Math.max(maxPrice, price);
  }

  const sortedBrandCounts: CatalogBrandCount[] = Array.from(
    brandCounts.entries(),
    ([brand, count]) => ({ brand, count })
  ).sort((a, b) => (a.brand < b.brand ? -1 : a.brand > b.brand ? 1 : 0));

  return {
    status: "complete",
    scannedRows,
    maxScanRows,
    brandCounts: sortedBrandCounts,
    priceBounds:
      minPrice !== null && maxPrice !== null
        ? { min: minPrice, max: maxPrice }
        : null,
  };
}
