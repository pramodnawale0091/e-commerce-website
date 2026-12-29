import "server-only";

import { io } from "next/cache.js";
import {
  CATEGORIES,
  type CategoryId,
  type Product,
  type ProductId,
} from "../../app/data/marketplace";
import { mapCatalogProductRow } from "../../app/data/catalog-mapper";
import { FEATURED_PRODUCTS_LIMIT } from "../../app/data/product-mapper";
import {
  CATALOG_FACET_PROJECTION,
  CATALOG_PAGE_SIZE,
  CATALOG_PRODUCT_PROJECTION,
  FACET_SCAN_PAGE_SIZE,
  FEATURED_FALLBACK_ORDER,
  FEATURED_PRODUCT_ORDER,
  MAX_FACET_SCAN_ROWS,
  PUBLIC_CATALOG_VIEW,
  aggregateCatalogFacetScan,
  buildCatalogSearchPattern,
  catalogFailure,
  catalogSuccess,
  clampCatalogPage,
  getCatalogPageRange,
  getCatalogSortOrder,
  getCatalogTotalPages,
  normalizeCatalogListingParams,
  normalizeCatalogProductIds,
  normalizeFeaturedProductLimit,
  type CatalogFacetRow,
  type CatalogFacetScanResult,
  type CatalogFacets,
  type CatalogFailure,
  type CatalogListing,
  type CatalogListingParams,
  type CatalogListingParamsInput,
  type CatalogPageRange,
  type CatalogResult,
} from "../../app/data/catalog-query";
import { createCatalogClient } from "../supabase/catalog";

const CONFIGURATION_ERROR_MESSAGE = "Catalog service is not configured.";
const QUERY_ERROR_MESSAGE = "Catalog data is temporarily unavailable.";
const INVALID_REQUEST_MESSAGE = "Invalid catalog request.";

export type CatalogClient = ReturnType<typeof createCatalogClient>;

export interface CatalogProductLookup {
  readonly products: Readonly<Record<string, Product>>;
  readonly missingIds: readonly ProductId[];
  readonly rejectedIds: readonly string[];
}

export interface CatalogReadOptions {
  now?: Date;
  /**
   * Optional injected catalog client for server-side composition and tests.
   * Production callers omit this and the stateless public client is created.
   */
  client?: CatalogClient;
}

async function resolveCatalogNow(now?: Date): Promise<Date> {
  if (now != null) return now;
  await io();
  return new Date();
}

function getCatalogClient(
  options: CatalogReadOptions = {}
):
  | { readonly ok: true; readonly client: CatalogClient }
  | CatalogFailure {
  if (options.client) {
    return { ok: true, client: options.client };
  }

  try {
    return { ok: true, client: createCatalogClient() };
  } catch {
    return catalogFailure("configuration_error", CONFIGURATION_ERROR_MESSAGE);
  }
}

function mapRows(rows: readonly unknown[], now: Date): Product[] {
  const products: Product[] = [];
  for (const row of rows) {
    const product = mapCatalogProductRow(row, { now });
    if (product !== null) products.push(product);
  }
  return products;
}

function isExactCount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function createCatalogListingQuery(
  client: CatalogClient,
  params: CatalogListingParams,
  range: CatalogPageRange
) {
  let query = client
    .schema("public")
    .from(PUBLIC_CATALOG_VIEW)
    .select(CATALOG_PRODUCT_PROJECTION, { count: "exact" });

  if (params.category !== "all") {
    query = query.eq("storefront_category_slug", params.category);
  }

  const searchPattern = buildCatalogSearchPattern(params.search);
  if (searchPattern !== null) {
    query = query.ilike("search_text", searchPattern);
  }

  if (params.brands.length > 0) {
    query = query.in("brand", [...params.brands]);
  }
  if (params.minPrice > 0) {
    query = query.gte("price", params.minPrice);
  }
  if (params.maxPrice !== null) {
    query = query.lte("price", params.maxPrice);
  }
  if (params.minRating > 0) {
    query = query.gte("rating", params.minRating);
  }
  if (params.inStockOnly) {
    query = query.eq("in_stock", true);
  }

  for (const clause of getCatalogSortOrder(params.sort)) {
    query = query.order(clause.column, { ascending: clause.ascending });
  }

  return query.range(range.from, range.to);
}

function isWellFormedListingPage(
  data: unknown,
  count: unknown
): data is unknown[] {
  return (
    Array.isArray(data) &&
    isExactCount(count) &&
    data.length <= CATALOG_PAGE_SIZE &&
    data.length <= count
  );
}

/**
 * Fetch one page of catalog listing rows from the public catalog view.
 *
 * All filtering, deterministic ordering, exact count, and pagination happen
 * server-side against the explicit catalog projection. An out-of-range page is
 * clamped to the last valid page once the exact filtered count is known.
 * Query failures never include raw Supabase error details.
 */
