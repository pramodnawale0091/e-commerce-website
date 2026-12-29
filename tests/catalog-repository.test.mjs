import assert from "node:assert/strict";
import test from "node:test";
import { CATEGORIES } from "../app/data/marketplace.ts";
import {
  CATALOG_FACET_PROJECTION,
  CATALOG_PAGE_SIZE,
  CATALOG_PRODUCT_PROJECTION,
  CATALOG_SORT_ORDERS,
  FEATURED_FALLBACK_ORDER,
  FEATURED_PRODUCT_ORDER,
  MAX_FACET_SCAN_ROWS,
  PUBLIC_CATALOG_VIEW,
  getCatalogSortOrder,
} from "../app/data/catalog-query.ts";
import {
  getCatalogFacets,
  getCatalogListing,
  getCatalogProductsByIds,
  getFeaturedProducts,
} from "../lib/catalog/repository.ts";

const NOW = new Date("2026-12-26T10:00:00.000Z");
const ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ID_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const ALLOWED_PROJECTIONS = new Set([
  "id",
  CATALOG_PRODUCT_PROJECTION,
  CATALOG_FACET_PROJECTION,
]);

function makeRow(overrides = {}) {
  return {
    id: ID_A,
    category_id: "22222222-2222-4222-8222-222222222222",
    category_slug: "audio",
    category_name: "Audio",
    storefront_category_slug: "electronics",
    storefront_category_label: "Electronics",
    name: "Wireless Test Headphones",
    slug: "wireless-test-headphones",
    description: "Long product description",
    short_description: "Short description",
    price: 3499,
    compare_at_price: 5999,
    currency: "INR",
    brand: "SoundLab",
    is_featured: true,
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-02T10:00:00.000Z",
    seller_business_name: "SoundLab India",
    seller_city: "Bengaluru",
    seller_state: "Karnataka",
    seller_country: "India",
    primary_image_url: "https://cdn.example.com/products/headphones.jpg",
    primary_image_display_order: 0,
    primary_image_is_primary: true,
    rating: "4.8",
    review_count: "342",
    in_stock: true,
    search_text: "Wireless Test Headphones SoundLab",
    ...overrides,
  };
}

function ok(data, extra = {}) {
  return { data, error: null, ...extra };
}

function headCount(count) {
  return { data: null, error: null, count };
}

function queryError(message = "database internal detail") {
  return { data: null, error: { message } };
}

/**
 * Minimal Supabase query-builder fake that records every operation actually
 * performed by repository code. Repository logic is never mocked; only the
 * transport at the client boundary is replaced.
 */
