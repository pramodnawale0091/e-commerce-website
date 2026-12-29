import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_FACET_SCAN_ROWS,
  MAX_CATALOG_SEARCH_LENGTH,
  MAX_CART_LOOKUP_IDS,
  MAX_CATALOG_BRAND_FILTERS,
  CATALOG_FACET_PROJECTION,
  CATALOG_LISTING_PARAM_KEYS,
  CATALOG_PAGE_SIZE,
  CATALOG_PRODUCT_PROJECTION,
  CATALOG_RATING_FILTER_VALUES,
  DEFAULT_CATALOG_LISTING_PARAMS,
  PUBLIC_CATALOG_VIEW,
  aggregateCatalogFacetScan,
  buildCatalogSearchPattern,
  catalogFailure,
  catalogSuccess,
  clampCatalogPage,
  escapeIlikePattern,
  FEATURED_FALLBACK_ORDER,
  FEATURED_PRODUCT_ORDER,
  getCatalogPageRange,
  getCatalogSortOrder,
  getCatalogTotalPages,
  isCatalogSortOption,
  normalizeCatalogBrandFilters,
  normalizeCatalogListingParams,
  normalizeCatalogPage,
  normalizeCatalogProductIds,
  normalizeCatalogSearch,
  normalizeFeaturedProductLimit,
  parseCatalogListingParams,
  serializeCatalogListingParams,
} from "../app/data/catalog-query.ts";
import {
  mapCatalogProductRow,
  validateCatalogRow,
} from "../app/data/catalog-mapper.ts";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-26T10:00:00.000Z");