export async function getCatalogListing(
  input: CatalogListingParamsInput = {},
  options: CatalogReadOptions = {}
): Promise<CatalogResult<CatalogListing>> {
  const params = normalizeCatalogListingParams(input);
  const clientResult = getCatalogClient(options);
  if (!clientResult.ok) return clientResult;

  const { client } = clientResult;
  const now = await resolveCatalogNow(options.now);

  try {
    const firstRange = getCatalogPageRange(params.page);
    const firstResponse = await createCatalogListingQuery(
      client,
      params,
      firstRange
    );

    const firstData = firstResponse.data;
    const firstCount = firstResponse.count;
    if (
      firstResponse.error ||
      !isExactCount(firstCount) ||
      !isWellFormedListingPage(firstData, firstCount)
    ) {
      return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
    }

    let rows: unknown[] = firstData;
    let totalCount: number = firstCount;
    let currentPage = params.page;
    let remainingRequeryAttempts = 2;

    while (true) {
      const clampedPage = clampCatalogPage(currentPage, totalCount);
      if (clampedPage === currentPage || totalCount === 0) {
        currentPage = clampedPage;
        break;
      }

      if (remainingRequeryAttempts <= 0) {
        return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
      }
      remainingRequeryAttempts -= 1;

      const retryResponse = await createCatalogListingQuery(
        client,
        params,
        getCatalogPageRange(clampedPage)
      );
      const retryData = retryResponse.data;
      const retryCount = retryResponse.count;
      if (
        retryResponse.error ||
        !isExactCount(retryCount) ||
        !isWellFormedListingPage(retryData, retryCount)
      ) {
        return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
      }

      rows = retryData;
      totalCount = retryCount;
      currentPage = clampedPage;
    }

    return catalogSuccess({
      products: mapRows(rows, now),
      totalCount,
      page: currentPage,
      pageSize: CATALOG_PAGE_SIZE,
      totalPages: getCatalogTotalPages(totalCount),
    });
  } catch {
    return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
  }
}

/**
 * Fetch homepage featured products from the public catalog view.
 *
 * First query: explicit is_featured = true rows in the approved featured
 * order. If no marked rows exist, run the fallback query for top products in
 * the documented fallback ranking. Only the view is queried and only public
 * credentials are used.
 */
export async function getFeaturedProducts(
  limit: number = FEATURED_PRODUCTS_LIMIT,
  options: CatalogReadOptions = {}
): Promise<CatalogResult<Product[]>> {
  const safeLimit = normalizeFeaturedProductLimit(limit);
  if (safeLimit === 0) return catalogSuccess([]);

  const clientResult = getCatalogClient(options);
  if (!clientResult.ok) return clientResult;

  const { client } = clientResult;
  const now = await resolveCatalogNow(options.now);

  try {
    let featuredQuery = client
      .schema("public")
      .from(PUBLIC_CATALOG_VIEW)
      .select(CATALOG_PRODUCT_PROJECTION)
      .eq("is_featured", true);

    for (const clause of FEATURED_PRODUCT_ORDER) {
      featuredQuery = featuredQuery.order(clause.column, {
        ascending: clause.ascending,
      });
    }

    const featuredResponse = await featuredQuery.limit(safeLimit);
    if (featuredResponse.error || !Array.isArray(featuredResponse.data)) {
      return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
    }

    if (featuredResponse.data.length > 0) {
      return catalogSuccess(mapRows(featuredResponse.data, now));
    }

    let fallbackQuery = client
      .schema("public")
      .from(PUBLIC_CATALOG_VIEW)
      .select(CATALOG_PRODUCT_PROJECTION);

    for (const clause of FEATURED_FALLBACK_ORDER) {
      fallbackQuery = fallbackQuery.order(clause.column, {
        ascending: clause.ascending,
      });
    }

    const fallbackResponse = await fallbackQuery.limit(safeLimit);
    if (fallbackResponse.error || !Array.isArray(fallbackResponse.data)) {
      return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
    }

    return catalogSuccess(mapRows(fallbackResponse.data, now));
  } catch {
    return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
  }
}

/**
 * Resolve cart/wishlist product IDs from the public catalog view.
 *
 * Inputs are validated as canonical lowercase UUIDs, deduplicated, and capped
 * before querying. Invalid or over-limit IDs are returned as rejectedIds and
 * never sent to Supabase. Valid IDs not present in the view are returned as
 * missingIds so callers can keep unavailable cart lines visible.
 */