function createFakeCatalogClient(responder) {
  const queries = [];

  function makeBuilder(schemaName, tableName) {
    const record = {
      schema: schemaName,
      table: tableName,
      select: null,
      selectOptions: null,
      filters: [],
      orders: [],
      limit: null,
      range: null,
    };

    const builder = {
      select(columns, options) {
        record.select = columns;
        record.selectOptions = options ?? null;
        return builder;
      },
      eq(column, value) {
        record.filters.push({ op: "eq", column, value });
        return builder;
      },
      in(column, values) {
        record.filters.push({ op: "in", column, values: [...values] });
        return builder;
      },
      ilike(column, value) {
        record.filters.push({ op: "ilike", column, value });
        return builder;
      },
      gte(column, value) {
        record.filters.push({ op: "gte", column, value });
        return builder;
      },
      lte(column, value) {
        record.filters.push({ op: "lte", column, value });
        return builder;
      },
      order(column, options = {}) {
        record.orders.push({ column, ascending: options.ascending });
        return builder;
      },
      limit(count) {
        record.limit = count;
        return builder;
      },
      range(from, to) {
        record.range = { from, to };
        return builder;
      },
      then(onFulfilled, onRejected) {
        const index = queries.length;
        queries.push(record);
        return Promise.resolve()
          .then(() => responder(record, index))
          .then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  return {
    client: {
      schema(schemaName) {
        return {
          from(tableName) {
            return makeBuilder(schemaName, tableName);
          },
        };
      },
    },
    queries,
  };
}

function assertPublicViewQueryContract(queries) {
  assert.ok(queries.length > 0, "expected at least one executed query");
  for (const query of queries) {
    assert.equal(query.schema, "public");
    assert.equal(query.table, PUBLIC_CATALOG_VIEW);
    assert.equal(query.table, "public_catalog_products");
    assert.equal(typeof query.select, "string");
    assert.equal(query.select.includes("*"), false);
    assert.ok(
      ALLOWED_PROJECTIONS.has(query.select),
      `unexpected projection: ${query.select}`
    );
  }
}

function expectedOrders(order) {
  return order.map((clause) => ({
    column: clause.column,
    ascending: clause.ascending,
  }));
}

function pageRows(range) {
  const rows = [];
  for (let offset = range.from; offset <= range.to; offset += 1) {
    rows.push({
      id: `00000000-0000-4000-8000-${String(offset).padStart(12, "0")}`,
      brand: offset % 2 === 0 ? "Brand A" : "Brand B",
      price: offset,
    });
  }
  return rows;
}

function categoryCountMap(total) {
  const base = Math.floor(total / CATEGORIES.length);
  const remainder = total % CATEGORIES.length;
  return Object.fromEntries(
    CATEGORIES.map((category, index) => [
      category.id,
      base + (index < remainder ? 1 : 0),
    ])
  );
}

function createFacetResponder({
  total,
  categoryCounts = categoryCountMap(total),
  scanPage = (range) => ok(pageRows(range)),
}) {
  return (query) => {
    if (query.selectOptions?.head === true) {
      if (query.filters.length === 0) return headCount(total);
      const filter = query.filters[0];
      assert.equal(filter.op, "eq");
      assert.equal(filter.column, "storefront_category_slug");
      return headCount(categoryCounts[filter.value] ?? 0);
    }
    if (query.range) {
      return scanPage(query.range, query);
    }
    throw new Error(`Unexpected query: ${JSON.stringify(query)}`);
  };
}

/* -------------------------------------------------------------------------- */
/* Featured products                                                          */
/* -------------------------------------------------------------------------- */

test("featured query applies every approved ordering rule and explicit projection", async () => {
  const fake = createFakeCatalogClient(() => ok([makeRow()]));

  const result = await getFeaturedProducts(8, {
    client: fake.client,
    now: NOW,
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].id, ID_A);
  assert.equal(fake.queries.length, 1);

  const query = fake.queries[0];
  assert.equal(query.select, CATALOG_PRODUCT_PROJECTION);
  assert.deepEqual(query.filters, [
    { op: "eq", column: "is_featured", value: true },
  ]);
  assert.deepEqual(query.orders, expectedOrders(FEATURED_PRODUCT_ORDER));
  assert.equal(query.limit, 8);
  assert.equal(query.range, null);
  assertPublicViewQueryContract(fake.queries);
});

test("featured fallback runs only when the featured query returns no rows and uses fallback order", async () => {
  const fake = createFakeCatalogClient((query) => {
    if (
      query.filters.some(
        (filter) =>
          filter.op === "eq" &&
          filter.column === "is_featured" &&
          filter.value === true
      )
    ) {
      return ok([]);
    }
    return ok([makeRow({ id: ID_B })]);
  });

  const result = await getFeaturedProducts(8, {
    client: fake.client,
    now: NOW,
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].id, ID_B);
  assert.equal(fake.queries.length, 2);

  const [featuredQuery, fallbackQuery] = fake.queries;
  assert.deepEqual(featuredQuery.filters, [
    { op: "eq", column: "is_featured", value: true },
  ]);
  assert.deepEqual(
    featuredQuery.orders,
    expectedOrders(FEATURED_PRODUCT_ORDER)
  );
  assert.deepEqual(fallbackQuery.filters, []);
  assert.deepEqual(
    fallbackQuery.orders,
    expectedOrders(FEATURED_FALLBACK_ORDER)
  );
  assert.deepEqual(
    fallbackQuery.orders,
    expectedOrders(FEATURED_PRODUCT_ORDER)
  );
  assert.equal(fallbackQuery.limit, 8);
  assertPublicViewQueryContract(fake.queries);
});

test("featured query errors and thrown failures return safe serializable failures", async () => {
  const errorFake = createFakeCatalogClient(() => queryError());
  const errorResult = await getFeaturedProducts(8, {
    client: errorFake.client,
    now: NOW,
  });

  assert.deepEqual(errorResult, {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  });
  assert.equal(JSON.stringify(errorResult).includes("internal detail"), false);
  assert.deepEqual(JSON.parse(JSON.stringify(errorResult)), errorResult);
  assertPublicViewQueryContract(errorFake.queries);

  const thrownFake = createFakeCatalogClient(() => {
    throw new Error("network secret detail");
  });
  const thrownResult = await getFeaturedProducts(8, {
    client: thrownFake.client,
    now: NOW,
  });

  assert.deepEqual(thrownResult, {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  });
  assert.equal(JSON.stringify(thrownResult).includes("secret"), false);
  assertPublicViewQueryContract(thrownFake.queries);
});

/* -------------------------------------------------------------------------- */
/* Cart / product ID lookup                                                   */
/* -------------------------------------------------------------------------- */

test("cart lookup sends only validated deduplicated IDs through .in and reports missing IDs", async () => {
  const fake = createFakeCatalogClient(() =>
    ok([makeRow({ id: ID_A }), makeRow({ id: ID_C })])
  );

  const result = await getCatalogProductsByIds(
    [ID_A, ID_A, ID_B, ID_C, "bad", ID_A.toUpperCase(), 42],
    { client: fake.client, now: NOW }
  );

  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.data.products).sort(), [ID_A, ID_C]);
  assert.deepEqual(result.data.missingIds, [ID_B]);
  assert.deepEqual(result.data.rejectedIds, [
    "bad",
    ID_A.toUpperCase(),
    "42",
  ]);
  assert.equal(fake.queries.length, 1);

  const query = fake.queries[0];
  assert.equal(query.select, CATALOG_PRODUCT_PROJECTION);
  assert.deepEqual(query.filters, [
    { op: "in", column: "id", values: [ID_A, ID_B, ID_C] },
  ]);
  assert.deepEqual(query.orders, []);
  assert.equal(query.limit, null);
  assert.equal(query.range, null);
  assertPublicViewQueryContract(fake.queries);
});

test("cart lookup rejects invalid IDs before any query and treats malformed rows as missing", async () => {
  const noQueryFake = createFakeCatalogClient(() => {
    throw new Error("invalid IDs must never reach the client");
  });
  const invalidOnly = await getCatalogProductsByIds(
    ["bad", ID_A.toUpperCase()],
    { client: noQueryFake.client }
  );

  assert.equal(invalidOnly.ok, true);
  assert.deepEqual(invalidOnly.data, {
    products: {},
    missingIds: [],
    rejectedIds: ["bad", ID_A.toUpperCase()],
  });
  assert.equal(noQueryFake.queries.length, 0);

  const malformedFake = createFakeCatalogClient(() =>
    ok([
      makeRow({ id: ID_A, price: "not-a-price" }),
      makeRow({ id: ID_B }),
    ])
  );
  const malformedResult = await getCatalogProductsByIds(
    [ID_A, ID_B, ID_C],
    { client: malformedFake.client, now: NOW }
  );

  assert.equal(malformedResult.ok, true);
  assert.deepEqual(Object.keys(malformedResult.data.products), [ID_B]);
  assert.deepEqual(malformedResult.data.missingIds, [ID_A, ID_C]);
  assert.deepEqual(malformedResult.data.rejectedIds, []);
  assertPublicViewQueryContract(malformedFake.queries);
});

test("cart lookup query error returns a safe serializable failure", async () => {
  const fake = createFakeCatalogClient(() => queryError());
  const result = await getCatalogProductsByIds([ID_A, ID_B], {
    client: fake.client,
  });

  assert.deepEqual(result, {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  });
  assert.equal(JSON.stringify(result).includes("internal detail"), false);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assertPublicViewQueryContract(fake.queries);
});

test("cart lookup rejects non-array input and safely handles malformed responses and thrown failures", async () => {
  const noQueryFake = createFakeCatalogClient(() => {
    throw new Error("non-array input must not query");
  });
  const invalidInput = await getCatalogProductsByIds("not-an-array", {
    client: noQueryFake.client,
  });
  assert.deepEqual(invalidInput, {
    ok: false,
    error: { code: "invalid_request", message: "Invalid catalog request." },
  });
  assert.equal(noQueryFake.queries.length, 0);

  const malformedResponses = [
    { data: null, error: null },
    { data: "rows", error: null },
    { data: {}, error: null },
  ];
  for (const response of malformedResponses) {
    const fake = createFakeCatalogClient(() => response);
    const result = await getCatalogProductsByIds([ID_A], {
      client: fake.client,
    });
    assert.deepEqual(result, {
      ok: false,
      error: {
        code: "query_failed",
        message: "Catalog data is temporarily unavailable.",
      },
    });
    assertPublicViewQueryContract(fake.queries);
  }

  const thrownFake = createFakeCatalogClient(() => {
    throw new Error("network secret detail");
  });
  const thrownResult = await getCatalogProductsByIds([ID_A], {
    client: thrownFake.client,
  });
  assert.deepEqual(thrownResult, {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  });
  assert.equal(JSON.stringify(thrownResult).includes("secret"), false);
  assertPublicViewQueryContract(thrownFake.queries);
});

/* -------------------------------------------------------------------------- */
/* Listing                                                                    */
/* -------------------------------------------------------------------------- */

function listingRows(count, startIndex = 0) {
  return Array.from({ length: count }, (_, offset) => {
    const index = startIndex + offset + 1;
    const hex = index.toString(16).padStart(12, "0");
    return makeRow({
      id: `00000000-0000-4000-8000-${hex}`,
      name: `Listing Product ${index}`,
    });
  });
}

function okListing(rows, count) {
  return ok(rows, { count });
}

test("listing query applies explicit projection, exact count, default order, and bounded range", async () => {
  const fake = createFakeCatalogClient(() => okListing([makeRow()], 1));

  const result = await getCatalogListing({}, { client: fake.client, now: NOW });

  assert.equal(result.ok, true);
  assert.equal(result.data.products.length, 1);
  assert.equal(result.data.products[0].id, ID_A);
  assert.equal(result.data.totalCount, 1);
  assert.equal(result.data.page, 1);
  assert.equal(result.data.pageSize, CATALOG_PAGE_SIZE);
  assert.equal(result.data.pageSize, 12);
  assert.equal(result.data.totalPages, 1);
  assert.equal(fake.queries.length, 1);

  const query = fake.queries[0];
  assert.equal(query.select, CATALOG_PRODUCT_PROJECTION);
  assert.deepEqual(query.selectOptions, { count: "exact" });
  assert.deepEqual(query.filters, []);
  assert.deepEqual(query.orders, expectedOrders(FEATURED_PRODUCT_ORDER));
  assert.deepEqual(query.range, { from: 0, to: 11 });
  assert.equal(query.limit, null);
  assertPublicViewQueryContract(fake.queries);
});

test("listing query maps every approved server-side filter and repeated brand parameter", async () => {
  const fake = createFakeCatalogClient(() => okListing([makeRow()], 1));

  const result = await getCatalogListing(
    {
      search: " 50%_off\\deal ",
      category: "electronics",
      brands: ["SoundLab", "Brand B", "SoundLab", "Unbranded", "  "],
      minPrice: "100.5",
      maxPrice: 500,
      minRating: "4.5",
      inStockOnly: "true",
      sort: "price-desc",
      page: "3",
    },
    { client: fake.client, now: NOW }
  );

  assert.equal(result.ok, true);
  const query = fake.queries[0];
  assert.equal(query.select, CATALOG_PRODUCT_PROJECTION);
  assert.deepEqual(query.selectOptions, { count: "exact" });
  assert.deepEqual(query.filters, [
    { op: "eq", column: "storefront_category_slug", value: "electronics" },
    {
      op: "ilike",
      column: "search_text",
      value: "%50\\%\\_off\\\\deal%",
    },
    { op: "in", column: "brand", values: ["Brand B", "SoundLab"] },
    { op: "gte", column: "price", value: 100.5 },
    { op: "lte", column: "price", value: 500 },
    { op: "gte", column: "rating", value: 4.5 },
    { op: "eq", column: "in_stock", value: true },
  ]);
  assert.deepEqual(
    query.orders,
    expectedOrders(CATALOG_SORT_ORDERS["price-desc"])
  );
  assert.deepEqual(query.range, { from: 24, to: 35 });
  assertPublicViewQueryContract(fake.queries);
});

test("listing query uses exact deterministic ordering for all approved sort options", async () => {
  for (const sort of [
    "featured",
    "price-asc",
    "price-desc",
    "newest",
    "rating",
  ]) {
    const fake = createFakeCatalogClient(() => okListing([], 0));
    const result = await getCatalogListing(
      { sort },
      { client: fake.client, now: NOW }
    );

    assert.equal(result.ok, true, `sort ${sort} should succeed`);
    const expected = expectedOrders(getCatalogSortOrder(sort));
    assert.deepEqual(fake.queries[0].orders, expected);
    assert.deepEqual(expected[expected.length - 1], {
      column: "id",
      ascending: true,
    });
  }

  const invalidFake = createFakeCatalogClient(() => okListing([], 0));
  await getCatalogListing(
    { sort: "unknown-sort" },
    { client: invalidFake.client, now: NOW }
  );
  assert.deepEqual(
    invalidFake.queries[0].orders,
    expectedOrders(FEATURED_PRODUCT_ORDER)
  );
});

test("listing query returns empty results separately from errors and clamps empty page to 1", async () => {
  const fake = createFakeCatalogClient(() => okListing([], 0));

  const result = await getCatalogListing(
    { category: "books", page: "7" },
    { client: fake.client, now: NOW }
  );

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, {
    products: [],
    totalCount: 0,
    page: 1,
    pageSize: CATALOG_PAGE_SIZE,
    totalPages: 1,
  });
  assert.equal(fake.queries.length, 1);
  assert.deepEqual(fake.queries[0].range, { from: 72, to: 83 });
  assertPublicViewQueryContract(fake.queries);
});