function makeRow(overrides = {}) {
  return {
    id: PRODUCT_ID,
    category_id: "22222222-2222-4222-8222-222222222222",
    category_slug: "audio",
    category_name: "Audio",
    storefront_category_slug: "electronics",
    storefront_category_label: "Electronics",
    name: "  Wireless Test Headphones  ",
    slug: "wireless-test-headphones",
    description: "Long product description",
    short_description: "Short description",
    price: 3499,
    compare_at_price: 5999,
    currency: "INR",
    brand: "  SoundLab  ",
    is_featured: true,
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-02T10:00:00.000Z",
    seller_business_name: "  SoundLab India  ",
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

test("maps a valid catalog row to Product with honest live-data fields", () => {
  const product = mapCatalogProductRow(makeRow(), { now: NOW });
  assert.ok(product);
  assert.equal(product.id, PRODUCT_ID);
  assert.equal(product.name, "Wireless Test Headphones");
  assert.equal(product.brand, "SoundLab");
  assert.equal(product.seller, "SoundLab India");
  assert.equal(product.category, "electronics");
  assert.equal(product.categoryLabel, "Electronics");
  assert.equal(product.price, 3499);
  assert.equal(product.originalPrice, 5999);
  assert.equal(product.rating, 4.8);
  assert.equal(product.reviews, 342);
  assert.equal(product.inStock, true);
  assert.equal(product.isFeatured, true);
  assert.equal(product.isNew, true);
  assert.equal(product.badge, "New");
  assert.equal(
    product.imageSrc,
    "https://cdn.example.com/products/headphones.jpg"
  );
  assert.equal(product.description, "Long product description");
  assert.deepEqual(product.highlights, []);
  assert.deepEqual(product.specs, []);
  assert.deepEqual(product.sampleReviews, []);
  assert.deepEqual(product.galleryViews, [
    {
      id: "primary",
      label: "Product Image",
      frameClass: product.backdropClass,
      imageClass: "object-cover object-center scale-100",
    },
  ]);
  assert.deepEqual(product.sellerInfo, {
    name: "SoundLab India",
    rating: 0,
    totalReviews: 0,
    location: "Bengaluru, Karnataka, India",
    responseTime: "",
    verified: true,
  });
});

test("maps numeric strings returned by PostgreSQL numeric columns", () => {
  const product = mapCatalogProductRow(
    makeRow({
      price: " 3499.50 ",
      compare_at_price: "5999.00",
      rating: "4.7",
      review_count: " 42 ",
    }),
    { now: NOW }
  );
  assert.ok(product);
  assert.equal(product.price, 3499.5);
  assert.equal(product.originalPrice, 5999);
  assert.equal(product.rating, 4.7);
  assert.equal(product.reviews, 42);
});

test("uses honest fallbacks for missing optional fields without throwing", () => {
  const product = mapCatalogProductRow(
    makeRow({
      description: null,
      short_description: "  Short description fallback  ",
      brand: "",
      storefront_category_slug: "unrecognized",
      storefront_category_label: "Other",
      seller_city: null,
      seller_state: " ",
      seller_country: null,
      primary_image_url: null,
      rating: "not-a-number",
      review_count: "5.5",
      is_featured: "true",
      in_stock: "true",
      compare_at_price: "1000",
      created_at: "2026-12-20T10:00:00.000Z",
    }),
    { now: NOW }
  );
  assert.ok(product);
  assert.equal(product.description, "Short description fallback");
  assert.equal(product.brand, "Unbranded");
  assert.equal(product.category, "other");
  assert.equal(product.categoryLabel, "Other");
  assert.equal(product.sellerInfo.location, "Location unavailable");
  assert.equal("imageSrc" in product, false);
  assert.equal(product.galleryViews.length, 1);
  assert.equal(product.galleryViews[0].label, "Product Preview");
  assert.equal(product.rating, 0);
  assert.equal(product.reviews, 0);
  assert.equal(product.isFeatured, false);
  assert.equal(product.inStock, false);
  assert.equal(product.originalPrice, product.price);
  assert.equal(product.badge, undefined);
  assert.equal(product.isNew, true);
});

test("rejects malformed required fields and unusable rows", () => {
  assert.equal(mapCatalogProductRow(null), null);
  assert.equal(mapCatalogProductRow([]), null);
  assert.equal(mapCatalogProductRow("row"), null);

  const invalidUuidRows = [
    makeRow({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa".toUpperCase() }),
    makeRow({ id: "not-a-uuid" }),
    makeRow({ id: "11111111-1111-4111-c111-111111111111" }),
    makeRow({ id: "11111111-1111-0111-8111-111111111111" }),
    makeRow({ id: 123 }),
  ];
  for (const row of invalidUuidRows) {
    assert.equal(mapCatalogProductRow(row, { now: NOW }), null);
  }

  const invalidNameRows = [
    makeRow({ name: "" }),
    makeRow({ name: "   " }),
    makeRow({ name: "x".repeat(201) }),
    makeRow({ name: 42 }),
  ];
  for (const row of invalidNameRows) {
    assert.equal(mapCatalogProductRow(row, { now: NOW }), null);
  }

  for (const price of [-1, "abc", "", "1e3", null, Number.NaN, Infinity]) {
    assert.equal(
      mapCatalogProductRow(makeRow({ price }), { now: NOW }),
      null
    );
  }

  for (const currency of ["USD", "inr", "", null]) {
    assert.equal(
      mapCatalogProductRow(makeRow({ currency }), { now: NOW }),
      null
    );
  }

  for (const createdAt of ["", "not-a-date", null, 42]) {
    assert.equal(
      mapCatalogProductRow(makeRow({ created_at: createdAt }), { now: NOW }),
      null
    );
  }

  assert.equal(
    mapCatalogProductRow(makeRow({ updated_at: "not-a-date" }), { now: NOW }),
    null
  );
  assert.ok(
    mapCatalogProductRow(makeRow({ updated_at: null }), { now: NOW })
  );

  for (const sellerName of ["", "   ", 42]) {
    assert.equal(
      mapCatalogProductRow(
        makeRow({ seller_business_name: sellerName }),
        { now: NOW }
      ),
      null
    );
  }
});

test("accepts valid PostgreSQL ISO timestamps with Z or numeric offsets", () => {
  const validTimestamps = [
    "2026-12-01T10:00:00Z",
    "2026-12-01T10:00:00+00:00",
    "2026-12-01T10:00:00-05:30",
    "2026-12-01T10:00:00.5Z",
    "2026-12-01T10:00:00.123456+05:30",
    "2024-02-29T23:59:59Z",
    "2026-12-01T10:00:00+15:59",
  ];

  for (const timestamp of validTimestamps) {
    const product = mapCatalogProductRow(
      makeRow({ created_at: timestamp, updated_at: timestamp }),
      { now: NOW }
    );
    assert.ok(product, `expected valid timestamp ${timestamp}`);
  }
});

test("rejects malformed and non-ISO timestamps without Date.parse normalization", () => {
  const invalidTimestamps = [
    "",
    "not-a-date",
    "12/01/2026",
    "2026-12-01",
    "2026-12-01 10:00:00+00:00",
    "2026-12-01T10:00:00",
    "2026-12-01T10:00:00z",
    "2026-12-01T10:00:00+0000",
    "2026-12-01T10:00:00.Z",
    "2026-12-01T10:00:00.1234567Z",
    "2026-12-01T10:00:00+24:00",
    "2026-12-01T10:00:00+05:60",
    "2026-02-29T10:00:00Z",
    "2026-04-31T10:00:00Z",
    "2026-13-01T10:00:00Z",
    "2026-00-01T10:00:00Z",
    "2026-12-00T10:00:00Z",
    "2026-12-01T24:00:00Z",
    "2026-12-01T10:60:00Z",
    "2026-12-01T10:00:60Z",
    null,
    42,
  ];

  for (const timestamp of invalidTimestamps) {
    assert.equal(
      mapCatalogProductRow(
        makeRow({ created_at: timestamp, updated_at: timestamp }),
        { now: NOW }
      ),
      null,
      `expected invalid timestamp ${String(timestamp)} to be rejected`
    );
    assert.equal(
      validateCatalogRow(makeRow({ updated_at: timestamp })).valid,
      timestamp === null,
      `expected updated_at ${String(timestamp)} to follow optional-null rules`
    );
  }
});

test("validateCatalogRow reports all required-invariant errors", () => {
  const result = validateCatalogRow(
    makeRow({
      id: "BAD",
      name: "",
      price: "abc",
      currency: "USD",
      created_at: "bad",
      updated_at: "also-bad",
      seller_business_name: "",
    })
  );
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors, [
    "invalid_product_id",
    "invalid_product_name",
    "invalid_price",
    "unsupported_currency",
    "invalid_created_at",
    "invalid_updated_at",
    "invalid_seller_name",
  ]);
  assert.equal(validateCatalogRow(makeRow()).valid, true);
});

test("validates image URLs and omits unsafe ones without rejecting the product", () => {
  const httpsProduct = mapCatalogProductRow(
    makeRow({ primary_image_url: "https://cdn.example.com/a.jpg?x=1" }),
    { now: NOW }
  );
  assert.equal(httpsProduct?.imageSrc, "https://cdn.example.com/a.jpg?x=1");

  const localProduct = mapCatalogProductRow(
    makeRow({ primary_image_url: "/images/product-headphones.jpg" }),
    { now: NOW }
  );
  assert.equal(localProduct?.imageSrc, "/images/product-headphones.jpg");

  const unsafeUrls = [
    "http://cdn.example.com/a.jpg",
    "//cdn.example.com/a.jpg",
    "https://user:pass@cdn.example.com/a.jpg",
    "javascript:alert(1)",
    "data:image/png;base64,abc",
    "https://cdn.example.com/a b.jpg",
    "https://cdn.example.com/a\\b.jpg",
    `https://cdn.example.com/${"a".repeat(2049)}.jpg`,
  ];

  for (const url of unsafeUrls) {
    const product = mapCatalogProductRow(
      makeRow({ primary_image_url: url }),
      { now: NOW }
    );
    assert.ok(product, `product should still map for ${url.slice(0, 30)}`);
    assert.equal("imageSrc" in product, false);
    assert.equal(product.galleryViews.length, 1);
  }
});

test("never invents fixture-only seller metrics, reviews, specs, highlights, or gallery views", () => {
  const product = mapCatalogProductRow(makeRow(), { now: NOW });
  assert.ok(product);
  assert.equal(product.sellerInfo.rating, 0);
  assert.equal(product.sellerInfo.totalReviews, 0);
  assert.equal(product.sellerInfo.responseTime, "");
  assert.equal(product.sellerInfo.verified, true);
  assert.equal(product.galleryViews.length, 1);
  assert.equal(product.highlights.length, 0);
  assert.equal(product.specs.length, 0);
  assert.equal(product.sampleReviews.length, 0);
  assert.equal(product.rating, 4.8);
  assert.equal(product.reviews, 342);
});

test("normalizes catalog search input and escapes ILIKE wildcards", () => {
  assert.equal(normalizeCatalogSearch(null), "");
  assert.equal(normalizeCatalogSearch(42), "");
  assert.equal(
    normalizeCatalogSearch("  a\u0000b\t\n  c  "),
    "a b c"
  );
  assert.equal(
    normalizeCatalogSearch("x".repeat(MAX_CATALOG_SEARCH_LENGTH + 20)).length,
    MAX_CATALOG_SEARCH_LENGTH
  );
  assert.equal(normalizeCatalogSearch("   "), "");
  assert.equal(buildCatalogSearchPattern("   "), null);
  assert.equal(buildCatalogSearchPattern("headphones"), "%headphones%");
  assert.equal(escapeIlikePattern("50%_off\\deal"), "50\\%\\_off\\\\deal");
  assert.equal(
    buildCatalogSearchPattern(" 50%_off\\deal "),
    "%50\\%\\_off\\\\deal%"
  );
});

test("defines deterministic sort orders with id asc as the final tie-breaker", () => {
  assert.deepEqual(
    FEATURED_PRODUCT_ORDER.map((clause) => [clause.column, clause.ascending]),
    [
      ["is_featured", false],
      ["in_stock", false],
      ["rating", false],
      ["review_count", false],
      ["created_at", false],
      ["id", true],
    ]
  );
  assert.deepEqual(
    FEATURED_FALLBACK_ORDER.map((clause) => [
      clause.column,
      clause.ascending,
    ]),
    [
      ["is_featured", false],
      ["in_stock", false],
      ["rating", false],
      ["review_count", false],
      ["created_at", false],
      ["id", true],
    ]
  );

  const sortValues = [
    "featured",
    "price-asc",
    "price-desc",
    "newest",
    "rating",
  ];
  for (const sort of sortValues) {
    const order = getCatalogSortOrder(sort);
    assert.deepEqual(
      order[order.length - 1],
      { column: "id", ascending: true },
      `${sort} must end with id asc`
    );
  }

  assert.deepEqual(
    getCatalogSortOrder("price-asc").map((c) => [c.column, c.ascending]),
    [
      ["price", true],
      ["id", true],
    ]
  );
  assert.deepEqual(
    getCatalogSortOrder("price-desc").map((c) => [c.column, c.ascending]),
    [
      ["price", false],
      ["id", true],
    ]
  );
  assert.deepEqual(
    getCatalogSortOrder("newest").map((c) => [c.column, c.ascending]),
    [
      ["created_at", false],
      ["id", true],
    ]
  );
  assert.deepEqual(
    getCatalogSortOrder("rating").map((c) => [c.column, c.ascending]),
    [
      ["rating", false],
      ["review_count", false],
      ["id", true],
    ]
  );
  assert.equal(getCatalogSortOrder("unknown"), FEATURED_PRODUCT_ORDER);
});

test("bounds featured limits and cart lookup IDs", () => {
  assert.equal(normalizeFeaturedProductLimit(), 8);
  assert.equal(normalizeFeaturedProductLimit(20), 8);
  assert.equal(normalizeFeaturedProductLimit(3.9), 3);
  assert.equal(normalizeFeaturedProductLimit(0), 0);
  assert.equal(normalizeFeaturedProductLimit(-4), 0);
  assert.equal(normalizeFeaturedProductLimit(Number.NaN), 8);

  const secondId = "22222222-2222-4222-8222-222222222222";
  const thirdId = "33333333-3333-4333-8333-333333333333";
  const letterUuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const normalized = normalizeCatalogProductIds([
    PRODUCT_ID,
    PRODUCT_ID,
    secondId,
    thirdId,
    letterUuid.toUpperCase(),
    "bad",
    42,
  ], 2);
  assert.deepEqual(normalized.validIds, [PRODUCT_ID, secondId]);
  assert.deepEqual(normalized.rejectedIds, [
    thirdId,
    letterUuid.toUpperCase(),
    "bad",
    "42",
  ]);

  assert.equal(MAX_CART_LOOKUP_IDS, 100);
  const overLimit = Array.from({ length: 101 }, (_, index) => {
    const hex = (index + 1).toString(16).padStart(8, "0");
    return `${hex}-1111-4111-8111-111111111111`;
  });
  const capped = normalizeCatalogProductIds(overLimit);
  assert.equal(capped.validIds.length, 100);
  assert.deepEqual(capped.rejectedIds, [overLimit[100]]);
});

test("aggregates complete facet scans with exact brand counts and price bounds", () => {
  assert.equal(MAX_FACET_SCAN_ROWS, 10_000);

  const result = aggregateCatalogFacetScan({
    totalCount: 4,
    scanCompleted: true,
    rows: [
      { brand: "SoundLab", price: "1299.50" },
      { brand: "SoundLab", price: "3499" },
      { brand: "Unbranded", price: 500 },
      { brand: "  OpticEdge ", price: 899 },
    ],
  });

  assert.deepEqual(result, {
    status: "complete",
    scannedRows: 4,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: [
      { brand: "OpticEdge", count: 1 },
      { brand: "SoundLab", count: 2 },
    ],
    priceBounds: { min: 500, max: 3499 },
  });
});

test("returns incomplete scan facets with no partial counts when the limit is exceeded", () => {
  const result = aggregateCatalogFacetScan({
    totalCount: MAX_FACET_SCAN_ROWS + 1,
    scanCompleted: true,
    rows: [{ brand: "ShouldBeDiscarded", price: 999 }],
  });
  assert.deepEqual(result, {
    status: "incomplete",
    reason: "catalog_exceeds_scan_limit",
    scannedRows: 1,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });
});

test("accepts exactly the 10,000-row scan limit and rejects anything above it", () => {
  const rows = Array.from({ length: MAX_FACET_SCAN_ROWS }, (_, index) => ({
    brand: index % 2 === 0 ? "Brand A" : "Brand B",
    price: index,
  }));
  const complete = aggregateCatalogFacetScan({
    totalCount: MAX_FACET_SCAN_ROWS,
    scanCompleted: true,
    rows,
  });
  assert.equal(complete.status, "complete");
  assert.equal(complete.scannedRows, MAX_FACET_SCAN_ROWS);
  assert.deepEqual(complete.brandCounts, [
    { brand: "Brand A", count: 5000 },
    { brand: "Brand B", count: 5000 },
  ]);
  assert.deepEqual(complete.priceBounds, { min: 0, max: 9999 });

  const over = aggregateCatalogFacetScan({
    totalCount: MAX_FACET_SCAN_ROWS + 1,
    scanCompleted: true,
    rows: [...rows, { brand: "Brand C", price: 10_000 }],
  });
  assert.equal(over.status, "incomplete");
  assert.equal(over.reason, "catalog_exceeds_scan_limit");
  assert.equal(over.brandCounts, null);
  assert.equal(over.priceBounds, null);

  const smallLimit = aggregateCatalogFacetScan({
    totalCount: 3,
    scanCompleted: true,
    rows: [
      { brand: "A", price: 1 },
      { brand: "A", price: 2 },
      { brand: "B", price: 3 },
    ],
    maxScanRows: 2,
  });
  assert.equal(smallLimit.status, "incomplete");
  assert.equal(smallLimit.reason, "catalog_exceeds_scan_limit");
  assert.equal(smallLimit.maxScanRows, 2);
  assert.equal(smallLimit.brandCounts, null);
  assert.equal(smallLimit.priceBounds, null);
});

test("discards partial rows when a scan fails midway or is short", () => {
  const failed = aggregateCatalogFacetScan({
    totalCount: 5,
    scanCompleted: false,
    rows: [
      { brand: "Partial A", price: 100 },
      { brand: "Partial A", price: 200 },
    ],
  });
  assert.deepEqual(failed, {
    status: "incomplete",
    reason: "scan_incomplete",
    scannedRows: 2,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: null,
    priceBounds: null,
  });

  const short = aggregateCatalogFacetScan({
    totalCount: 5,
    scanCompleted: true,
    rows: [{ brand: "Partial A", price: 100 }],
  });
  assert.equal(short.status, "incomplete");
  assert.equal(short.reason, "scan_incomplete");
  assert.equal(short.brandCounts, null);
  assert.equal(short.priceBounds, null);

  const invalidTotal = aggregateCatalogFacetScan({
    totalCount: -1,
    scanCompleted: true,
    rows: [],
  });
  assert.equal(invalidTotal.status, "incomplete");
  assert.equal(invalidTotal.brandCounts, null);
});

test("handles empty scans and excludes the valid fallback brand from counts", () => {
  const empty = aggregateCatalogFacetScan({
    totalCount: 0,
    scanCompleted: true,
    rows: [],
  });
  assert.deepEqual(empty, {
    status: "complete",
    scannedRows: 0,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: [],
    priceBounds: null,
  });

  const fallbackBrand = aggregateCatalogFacetScan({
    totalCount: 2,
    scanCompleted: true,
    rows: [
      { brand: "Unbranded", price: 500 },
      { brand: "SoundLab", price: "1000.50" },
    ],
  });
  assert.deepEqual(fallbackBrand, {
    status: "complete",
    scannedRows: 2,
    maxScanRows: MAX_FACET_SCAN_ROWS,
    brandCounts: [{ brand: "SoundLab", count: 1 }],
    priceBounds: { min: 500, max: 1000.5 },
  });
});

test("marks scans incomplete and discards facets when any row is malformed", () => {
  const malformedRows = [
    null,
    undefined,
    "not-a-row",
    42,
    ["not", "an", "object"],
    { brand: "", price: 500 },
    { brand: 42, price: 500 },
    { brand: "x".repeat(81), price: 500 },
    { brand: "SoundLab", price: "not-a-price" },
    { brand: "SoundLab", price: -5 },
    { brand: "SoundLab", price: null },
    { brand: "SoundLab" },
  ];

  assert.equal(MAX_FACET_SCAN_ROWS, 10_000);

  for (const malformedRow of malformedRows) {
    const result = aggregateCatalogFacetScan({
      totalCount: 2,
      scanCompleted: true,
      rows: [
        { brand: "SoundLab", price: 1000 },
        malformedRow,
      ],
    });
    assert.deepEqual(
      result,
      {
        status: "incomplete",
        reason: "scan_incomplete",
        scannedRows: 2,
        maxScanRows: MAX_FACET_SCAN_ROWS,
        brandCounts: null,
        priceBounds: null,
      },
      `expected malformed row ${JSON.stringify(malformedRow)} to invalidate the scan`
    );
  }
});

test("defines the approved 12-item listing contract and safe defaults", () => {
  assert.equal(CATALOG_PAGE_SIZE, 12);
  assert.deepEqual(CATALOG_RATING_FILTER_VALUES, [0, 3.5, 4, 4.5]);
  assert.equal(CATALOG_LISTING_PARAM_KEYS.search, "q");
  assert.equal(CATALOG_LISTING_PARAM_KEYS.category, "category");
  assert.equal(CATALOG_LISTING_PARAM_KEYS.brand, "brand");
  assert.equal(CATALOG_LISTING_PARAM_KEYS.inStockOnly, "inStock");
  assert.equal(MAX_CATALOG_BRAND_FILTERS, 20);

  assert.deepEqual(DEFAULT_CATALOG_LISTING_PARAMS, {
    search: "",
    category: "all",
    brands: [],
    minPrice: 0,
    maxPrice: null,
    minRating: 0,
    inStockOnly: false,
    sort: "featured",
    page: 1,
  });
  assert.deepEqual(parseCatalogListingParams(), DEFAULT_CATALOG_LISTING_PARAMS);
  assert.deepEqual(
    parseCatalogListingParams(null),
    DEFAULT_CATALOG_LISTING_PARAMS
  );
  assert.deepEqual(
    parseCatalogListingParams({}),
    DEFAULT_CATALOG_LISTING_PARAMS
  );
});

test("parses existing and new URL query parameters including repeated brands", () => {
  const params = parseCatalogListingParams(
    new URLSearchParams(
      "q=%20%2050%25%20off%20&category=electronics&brand=SoundLab&brand=OpticEdge&brand=SoundLab&minPrice=100.50&maxPrice=2500&minRating=4.5&inStock=1&sort=price-asc&page=3"
    )
  );

  assert.deepEqual(params, {
    search: "50% off",
    category: "electronics",
    brands: ["OpticEdge", "SoundLab"],
    minPrice: 100.5,
    maxPrice: 2500,
    minRating: 4.5,
    inStockOnly: true,
    sort: "price-asc",
    page: 3,
  });

  const nextStyleParams = parseCatalogListingParams({
    q: "headphones",
    category: "fashion",
    brand: ["SoundLab", "OpticEdge"],
    minPrice: "10",
    maxPrice: "20",
    minRating: "4",
    inStock: "true",
    sort: "rating",
    page: "2",
  });
  assert.deepEqual(nextStyleParams, {
    search: "headphones",
    category: "fashion",
    brands: ["OpticEdge", "SoundLab"],
    minPrice: 10,
    maxPrice: 20,
    minRating: 4,
    inStockOnly: true,
    sort: "rating",
    page: 2,
  });

  assert.deepEqual(
    parseCatalogListingParams({
      q: ["first", "second"],
      category: ["books", "toys"],
      brand: "Single Brand",
    }),
    {
      ...DEFAULT_CATALOG_LISTING_PARAMS,
      search: "first",
      category: "books",
      brands: ["Single Brand"],
    }
  );
});

test("normalizes invalid listing parameters and price/rating/stock/page values", () => {
  const invalid = normalizeCatalogListingParams({
    search: 42,
    category: "invalid-category",
    brands: "Unbranded",
    minPrice: "-5",
    maxPrice: "not-a-price",
    minRating: "4.2",
    inStockOnly: "yes",
    sort: "invalid-sort",
    page: "not-a-page",
  });
  assert.deepEqual(invalid, DEFAULT_CATALOG_LISTING_PARAMS);

  assert.deepEqual(
    normalizeCatalogListingParams({
      search: "   ",
      category: "fashion",
      minPrice: 100,
      maxPrice: 50,
      minRating: 3.5,
      inStockOnly: "TRUE",
      sort: "newest",
      page: "2",
    }),
    {
      search: "",
      category: "fashion",
      brands: [],
      minPrice: 100,
      maxPrice: null,
      minRating: 3.5,
      inStockOnly: true,
      sort: "newest",
      page: 2,
    }
  );

  assert.equal(
    normalizeCatalogListingParams({ maxPrice: 0 }).maxPrice,
    0
  );
  assert.equal(
    normalizeCatalogListingParams({ maxPrice: "0" }).minPrice,
    0
  );
  assert.equal(
    normalizeCatalogListingParams({ minRating: 4 }).minRating,
    4
  );
  for (const rating of [0, 3.5, 4, 4.5]) {
    assert.equal(
      normalizeCatalogListingParams({ minRating: rating }).minRating,
      rating
    );
  }
  for (const rating of [5, 3, 4.6, -1, "NaN", null]) {
    assert.equal(
      normalizeCatalogListingParams({ minRating: rating }).minRating,
      0
    );
  }
  for (const flag of [true, "1", "true", " TRUE "]) {
    assert.equal(
      normalizeCatalogListingParams({ inStockOnly: flag }).inStockOnly,
      true
    );
  }
  for (const flag of [0, 1, false, "0", "false", "on", null]) {
    assert.equal(
      normalizeCatalogListingParams({ inStockOnly: flag }).inStockOnly,
      false
    );
  }
});

test("normalizes repeated brand filters by cleaning, deduplicating, sorting, and capping", () => {
  assert.deepEqual(
    normalizeCatalogBrandFilters([
      "  SoundLab  ",
      "OpticEdge",
      "SoundLab",
      "\u0000Brand\u001f B\t",
      "",
      "   ",
      "x".repeat(81),
      42,
      null,
      "Unbranded",
    ]),
    ["Brand B", "OpticEdge", "SoundLab"]
  );

  const overLimit = Array.from({ length: 25 }, (_, index) => `Brand ${index}`);
  const normalized = normalizeCatalogBrandFilters(overLimit);
  assert.equal(normalized.length, MAX_CATALOG_BRAND_FILTERS);
  assert.deepEqual(
    normalized,
    overLimit.slice().sort().slice(0, MAX_CATALOG_BRAND_FILTERS)
  );
  assert.deepEqual(normalizeCatalogBrandFilters("OpticEdge"), ["OpticEdge"]);
  assert.deepEqual(normalizeCatalogBrandFilters({}), []);
});

test("validates sort options and clamps page bounds with fixed page size", () => {
  for (const sort of [
    "featured",
    "price-asc",
    "price-desc",
    "newest",
    "rating",
  ]) {
    assert.equal(isCatalogSortOption(sort), true);
  }
  for (const sort of ["", "popular", "FEATURED", 42, null, "toString"]) {
    assert.equal(isCatalogSortOption(sort), false);
  }

  assert.equal(normalizeCatalogPage(undefined), 1);
  assert.equal(normalizeCatalogPage(null), 1);
  assert.equal(normalizeCatalogPage(0), 1);
  assert.equal(normalizeCatalogPage(-2), 1);
  assert.equal(normalizeCatalogPage(1.5), 1);
  assert.equal(normalizeCatalogPage(Number.NaN), 1);
  assert.equal(normalizeCatalogPage(Number.POSITIVE_INFINITY), 1);
  assert.equal(normalizeCatalogPage("3"), 3);
  assert.equal(normalizeCatalogPage(" 3 "), 3);
  assert.equal(normalizeCatalogPage("03"), 3);
  assert.equal(normalizeCatalogPage("2abc"), 1);
  assert.equal(normalizeCatalogPage("0"), 1);
  assert.equal(
    normalizeCatalogPage(String(Number.MAX_SAFE_INTEGER)),
    Math.floor(Number.MAX_SAFE_INTEGER / CATALOG_PAGE_SIZE)
  );
  assert.equal(normalizeCatalogPage(Number.MAX_SAFE_INTEGER + 100), 1);

  assert.equal(getCatalogTotalPages(0), 1);
  assert.equal(getCatalogTotalPages(1), 1);
  assert.equal(getCatalogTotalPages(12), 1);
  assert.equal(getCatalogTotalPages(13), 2);
  assert.equal(getCatalogTotalPages(24), 2);
  assert.equal(getCatalogTotalPages(25), 3);
  assert.equal(getCatalogTotalPages(-1), 1);
  assert.equal(getCatalogTotalPages(1.5), 1);

  assert.equal(clampCatalogPage(1, 0), 1);
  assert.equal(clampCatalogPage(9, 0), 1);
  assert.equal(clampCatalogPage(9, 24), 2);
  assert.equal(clampCatalogPage(2, 24), 2);
  assert.equal(clampCatalogPage(9, 25), 3);
  assert.equal(clampCatalogPage(0, 25), 1);

  assert.deepEqual(getCatalogPageRange(1), { from: 0, to: 11 });
  assert.deepEqual(getCatalogPageRange(2), { from: 12, to: 23 });
  assert.deepEqual(getCatalogPageRange(3), { from: 24, to: 35 });
  assert.deepEqual(getCatalogPageRange(0), { from: 0, to: 11 });
});

test("serializes canonical listing URLs with repeated brands and round-trips them", () => {
  assert.equal(serializeCatalogListingParams(), "");
  assert.equal(
    serializeCatalogListingParams(DEFAULT_CATALOG_LISTING_PARAMS),
    ""
  );

  const query = serializeCatalogListingParams({
    search: " 50% off ",
    category: "electronics",
    brands: ["SoundLab", "OpticEdge", "SoundLab"],
    minPrice: 100.5,
    maxPrice: 2500,
    minRating: 4.5,
    inStockOnly: true,
    sort: "price-desc",
    page: 3,
  });

  const decoded = new URLSearchParams(query);
  assert.equal(decoded.get("q"), "50% off");
  assert.equal(decoded.get("category"), "electronics");
  assert.deepEqual(decoded.getAll("brand"), ["OpticEdge", "SoundLab"]);
  assert.equal(decoded.get("minPrice"), "100.5");
  assert.equal(decoded.get("maxPrice"), "2500");
  assert.equal(decoded.get("minRating"), "4.5");
  assert.equal(decoded.get("inStock"), "1");
  assert.equal(decoded.get("sort"), "price-desc");
  assert.equal(decoded.get("page"), "3");
  assert.equal(query.startsWith("?"), false);

  assert.deepEqual(parseCatalogListingParams(new URLSearchParams(query)), {
    search: "50% off",
    category: "electronics",
    brands: ["OpticEdge", "SoundLab"],
    minPrice: 100.5,
    maxPrice: 2500,
    minRating: 4.5,
    inStockOnly: true,
    sort: "price-desc",
    page: 3,
  });

  assert.equal(
    serializeCatalogListingParams({
      category: "all",
      sort: "featured",
      page: 1,
      inStockOnly: false,
      minRating: 0,
      minPrice: 0,
      maxPrice: null,
      search: "",
      brands: [],
    }),
    ""
  );
});

test("uses explicit projections and a safe serializable result contract", () => {
  assert.equal(PUBLIC_CATALOG_VIEW, "public_catalog_products");
  assert.equal(CATALOG_PRODUCT_PROJECTION.includes("*"), false);
  assert.equal(CATALOG_FACET_PROJECTION, "id, brand, price");

  const success = catalogSuccess({ items: [] });
  assert.deepEqual(success, { ok: true, data: { items: [] } });

  const failure = catalogFailure(
    "query_failed",
    "Catalog data is temporarily unavailable."
  );
  assert.deepEqual(JSON.parse(JSON.stringify(failure)), failure);
  assert.equal(failure.ok, false);
  assert.equal(failure.error.code, "query_failed");
  assert.equal("details" in failure.error, false);
});