export async function getCatalogProductsByIds(
  ids: readonly string[],
  options: CatalogReadOptions = {}
): Promise<CatalogResult<CatalogProductLookup>> {
  if (!Array.isArray(ids)) {
    return catalogFailure("invalid_request", INVALID_REQUEST_MESSAGE);
  }

  const { validIds, rejectedIds } = normalizeCatalogProductIds(ids);
  if (validIds.length === 0) {
    return catalogSuccess({ products: {}, missingIds: [], rejectedIds });
  }

  const clientResult = getCatalogClient(options);
  if (!clientResult.ok) return clientResult;

  const { client } = clientResult;
  const now = await resolveCatalogNow(options.now);

  try {
    const response = await client
      .schema("public")
      .from(PUBLIC_CATALOG_VIEW)
      .select(CATALOG_PRODUCT_PROJECTION)
      .in("id", validIds);

    if (response.error || !Array.isArray(response.data)) {
      return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
    }

    const requestedIds = new Set<string>(validIds);
    const products: Record<string, Product> = {};
    const foundIds = new Set<string>();

    for (const row of response.data) {
      const product = mapCatalogProductRow(row, { now });
      if (product === null || !requestedIds.has(product.id)) continue;
      products[product.id] = product;
      foundIds.add(product.id);
    }

    const missingIds = validIds.filter((id) => !foundIds.has(id));
    return catalogSuccess({ products, missingIds, rejectedIds });
  } catch {
    return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
  }
}

/**
 * Load catalog facets with explicit completeness rules:
 *
 * - Total and the eight storefront category counts are exact head-count
 *   queries. If any exact count query fails, the whole call fails rather than
 *   returning invented or partial counts.
 * - Brand counts and price bounds require scanning rows because PostgREST
 *   cannot group the view. That scan is strictly bounded to
 *   MAX_FACET_SCAN_ROWS. If the catalog is larger, or any scan page fails or
 *   is short, all partial scan data is discarded and scan.status is
 *   "incomplete" with null brandCounts/priceBounds.
 */
export async function getCatalogFacets(
  options: CatalogReadOptions = {}
): Promise<CatalogResult<CatalogFacets>> {
  const clientResult = getCatalogClient(options);
  if (!clientResult.ok) return clientResult;

  const { client } = clientResult;
  let totalCount: number;
  let categoryCounts: Record<CategoryId, number>;

  try {
    const totalQuery = client
      .schema("public")
      .from(PUBLIC_CATALOG_VIEW)
      .select("id", { count: "exact", head: true });

    const categoryQueries = CATEGORIES.map((category) =>
      client
        .schema("public")
        .from(PUBLIC_CATALOG_VIEW)
        .select("id", { count: "exact", head: true })
        .eq("storefront_category_slug", category.id)
    );

    const [totalResponse, categoryResponses] = await Promise.all([
      totalQuery,
      Promise.all(categoryQueries),
    ]);

    const candidateTotal = totalResponse.count;
    if (totalResponse.error || !isExactCount(candidateTotal)) {
      return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
    }
    totalCount = candidateTotal;

    const counts = {} as Record<CategoryId, number>;
    for (let index = 0; index < CATEGORIES.length; index += 1) {
      const response = categoryResponses[index];
      const count = response?.count;
      if (!response || response.error || !isExactCount(count)) {
        return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
      }
      counts[CATEGORIES[index].id] = count;
    }
    categoryCounts = counts;
  } catch {
    return catalogFailure("query_failed", QUERY_ERROR_MESSAGE);
  }

  // Over-limit catalogs are never scanned. The exact total/category counts are
  // preserved, while scan-derived facets are explicitly incomplete.
  if (totalCount > MAX_FACET_SCAN_ROWS) {
    const scan: CatalogFacetScanResult = aggregateCatalogFacetScan({
      totalCount,
      rows: [],
      scanCompleted: true,
    });
    return catalogSuccess({ totalCount, categoryCounts, scan });
  }

  const rows: CatalogFacetRow[] = [];
  let scanCompleted = true;

  if (totalCount > 0) {
    try {
      for (
        let offset = 0;
        offset < totalCount;
        offset += FACET_SCAN_PAGE_SIZE
      ) {
        const pageEnd =
          Math.min(offset + FACET_SCAN_PAGE_SIZE, totalCount) - 1;
        const expectedPageRows = pageEnd - offset + 1;

        const response = await client
          .schema("public")
          .from(PUBLIC_CATALOG_VIEW)
          .select(CATALOG_FACET_PROJECTION)
          .order("id", { ascending: true })
          .range(offset, pageEnd);

        if (response.error || !Array.isArray(response.data)) {
          scanCompleted = false;
          break;
        }
        if (response.data.length !== expectedPageRows) {
          scanCompleted = false;
          break;
        }

        rows.push(...(response.data as unknown as CatalogFacetRow[]));
        if (rows.length > MAX_FACET_SCAN_ROWS) {
          scanCompleted = false;
          break;
        }
      }
    } catch {
      scanCompleted = false;
    }
  }

  const scan = aggregateCatalogFacetScan({
    totalCount,
    rows,
    scanCompleted,
    maxScanRows: MAX_FACET_SCAN_ROWS,
  });

  return catalogSuccess({ totalCount, categoryCounts, scan });
}