test("listing query clamps an out-of-range page to the last valid page and re-fetches that range", async () => {
  const totalCount = 30;
  const fake = createFakeCatalogClient((query) => {
    if (query.range.from === 24) {
      return okListing(listingRows(6, 24), totalCount);
    }
    return okListing([], totalCount);
  });

  const result = await getCatalogListing(
    {
      search: "desk",
      category: "home-living",
      brands: ["SoundLab"],
      minPrice: 100,
      maxPrice: 900,
      minRating: 4,
      inStockOnly: true,
      sort: "rating",
      page: "9",
    },
    { client: fake.client, now: NOW }
  );

  assert.equal(result.ok, true);
  assert.equal(result.data.page, 3);
  assert.equal(result.data.totalPages, 3);
  assert.equal(result.data.totalCount, 30);
  assert.equal(result.data.pageSize, 12);
  assert.equal(result.data.products.length, 6);
  assert.equal(result.data.products[0].id, "00000000-0000-4000-8000-000000000019");

  assert.equal(fake.queries.length, 2);
  assert.deepEqual(fake.queries[0].range, { from: 96, to: 107 });
  assert.deepEqual(fake.queries[1].range, { from: 24, to: 35 });
  assert.deepEqual(fake.queries[0].filters, fake.queries[1].filters);
  assert.deepEqual(fake.queries[0].orders, fake.queries[1].orders);
  assert.equal(fake.queries[1].select, CATALOG_PRODUCT_PROJECTION);
  assert.deepEqual(fake.queries[1].selectOptions, { count: "exact" });
  assertPublicViewQueryContract(fake.queries);
});

test("listing query does not re-fetch when the requested page is valid", async () => {
  const fake = createFakeCatalogClient(() => okListing(listingRows(12, 12), 30));

  const result = await getCatalogListing(
    { page: 2 },
    { client: fake.client, now: NOW }
  );

  assert.equal(result.ok, true);
  assert.equal(result.data.page, 2);
  assert.equal(result.data.totalPages, 3);
  assert.equal(result.data.products.length, 12);
  assert.equal(fake.queries.length, 1);
  assert.deepEqual(fake.queries[0].range, { from: 12, to: 23 });
});

test("listing query rejects malformed responses, invalid counts, and raw transport failures safely", async () => {
  const expectedFailure = {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  };

  const malformedResponses = [
    { data: null, error: null, count: 1 },
    { data: "rows", error: null, count: 1 },
    { data: [], error: null, count: undefined },
    { data: [], error: null, count: null },
    { data: [], error: null, count: -1 },
    { data: [], error: null, count: 1.5 },
    { data: [], error: null, count: "1" },
    { data: [], error: null, count: Number.NaN },
    { data: listingRows(CATALOG_PAGE_SIZE + 1), error: null, count: 13 },
    { data: [makeRow()], error: null, count: 0 },
  ];

  for (const response of malformedResponses) {
    const fake = createFakeCatalogClient(() => response);
    const result = await getCatalogListing({}, { client: fake.client, now: NOW });
    assert.deepEqual(result, expectedFailure, `response ${JSON.stringify(response).slice(0, 80)}`);
    assertPublicViewQueryContract(fake.queries);
  }

  const errorFake = createFakeCatalogClient(() => queryError("raw internal detail"));
  const errorResult = await getCatalogListing(
    {},
    { client: errorFake.client, now: NOW }
  );
  assert.deepEqual(errorResult, expectedFailure);
  assert.equal(JSON.stringify(errorResult).includes("internal detail"), false);
  assert.deepEqual(JSON.parse(JSON.stringify(errorResult)), errorResult);

  const thrownFake = createFakeCatalogClient(() => {
    throw new Error("network secret detail");
  });
  const thrownResult = await getCatalogListing(
    {},
    { client: thrownFake.client, now: NOW }
  );
  assert.deepEqual(thrownResult, expectedFailure);
  assert.equal(JSON.stringify(thrownResult).includes("secret"), false);
});

test("listing query fails safely when the clamping re-fetch fails or returns malformed data", async () => {
  const expectedFailure = {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  };

  const errorFake = createFakeCatalogClient((query) => {
    if (query.range.from === 96) return okListing([], 30);
    return queryError("clamped query failed");
  });
  const errorResult = await getCatalogListing(
    { page: "9" },
    { client: errorFake.client, now: NOW }
  );
  assert.deepEqual(errorResult, expectedFailure);
  assert.equal(JSON.stringify(errorResult).includes("clamped query failed"), false);
  assert.equal(errorFake.queries.length, 2);

  const malformedFake = createFakeCatalogClient((query) => {
    if (query.range.from === 96) return okListing([], 30);
    return ok(null, { count: 30 });
  });
  const malformedResult = await getCatalogListing(
    { page: "9" },
    { client: malformedFake.client, now: NOW }
  );
  assert.deepEqual(malformedResult, expectedFailure);
  assert.equal(malformedFake.queries.length, 2);
});

test("listing query maps malformed rows safely via mapCatalogProductRow without inventing rows", async () => {
  const fake = createFakeCatalogClient(() =>
    okListing(
      [
        makeRow({ id: ID_A, price: "not-a-price" }),
        makeRow({ id: ID_B }),
      ],
      2
    )
  );

  const result = await getCatalogListing({}, { client: fake.client, now: NOW });

  assert.equal(result.ok, true);
  assert.equal(result.data.totalCount, 2);
  assert.deepEqual(
    result.data.products.map((product) => product.id),
    [ID_B]
  );
  assertPublicViewQueryContract(fake.queries);
});

/* -------------------------------------------------------------------------- */
/* Facets: exact counts and bounded scans                                     */
/* -------------------------------------------------------------------------- */

test("facets use exact head-count queries for total and all eight categories", async () => {
  const total = 4;
  const counts = categoryCountMap(total);
  const scanRows = [
    { brand: "Brand B", price: 100 },
    { brand: "Brand A", price: 200 },
    { brand: "Unbranded", price: 300 },
    { brand: "Brand A", price: 400 },
  ];
  const fake = createFakeCatalogClient(
    createFacetResponder({
      total,
      categoryCounts: counts,
      scanPage: (range) => ok(scanRows.slice(range.from, range.to + 1)),
    })
  );

  const result = await getCatalogFacets({ client: fake.client });

  assert.equal(result.ok, true);
  assert.equal(result.data.totalCount, 4);
  assert.deepEqual(result.data.categoryCounts, counts);
  assert.deepEqual(result.data.scan, {
    status: "complete",
    scannedRows: 4,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: [
      { brand: "Brand A", count: 2 },
      { brand: "Brand B", count: 1 },
    ],
    priceBounds: { min: 100, max: 400 },
  });

  assert.equal(CATEGORIES.length, 8);
  const headQueries = fake.queries.filter(
    (query) => query.selectOptions?.head === true
  );
  const scanQueries = fake.queries.filter((query) => query.range !== null);
  assert.equal(headQueries.length, 9);
  assert.equal(scanQueries.length, 1);

  const totalQueries = headQueries.filter((query) => query.filters.length === 0);
  assert.equal(totalQueries.length, 1);
  assert.equal(totalQueries[0].select, "id");
  assert.deepEqual(totalQueries[0].selectOptions, {
    count: "exact",
    head: true,
  });
  assert.deepEqual(totalQueries[0].orders, []);
  assert.equal(totalQueries[0].limit, null);
  assert.equal(totalQueries[0].range, null);

  const categoryQueries = headQueries.filter(
    (query) => query.filters.length === 1
  );
  assert.equal(categoryQueries.length, 8);
  assert.deepEqual(
    categoryQueries.map((query) => query.filters[0].value),
    CATEGORIES.map((category) => category.id)
  );
  for (const query of categoryQueries) {
    assert.equal(query.select, "id");
    assert.deepEqual(query.selectOptions, {
      count: "exact",
      head: true,
    });
    assert.deepEqual(query.filters[0], {
      op: "eq",
      column: "storefront_category_slug",
      value: query.filters[0].value,
    });
  }

  const scanQuery = scanQueries[0];
  assert.equal(scanQuery.select, CATALOG_FACET_PROJECTION);
  assert.deepEqual(scanQuery.orders, [{ column: "id", ascending: true }]);
  assert.deepEqual(scanQuery.range, { from: 0, to: 3 });
  assertPublicViewQueryContract(fake.queries);
});

test("facet scan paginates in deterministic 1,000-row ranges up to the catalog total", async () => {
  const total = 2500;
  const fake = createFakeCatalogClient(
    createFacetResponder({ total, categoryCounts: categoryCountMap(total) })
  );

  const result = await getCatalogFacets({ client: fake.client });

  assert.equal(result.ok, true);
  assert.equal(result.data.totalCount, total);
  assert.equal(result.data.scan.status, "complete");
  assert.equal(result.data.scan.scannedRows, total);
  assert.deepEqual(result.data.scan.priceBounds, { min: 0, max: 2499 });
  assert.deepEqual(result.data.scan.brandCounts, [
    { brand: "Brand A", count: 1250 },
    { brand: "Brand B", count: 1250 },
  ]);

  const scanQueries = fake.queries.filter((query) => query.range !== null);
  assert.deepEqual(
    scanQueries.map((query) => query.range),
    [
      { from: 0, to: 999 },
      { from: 1000, to: 1999 },
      { from: 2000, to: 2499 },
    ]
  );
  for (const query of scanQueries) {
    assert.equal(query.select, CATALOG_FACET_PROJECTION);
    assert.deepEqual(query.orders, [{ column: "id", ascending: true }]);
    assert.deepEqual(query.filters, []);
  }
  assertPublicViewQueryContract(fake.queries);
});

test("facet scan stops at 10,000 rows and never scans an over-limit catalog", async () => {
  const atLimit = createFakeCatalogClient(
    createFacetResponder({
      total: MAX_FACET_SCAN_ROWS,
      categoryCounts: categoryCountMap(MAX_FACET_SCAN_ROWS),
    })
  );
  const atLimitResult = await getCatalogFacets({ client: atLimit.client });

  assert.equal(atLimitResult.ok, true);
  assert.equal(atLimitResult.data.scan.status, "complete");
  assert.equal(atLimitResult.data.scan.scannedRows, MAX_FACET_SCAN_ROWS);
  const atLimitScans = atLimit.queries.filter((query) => query.range !== null);
  assert.equal(atLimitScans.length, 10);
  assert.deepEqual(atLimitScans[0].range, { from: 0, to: 999 });
  assert.deepEqual(atLimitScans[9].range, { from: 9000, to: 9999 });
  assert.ok(
    atLimitScans.every((query) => query.range.to < MAX_FACET_SCAN_ROWS)
  );

  const overLimitTotal = MAX_FACET_SCAN_ROWS + 1;
  const overLimit = createFakeCatalogClient(
    createFacetResponder({
      total: overLimitTotal,
      categoryCounts: categoryCountMap(overLimitTotal),
      scanPage: () => {
        throw new Error("over-limit catalog must not be scanned");
      },
    })
  );
  const overLimitResult = await getCatalogFacets({ client: overLimit.client });

  assert.equal(overLimitResult.ok, true);
  assert.equal(overLimitResult.data.totalCount, overLimitTotal);
  assert.deepEqual(
    overLimitResult.data.categoryCounts,
    categoryCountMap(overLimitTotal)
  );
  assert.deepEqual(overLimitResult.data.scan, {
    status: "incomplete",
    reason: "catalog_exceeds_scan_limit",
    scannedRows: 0,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });
  assert.equal(overLimit.queries.length, 9);
  assert.equal(
    overLimit.queries.some((query) => query.range !== null),
    false
  );
  assertPublicViewQueryContract(overLimit.queries);
});

test("a malformed scan row marks facets incomplete and discards partial brand and price data", async () => {
  const total = 3;
  const fake = createFakeCatalogClient(
    createFacetResponder({
      total,
      categoryCounts: categoryCountMap(total),
      scanPage: () =>
        ok([
          { brand: "Brand A", price: 100 },
          { brand: "", price: 200 },
          { brand: "Brand B", price: 300 },
        ]),
    })
  );

  const result = await getCatalogFacets({ client: fake.client });

  assert.equal(result.ok, true);
  assert.equal(result.data.totalCount, total);
  assert.deepEqual(result.data.categoryCounts, categoryCountMap(total));
  assert.deepEqual(result.data.scan, {
    status: "incomplete",
    reason: "scan_incomplete",
    scannedRows: 3,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });
  assertPublicViewQueryContract(fake.queries);
});

test("failed scan pages stop immediately and discard partial brand and price facets", async () => {
  const total = 2500;
  const fake = createFakeCatalogClient(
    createFacetResponder({
      total,
      categoryCounts: categoryCountMap(total),
      scanPage: (range) => {
        if (range.from === 0) return ok(pageRows(range));
        if (range.from === 1000) return queryError("scan page exploded");
        throw new Error("scan must stop after a failed page");
      },
    })
  );

  const result = await getCatalogFacets({ client: fake.client });

  assert.equal(result.ok, true);
  assert.equal(result.data.totalCount, total);
  assert.deepEqual(result.data.categoryCounts, categoryCountMap(total));
  assert.deepEqual(result.data.scan, {
    status: "incomplete",
    reason: "scan_incomplete",
    scannedRows: 1000,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });
  const scanQueries = fake.queries.filter((query) => query.range !== null);
  assert.deepEqual(
    scanQueries.map((query) => query.range),
    [
      { from: 0, to: 999 },
      { from: 1000, to: 1999 },
    ]
  );
  assertPublicViewQueryContract(fake.queries);
});

test("short or thrown scan pages discard partial facets without failing exact counts", async () => {
  const total = 2500;
  const shortFake = createFakeCatalogClient(
    createFacetResponder({
      total,
      categoryCounts: categoryCountMap(total),
      scanPage: (range) => {
        if (range.from === 0) return ok(pageRows(range));
        if (range.from === 1000) {
          return ok(pageRows(range).slice(0, 500));
        }
        throw new Error("scan must stop after a short page");
      },
    })
  );
  const shortResult = await getCatalogFacets({ client: shortFake.client });

  assert.equal(shortResult.ok, true);
  assert.deepEqual(shortResult.data.scan, {
    status: "incomplete",
    reason: "scan_incomplete",
    scannedRows: 1000,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });
  assert.deepEqual(
    shortFake.queries
      .filter((query) => query.range !== null)
      .map((query) => query.range),
    [
      { from: 0, to: 999 },
      { from: 1000, to: 1999 },
    ]
  );
  assertPublicViewQueryContract(shortFake.queries);

  const thrownFake = createFakeCatalogClient(
    createFacetResponder({
      total,
      categoryCounts: categoryCountMap(total),
      scanPage: (range) => {
        if (range.from === 0) return ok(pageRows(range));
        throw new Error("unexpected scan transport failure");
      },
    })
  );
  const thrownResult = await getCatalogFacets({ client: thrownFake.client });

  assert.equal(thrownResult.ok, true);
  assert.equal(thrownResult.data.scan.status, "incomplete");
  assert.equal(thrownResult.data.scan.brandCounts, null);
  assert.equal(thrownResult.data.scan.priceBounds, null);
  assert.equal(thrownResult.data.totalCount, total);
  assert.deepEqual(thrownResult.data.categoryCounts, categoryCountMap(total));
  assert.equal(
    thrownFake.queries.filter((query) => query.range !== null).length,
    2
  );
  assertPublicViewQueryContract(thrownFake.queries);
});

test("exact count failures return safe serializable failures instead of invented counts", async () => {
  const categoryFailureFake = createFakeCatalogClient((query) => {
    if (query.selectOptions?.head !== true) {
      throw new Error("scan must not run when exact counts fail");
    }
    if (query.filters.length === 0) return headCount(4);
    if (query.filters[0].value === CATEGORIES[0].id) {
      return queryError("category count exploded");
    }
    return headCount(0);
  });
  const categoryFailure = await getCatalogFacets({
    client: categoryFailureFake.client,
  });

  assert.deepEqual(categoryFailure, {
    ok: false,
    error: {
      code: "query_failed",
      message: "Catalog data is temporarily unavailable.",
    },
  });
  assert.equal(
    JSON.stringify(categoryFailure).includes("exploded"),
    false
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(categoryFailure)),
    categoryFailure
  );
  assert.equal(
    categoryFailureFake.queries.some((query) => query.range !== null),
    false
  );
  assertPublicViewQueryContract(categoryFailureFake.queries);
});
