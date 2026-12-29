import assert from "node:assert/strict";
import test from "node:test";
import { CATEGORIES, getDiscountPercent } from "../app/data/marketplace.ts";
import {
  DEFAULT_GALLERY_VIEWS,
  FALLBACK_BRAND,
  FALLBACK_CATEGORY_ID,
  FALLBACK_CATEGORY_LABEL,
  aggregateInventory,
  aggregateReviews,
  compareFeaturedProducts,
  deriveBadge,
  extractBrand,
  extractEditorialBadge,
  extractFeaturedMarker,
  extractHighlights,
  extractSpecs,
  getBrandFilterOptions,
  getCategoryLabel,
  isCanonicalProductId,
  isProductNew,
  mapProductRow,
  mapPublicReview,
  mapSampleReviews,
  mapSellerInfo,
  normalizePricePair,
  orderProductImages,
  resolveCategory,
  sanitizeImageUrl,
  selectBackdropClass,
  selectFeaturedProducts,
  selectPrimaryImage,
  selectPrimaryImageUrl,
  selectVisualKey,
  sortProductsByFeaturedOrder,
  validateProductRow,
} from "../app/data/product-mapper.ts";

const PRODUCT_ID = "9083070b-5c4d-5bab-830c-90ee46cddf3a";
const OTHER_PRODUCT_ID = "97b8bcd8-9d9e-5e03-a5fa-d8ec9ff07cc4";
const SELLER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";
const ROOT_CATEGORY_ID = "33333333-3333-4333-8333-333333333333";
const CHILD_CATEGORY_ID = "44444444-4444-4444-8444-444444444444";
const IMAGE_1_ID = "55555555-5555-4555-8555-555555555555";
const IMAGE_2_ID = "66666666-6666-4666-8666-666666666666";
const VARIANT_1_ID = "77777777-7777-4777-8777-777777777777";
const VARIANT_2_ID = "88888888-8888-4888-8888-888888888888";
const REVIEW_1_ID = "99999999-9999-4999-8999-999999999999";
const REVIEW_2_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REVIEW_3_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REVIEW_4_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const NOW = new Date("2026-12-25T10:00:00.000Z");

function validProductRow(overrides = {}) {
  return {
    id: PRODUCT_ID,
    seller_id: SELLER_ID,
    category_id: CHILD_CATEGORY_ID,
    name: "  Wireless Test Headphones  ",
    description: "Long product description",
    short_description: "Short description",
    price: 3499,
    compare_at_price: 5999,
    currency: "INR",
    status: "active",
    attributes: {
      brand: "  SoundLab  ",
      featured: true,
      badge: "Bestseller",
      highlights: ["  Great sound  ", "", 42, "Great sound", "Long battery"],
      specs: [
        { label: "Battery", value: "40 h" },
        { label: "Battery", value: "Duplicate label" },
        { label: "", value: "Missing label" },
        null,
      ],
    },
    tags: ["audio"],
    created_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function makeCategory(overrides = {}) {
  return {
    id: ROOT_CATEGORY_ID,
    parent_id: null,
    slug: "electronics",
    name: "Electronics",
    is_active: true,
    ...overrides,
  };
}

function makeSeller(overrides = {}) {
  return {
    id: SELLER_ID,
    business_name: "  SoundLab India  ",
    business_description: "Approved seller",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    ...overrides,
  };
}

function makeImage(overrides = {}) {
  return {
    id: IMAGE_1_ID,
    product_id: PRODUCT_ID,
    url: "https://cdn.example.com/products/headphones.jpg",
    alt_text: "Headphones",
    display_order: 0,
    is_primary: false,
    created_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function makeReview(overrides = {}) {
  return {
    id: REVIEW_1_ID,
    product_id: PRODUCT_ID,
    rating: 5,
    title: "Great",
    body: "Works well",
    is_verified_purchase: true,
    created_at: "2026-12-12T10:00:00.000Z",
    updated_at: "2026-12-12T10:00:00.000Z",
    ...overrides,
  };
}

function makeProduct(overrides = {}) {
  return {
    id: PRODUCT_ID,
    name: "Product",
    brand: "Brand",
    seller: "Seller",
    category: "electronics",
    categoryLabel: "Electronics",
    price: 100,
    originalPrice: 100,
    rating: 4,
    reviews: 10,
    inStock: true,
    isFeatured: false,
    dateAdded: "2026-12-01T00:00:00.000Z",
    visualKey: "headphones",
    backdropClass: "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]",
    description: "Description",
    highlights: [],
    specs: [],
    sellerInfo: {
      name: "Seller",
      rating: 0,
      totalReviews: 0,
      location: "India",
      responseTime: "",
      verified: true,
    },
    sampleReviews: [],
    galleryViews: DEFAULT_GALLERY_VIEWS.map((view) => ({ ...view })),
    ...overrides,
  };
}

function fullMappingContext(overrides = {}) {
  const categories = [
    makeCategory(),
    makeCategory({
      id: CHILD_CATEGORY_ID,
      parent_id: ROOT_CATEGORY_ID,
      slug: "audio-phones",
      name: "Audio",
    }),
  ];
  const reviews = [
    makeReview({ id: REVIEW_1_ID, rating: 5, created_at: "2026-12-12T10:00:00.000Z" }),
    makeReview({
      id: REVIEW_2_ID,
      rating: 4,
      is_verified_purchase: false,
      title: "  Good value  ",
      body: "  Comfortable for long calls  ",
      created_at: "2026-12-10T10:00:00.000Z",
    }),
    makeReview({ id: REVIEW_3_ID, rating: 3, title: null, body: null, created_at: "2026-12-08T10:00:00.000Z" }),
    makeReview({ id: REVIEW_4_ID, product_id: OTHER_PRODUCT_ID, rating: 1 }),
  ];
  return {
    categories,
    seller: makeSeller(),
    images: [
      makeImage({
        id: IMAGE_2_ID,
        url: "/images/headphones-side.jpg",
        display_order: 0,
        created_at: "2026-12-01T10:00:00.000Z",
      }),
      makeImage({
        id: IMAGE_1_ID,
        url: "https://cdn.example.com/products/headphones.jpg",
        display_order: 5,
        is_primary: true,
        created_at: "2026-12-02T10:00:00.000Z",
      }),
      makeImage({
        id: OTHER_ID,
        product_id: OTHER_PRODUCT_ID,
        url: "https://cdn.example.com/products/other.jpg",
        display_order: 0,
        is_primary: true,
      }),
    ],
    variants: [
      { id: VARIANT_1_ID, product_id: PRODUCT_ID, price: null, compare_at_price: null, is_active: true },
      { id: VARIANT_2_ID, product_id: PRODUCT_ID, price: null, compare_at_price: null, is_active: false },
    ],
    inventory: [
      { product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: true },
      { product_id: PRODUCT_ID, variant_id: VARIANT_2_ID, in_stock: true },
    ],
    reviewRatings: reviews,
    sampleReviews: reviews,
    now: NOW,
    ...overrides,
  };
}

/* -------------------------------------------------------------------------- */
/* mapProductRow + validation                                                 */
/* -------------------------------------------------------------------------- */

test("mapProductRow maps a complete product row with all related rows", () => {
  const product = mapProductRow(validProductRow(), fullMappingContext());

  assert.ok(product);
  assert.equal(product.id, PRODUCT_ID);
  assert.equal(product.name, "Wireless Test Headphones");
  assert.equal(product.brand, "SoundLab");
  assert.equal(product.seller, "SoundLab India");
  assert.equal(product.category, "electronics");
  assert.equal(product.categoryLabel, "Electronics");
  assert.equal(product.price, 3499);
  assert.equal(product.originalPrice, 5999);
  assert.equal(product.rating, 4);
  assert.equal(product.reviews, 3);
  assert.equal(product.inStock, true);
  assert.equal(product.isFeatured, true);
  assert.equal(product.isNew, true);
  assert.equal(product.dateAdded, "2026-12-01T10:00:00.000Z");
  assert.equal(product.visualKey, "headphones");
  assert.equal(
    product.imageSrc,
    "https://cdn.example.com/products/headphones.jpg"
  );
  assert.equal(
    product.backdropClass,
    "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"
  );
  assert.equal(product.badge, "Bestseller");
  assert.equal(product.description, "Long product description");
  assert.deepEqual(product.highlights, ["Great sound", "Long battery"]);
  assert.deepEqual(product.specs, [{ label: "Battery", value: "40 h" }]);
  assert.deepEqual(product.sellerInfo, {
    name: "SoundLab India",
    rating: 0,
    totalReviews: 0,
    location: "Bengaluru, Karnataka, India",
    responseTime: "",
    verified: true,
  });

  assert.equal(product.sampleReviews.length, 3);
  assert.equal(product.sampleReviews[0].id, REVIEW_1_ID);
  assert.equal(product.sampleReviews[0].author, "Verified Buyer");
  assert.equal(product.sampleReviews[0].date, "12 Dec 2026");
  assert.equal(product.sampleReviews[1].id, REVIEW_2_ID);
  assert.equal(product.sampleReviews[1].author, "ShopSphere Customer");
  assert.equal(product.sampleReviews[1].title, "Good value");
  assert.equal(product.sampleReviews[1].comment, "Comfortable for long calls");
  assert.equal(product.sampleReviews[2].id, REVIEW_3_ID);
  assert.equal(product.sampleReviews[2].title, "");
  assert.equal(product.sampleReviews[2].comment, "");

  assert.equal(product.galleryViews.length, 4);
  assert.deepEqual(product.galleryViews, DEFAULT_GALLERY_VIEWS);
  assert.notEqual(product.galleryViews, DEFAULT_GALLERY_VIEWS);
});

test("validateProductRow reports required invariant violations", () => {
  assert.deepEqual(validateProductRow(validProductRow()), {
    valid: true,
    errors: [],
  });
  assert.deepEqual(
    validateProductRow(
      validProductRow({ price: "3499.00", compare_at_price: "5999.00" })
    ),
    { valid: true, errors: [] }
  );
  assert.deepEqual(
    validateProductRow(
      validProductRow({ price: " 3499.00 ", compare_at_price: null })
    ),
    { valid: true, errors: [] }
  );

  const cases = [
    [{ id: PRODUCT_ID.toUpperCase() }, "invalid_product_id"],
    [{ id: "not-a-uuid" }, "invalid_product_id"],
    [{ seller_id: "bad" }, "invalid_seller_id"],
    [{ name: "   " }, "invalid_product_name"],
    [{ name: 123 }, "invalid_product_name"],
    [{ price: -1 }, "invalid_price"],
    [{ price: Number.NaN }, "invalid_price"],
    [{ price: Number.POSITIVE_INFINITY }, "invalid_price"],
    [{ price: "" }, "invalid_price"],
    [{ price: "   " }, "invalid_price"],
    [{ price: "abc" }, "invalid_price"],
    [{ price: "-5" }, "invalid_price"],
    [{ price: "NaN" }, "invalid_price"],
    [{ price: "Infinity" }, "invalid_price"],
    [{ currency: "USD" }, "unsupported_currency"],
    [{ currency: "inr" }, "unsupported_currency"],
    [{ status: "draft" }, "product_not_active"],
    [{ status: "inactive" }, "product_not_active"],
    [{ created_at: "not-a-date" }, "invalid_created_at"],
  ];

  for (const [override, expectedError] of cases) {
    const result = validateProductRow(validProductRow(override));
    assert.equal(result.valid, false, JSON.stringify(override));
    assert.ok(
      result.errors.includes(expectedError),
      `${JSON.stringify(override)} -> ${result.errors.join(",")}`
    );
  }
});

test("validateProductRow and mapProductRow safely reject non-object rows", () => {
  const invalidRows = [
    null,
    undefined,
    [],
    [validProductRow()],
    42,
    "product",
    true,
    Symbol("row"),
  ];

  for (const invalidRow of invalidRows) {
    assert.deepEqual(validateProductRow(invalidRow), {
      valid: false,
      errors: ["invalid_product_row"],
    });
    assert.equal(mapProductRow(invalidRow, fullMappingContext()), null);
  }
});

test("mapProductRow rejects invalid products and missing/mismatched seller", () => {
  assert.equal(
    mapProductRow(validProductRow({ currency: "USD" }), fullMappingContext()),
    null
  );
  assert.equal(
    mapProductRow(validProductRow({ status: "draft" }), fullMappingContext()),
    null
  );
  assert.equal(
    mapProductRow(validProductRow({ name: "  " }), fullMappingContext()),
    null
  );
  assert.equal(
    mapProductRow(validProductRow({ price: -5 }), fullMappingContext()),
    null
  );
  assert.equal(
    mapProductRow(validProductRow(), fullMappingContext({ seller: null })),
    null
  );
  assert.equal(
    mapProductRow(
      validProductRow(),
      fullMappingContext({ seller: makeSeller({ id: OTHER_ID }) })
    ),
    null
  );
  assert.equal(
    mapProductRow(
      validProductRow(),
      fullMappingContext({ seller: makeSeller({ business_name: "  " }) })
    ),
    null
  );
});

test("mapProductRow parses Supabase numeric string prices and falls back safely", () => {
  const numericStrings = mapProductRow(
    validProductRow({ price: "3499.50", compare_at_price: "5999.00" }),
    fullMappingContext()
  );
  assert.ok(numericStrings);
  assert.equal(numericStrings.price, 3499.5);
  assert.equal(numericStrings.originalPrice, 5999);

  for (const invalidCompareAt of [
    "",
    "   ",
    "not-a-price",
    "NaN",
    "Infinity",
    "-100",
    -100,
  ]) {
    const product = mapProductRow(
      validProductRow({
        price: "3499.50",
        compare_at_price: invalidCompareAt,
      }),
      fullMappingContext()
    );
    assert.ok(product, JSON.stringify(invalidCompareAt));
    assert.equal(product.price, 3499.5);
    assert.equal(product.originalPrice, 3499.5);
  }

  for (const invalidPrice of ["", "   ", "abc", "-5", "NaN", "Infinity", Number.NaN]) {
    assert.equal(
      mapProductRow(
        validProductRow({ price: invalidPrice }),
        fullMappingContext()
      ),
      null,
      JSON.stringify(invalidPrice)
    );
  }
});

test("mapProductRow applies every fallback for minimal/malformed data", () => {
  const minimalRow = validProductRow({
    category_id: null,
    name: "  Minimal Product  ",
    description: null,
    short_description: "  Short only  ",
    price: 500,
    compare_at_price: null,
    attributes: "not-an-object",
    created_at: "2026-01-01T00:00:00.000Z",
  });

  const product = mapProductRow(
    minimalRow,
    fullMappingContext({
      images: [],
      variants: [],
      inventory: [],
      reviewRatings: [],
      sampleReviews: [],
    })
  );

  assert.ok(product);
  assert.equal(product.name, "Minimal Product");
  assert.equal(product.brand, FALLBACK_BRAND);
  assert.equal(product.category, FALLBACK_CATEGORY_ID);
  assert.equal(product.categoryLabel, FALLBACK_CATEGORY_LABEL);
  assert.equal(product.price, 500);
  assert.equal(product.originalPrice, 500);
  assert.equal(getDiscountPercent(product.price, product.originalPrice), 0);
  assert.equal(product.rating, 0);
  assert.equal(product.reviews, 0);
  assert.equal(product.inStock, false);
  assert.equal(product.isFeatured, false);
  assert.equal(product.isNew, false);
  assert.equal(product.description, "Short only");
  assert.deepEqual(product.highlights, []);
  assert.deepEqual(product.specs, []);
  assert.deepEqual(product.sampleReviews, []);
  assert.equal("badge" in product, false);
  assert.equal("imageSrc" in product, false);
  assert.equal(product.visualKey, "headphones");
  assert.equal(product.backdropClass, selectBackdropClass("other"));
  assert.ok(product.galleryViews.length > 0);
});

test("mapProductRow prefers description then short_description and ignores malformed attributes", () => {
  const fromShort = mapProductRow(
    validProductRow({ description: "   ", short_description: " Short fallback " }),
    fullMappingContext()
  );
  assert.equal(fromShort?.description, "Short fallback");

  const noDescription = mapProductRow(
    validProductRow({ description: null, short_description: null }),
    fullMappingContext()
  );
  assert.equal(noDescription?.description, "");

  const withMalformedAttrs = mapProductRow(
    validProductRow({
      attributes: {
        brand: 42,
        featured: "true",
        badge: "x".repeat(100),
        highlights: "not-an-array",
        specs: { label: "a", value: "b" },
        visualKey: "bogus-key",
        backdropClass: "from-red-500 to-blue-500",
      },
    }),
    fullMappingContext()
  );
  assert.ok(withMalformedAttrs);
  assert.equal(withMalformedAttrs.brand, FALLBACK_BRAND);
  assert.equal(withMalformedAttrs.isFeatured, false);
  assert.deepEqual(withMalformedAttrs.highlights, []);
  assert.deepEqual(withMalformedAttrs.specs, []);
  assert.equal(withMalformedAttrs.visualKey, "headphones");
  assert.equal(
    withMalformedAttrs.backdropClass,
    "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"
  );
  // New product (24 days old) with invalid editorial badge derives "New".
  assert.equal(withMalformedAttrs.badge, "New");
});

test("mapProductRow respects sampleReviewLimit while rating uses all ratings", () => {
  const context = fullMappingContext({ sampleReviewLimit: 1 });
  const product = mapProductRow(validProductRow(), context);
  assert.ok(product);
  assert.equal(product.reviews, 3);
  assert.equal(product.rating, 4);
  assert.equal(product.sampleReviews.length, 1);
  assert.equal(product.sampleReviews[0].id, REVIEW_1_ID);
});

/* -------------------------------------------------------------------------- */
/* Brand, attributes, badges                                                  */
/* -------------------------------------------------------------------------- */

test("extractBrand uses validated attributes.brand and safe fallback", () => {
  assert.equal(extractBrand({ brand: "  SoundLab  " }), "SoundLab");
  assert.equal(extractBrand({ brand: "A".repeat(80) }).length, 80);
  assert.equal(extractBrand({ brand: "A".repeat(81) }), FALLBACK_BRAND);
  assert.equal(extractBrand({ brand: 7 }), FALLBACK_BRAND);
  assert.equal(extractBrand({ brand: "   " }), FALLBACK_BRAND);
  assert.equal(extractBrand({}), FALLBACK_BRAND);
  assert.equal(extractBrand(null), FALLBACK_BRAND);
  assert.equal(extractBrand("brand"), FALLBACK_BRAND);
  assert.equal(extractBrand(["SoundLab"]), FALLBACK_BRAND);
  assert.equal(
    extractBrand({ brand: "Sound\nLab\tPro" }),
    "Sound Lab Pro"
  );
});

test("getBrandFilterOptions deduplicates brands and excludes Unbranded", () => {
  assert.deepEqual(
    getBrandFilterOptions([
      { brand: "SoundLab" },
      { brand: "Unbranded" },
      { brand: "  SoundLab  " },
      { brand: "boAt" },
      { brand: "   " },
      { brand: "A".repeat(81) },
      { brand: "Zenith" },
    ]),
    ["SoundLab", "Zenith", "boAt"]
  );
  assert.deepEqual(getBrandFilterOptions([]), []);
  assert.deepEqual(getBrandFilterOptions([{ brand: FALLBACK_BRAND }]), []);
});

test("extractFeaturedMarker only accepts boolean true", () => {
  assert.equal(extractFeaturedMarker({ featured: true }), true);
  assert.equal(extractFeaturedMarker({ featured: "true" }), false);
  assert.equal(extractFeaturedMarker({ featured: 1 }), false);
  assert.equal(extractFeaturedMarker({}), false);
  assert.equal(extractFeaturedMarker(null), false);
});

test("extractEditorialBadge validates single-line badge strings", () => {
  assert.equal(extractEditorialBadge({ badge: " Bestseller " }), "Bestseller");
  assert.equal(extractEditorialBadge({ badge: "Eco\nPick" }), "Eco Pick");
  assert.equal(extractEditorialBadge({ badge: "   " }), undefined);
  assert.equal(extractEditorialBadge({ badge: 12 }), undefined);
  assert.equal(extractEditorialBadge({ badge: "x".repeat(41) }), undefined);
  assert.equal(extractEditorialBadge({}), undefined);
});

test("extractHighlights and extractSpecs sanitize malformed arrays", () => {
  assert.deepEqual(extractHighlights(null), []);
  assert.deepEqual(extractHighlights({ highlights: "nope" }), []);
  assert.deepEqual(extractHighlights({ highlights: {} }), []);
  assert.deepEqual(
    extractHighlights({
      highlights: ["  One  ", "", 5, null, "One", "Two\nLines", "x".repeat(301)],
    }),
    ["One", "Two Lines"]
  );

  const manyHighlights = Array.from({ length: 20 }, (_, index) => `Item ${index}`);
  assert.equal(extractHighlights({ highlights: manyHighlights }).length, 12);

  assert.deepEqual(extractSpecs(null), []);
  assert.deepEqual(extractSpecs({ specs: "nope" }), []);
  assert.deepEqual(
    extractSpecs({
      specs: [
        { label: " Color ", value: " Navy " },
        { label: "Color", value: "Duplicate" },
        { label: "Missing value" },
        { label: "", value: "Missing label" },
        { label: "Too long", value: "v".repeat(501) },
        "not-an-object",
        null,
      ],
    }),
    [{ label: "Color", value: "Navy" }]
  );

  const manySpecs = Array.from({ length: 25 }, (_, index) => ({
    label: `Label ${index}`,
    value: `Value ${index}`,
  }));
  assert.equal(extractSpecs({ specs: manySpecs }).length, 20);
});

test("isProductNew and deriveBadge apply the 30-day window and stock rule", () => {
  const created = "2026-12-01T10:00:00.000Z";
  assert.equal(isProductNew(created, NOW), true);
  assert.equal(
    isProductNew("2026-11-25T10:00:00.000Z", NOW),
    true
  );
  assert.equal(
    isProductNew("2026-11-25T09:59:59.999Z", NOW),
    false
  );
  assert.equal(isProductNew("2026-12-26T10:00:00.000Z", NOW), false);
  assert.equal(isProductNew("invalid", NOW), false);
  assert.equal(isProductNew(created, new Date("invalid")), false);

  assert.equal(
    deriveBadge({ attributes: { badge: "Eco Pick" }, createdAt: created, inStock: true, now: NOW }),
    "Eco Pick"
  );
  assert.equal(
    deriveBadge({ attributes: {}, createdAt: created, inStock: true, now: NOW }),
    "New"
  );
  assert.equal(
    deriveBadge({ attributes: {}, createdAt: "2026-01-01T10:00:00.000Z", inStock: true, now: NOW }),
    undefined
  );
  assert.equal(
    deriveBadge({ attributes: { badge: "Eco Pick" }, createdAt: created, inStock: false, now: NOW }),
    undefined
  );
  assert.equal(
    deriveBadge({ attributes: {}, createdAt: created, inStock: false, now: NOW }),
    undefined
  );
});

/* -------------------------------------------------------------------------- */
/* Categories                                                                 */
/* -------------------------------------------------------------------------- */

test("resolveCategory walks active hierarchy to a storefront root", () => {
  const categories = [
    makeCategory(),
    makeCategory({
      id: CHILD_CATEGORY_ID,
      parent_id: ROOT_CATEGORY_ID,
      slug: "audio",
      name: "Audio",
    }),
    makeCategory({
      id: OTHER_ID,
      parent_id: CHILD_CATEGORY_ID,
      slug: "headphones",
      name: "Headphones",
    }),
  ];

  assert.deepEqual(resolveCategory(ROOT_CATEGORY_ID, categories), {
    category: "electronics",
    categoryLabel: "Electronics",
  });
  assert.deepEqual(resolveCategory(CHILD_CATEGORY_ID, categories), {
    category: "electronics",
    categoryLabel: "Electronics",
  });
  assert.deepEqual(resolveCategory(OTHER_ID, categories), {
    category: "electronics",
    categoryLabel: "Electronics",
  });
});

test("resolveCategory falls back to other for missing, inactive, broken, or unmapped chains", () => {
  const fallback = { category: "other", categoryLabel: "Other" };
  assert.deepEqual(resolveCategory(null, []), fallback);
  assert.deepEqual(resolveCategory(undefined, []), fallback);
  assert.deepEqual(resolveCategory("unknown", []), fallback);

  const activeRoot = makeCategory({ slug: "home", name: "Home" });
  assert.deepEqual(resolveCategory(ROOT_CATEGORY_ID, [activeRoot]), fallback);

  const inactiveRoot = makeCategory({ is_active: false });
  assert.deepEqual(resolveCategory(ROOT_CATEGORY_ID, [inactiveRoot]), fallback);

  const activeRootCategory = makeCategory();
  const inactiveChild = makeCategory({
    id: CHILD_CATEGORY_ID,
    parent_id: ROOT_CATEGORY_ID,
    is_active: false,
  });
  assert.deepEqual(
    resolveCategory(CHILD_CATEGORY_ID, [activeRootCategory, inactiveChild]),
    fallback
  );

  const orphan = makeCategory({
    id: CHILD_CATEGORY_ID,
    parent_id: OTHER_ID,
    slug: "orphan",
  });
  assert.deepEqual(resolveCategory(CHILD_CATEGORY_ID, [orphan]), fallback);

  const cycleA = makeCategory({ id: ROOT_CATEGORY_ID, parent_id: OTHER_ID });
  const cycleB = makeCategory({ id: OTHER_ID, parent_id: ROOT_CATEGORY_ID });
  assert.deepEqual(resolveCategory(ROOT_CATEGORY_ID, [cycleA, cycleB]), fallback);

  // "other" is never treated as a database root slug.
  const otherRoot = makeCategory({ slug: "other" });
  assert.deepEqual(resolveCategory(ROOT_CATEGORY_ID, [otherRoot]), fallback);
});

test("resolveCategory treats duplicate category IDs as ambiguous", () => {
  const fallback = { category: "other", categoryLabel: "Other" };
  const activeRoot = makeCategory();
  const conflictingRoot = makeCategory({
    id: ROOT_CATEGORY_ID,
    slug: "fashion",
    name: "Fashion",
  });
  const inactiveRoot = makeCategory({
    id: ROOT_CATEGORY_ID,
    is_active: false,
  });

  // Duplicate requested category ID in either order.
  assert.deepEqual(
    resolveCategory(ROOT_CATEGORY_ID, [activeRoot, conflictingRoot]),
    fallback
  );
  assert.deepEqual(
    resolveCategory(ROOT_CATEGORY_ID, [conflictingRoot, activeRoot]),
    fallback
  );
  assert.deepEqual(
    resolveCategory(ROOT_CATEGORY_ID, [inactiveRoot, activeRoot]),
    fallback
  );
  assert.deepEqual(
    resolveCategory(ROOT_CATEGORY_ID, [activeRoot, inactiveRoot]),
    fallback
  );
  // Duplicate identical records are still ambiguous.
  assert.deepEqual(
    resolveCategory(ROOT_CATEGORY_ID, [activeRoot, { ...activeRoot }]),
    fallback
  );

  const activeChild = makeCategory({
    id: CHILD_CATEGORY_ID,
    parent_id: ROOT_CATEGORY_ID,
    slug: "audio",
    name: "Audio",
  });
  const conflictingChild = makeCategory({
    id: CHILD_CATEGORY_ID,
    parent_id: ROOT_CATEGORY_ID,
    slug: "audio-2",
    name: "Audio 2",
  });

  // Duplicate parent ID in either input order.
  assert.deepEqual(
    resolveCategory(CHILD_CATEGORY_ID, [
      activeChild,
      activeRoot,
      conflictingRoot,
    ]),
    fallback
  );
  assert.deepEqual(
    resolveCategory(CHILD_CATEGORY_ID, [
      conflictingRoot,
      activeRoot,
      activeChild,
    ]),
    fallback
  );
  // Duplicate requested child ID.
  assert.deepEqual(
    resolveCategory(CHILD_CATEGORY_ID, [
      activeRoot,
      activeChild,
      conflictingChild,
    ]),
    fallback
  );

  // A duplicate unrelated category must not invalidate a clean chain.
  const unrelatedA = makeCategory({
    id: OTHER_ID,
    parent_id: null,
    slug: "books",
    name: "Books",
  });
  const unrelatedB = makeCategory({
    id: OTHER_ID,
    parent_id: null,
    slug: "toys",
    name: "Toys",
  });
  assert.deepEqual(
    resolveCategory(CHILD_CATEGORY_ID, [
      activeRoot,
      activeChild,
      unrelatedA,
      unrelatedB,
    ]),
    { category: "electronics", categoryLabel: "Electronics" }
  );
});

test("getCategoryLabel returns storefront labels and Other fallback", () => {
  for (const category of CATEGORIES) {
    assert.equal(getCategoryLabel(category.id), category.name);
  }
  assert.equal(getCategoryLabel("other"), "Other");
  assert.equal(getCategoryLabel("not-a-category"), "Other");
});

/* -------------------------------------------------------------------------- */
/* Pricing                                                                    */
/* -------------------------------------------------------------------------- */

test("normalizePricePair keeps valid compare-at and never drops below price", () => {
  assert.deepEqual(normalizePricePair(100, 150), {
    price: 100,
    originalPrice: 150,
  });
  assert.deepEqual(normalizePricePair(100, 100), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, 99), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, null), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, undefined), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, Number.NaN), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, Number.POSITIVE_INFINITY), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(100, "150"), {
    price: 100,
    originalPrice: 150,
  });
  assert.deepEqual(normalizePricePair("3499.00", "5999.00"), {
    price: 3499,
    originalPrice: 5999,
  });
  assert.deepEqual(normalizePricePair(" 100.50 ", " 150.75 "), {
    price: 100.5,
    originalPrice: 150.75,
  });
  assert.deepEqual(normalizePricePair("100", "100.00"), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair("100", "99.99"), {
    price: 100,
    originalPrice: 100,
  });
  assert.deepEqual(normalizePricePair(0, 0), {
    price: 0,
    originalPrice: 0,
  });
  assert.deepEqual(normalizePricePair("0", "0.00"), {
    price: 0,
    originalPrice: 0,
  });

  for (const invalidCompareAt of [
    "",
    "   ",
    "not-a-price",
    "NaN",
    "Infinity",
    "-10",
    -10,
  ]) {
    assert.deepEqual(
      normalizePricePair(100, invalidCompareAt),
      { price: 100, originalPrice: 100 },
      JSON.stringify(invalidCompareAt)
    );
  }

  for (const invalidPrice of [
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    "",
    "   ",
    "abc",
    "-1",
    "-0.01",
    "NaN",
    "Infinity",
    "1,000",
    "12px",
    "0x10",
    null,
    undefined,
    true,
    {},
  ]) {
    assert.equal(
      normalizePricePair(invalidPrice, 150),
      null,
      JSON.stringify(invalidPrice)
    );
  }
});

test("isCanonicalProductId rejects non-canonical UUID forms", () => {
  assert.equal(isCanonicalProductId(PRODUCT_ID), true);
  assert.equal(isCanonicalProductId(PRODUCT_ID.toUpperCase()), false);
  assert.equal(isCanonicalProductId(` ${PRODUCT_ID}`), false);
  assert.equal(isCanonicalProductId("1"), false);
  assert.equal(isCanonicalProductId(123), false);
});

/* -------------------------------------------------------------------------- */
/* Inventory                                                                  */
/* -------------------------------------------------------------------------- */

test("aggregateInventory applies product-level priority and variant fallback", () => {
  const activeVariant = {
    id: VARIANT_1_ID,
    product_id: PRODUCT_ID,
    price: null,
    compare_at_price: null,
    is_active: true,
  };
  const inactiveVariant = {
    id: VARIANT_2_ID,
    product_id: PRODUCT_ID,
    price: null,
    compare_at_price: null,
    is_active: false,
  };

  assert.deepEqual(aggregateInventory(PRODUCT_ID, [], [activeVariant]), {
    inStock: false,
    variantStock: { [VARIANT_1_ID]: false },
  });

  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [{ product_id: PRODUCT_ID, variant_id: null, in_stock: true }],
      []
    ),
    { inStock: true, variantStock: {} }
  );

  // Product-level false overrides an in-stock variant.
  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [
        { product_id: PRODUCT_ID, variant_id: null, in_stock: false },
        { product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: true },
      ],
      [activeVariant]
    ),
    { inStock: false, variantStock: { [VARIANT_1_ID]: true } }
  );

  // Product-level true overrides an out-of-stock variant.
  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [
        { product_id: PRODUCT_ID, variant_id: null, in_stock: true },
        { product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: false },
      ],
      [activeVariant]
    ),
    { inStock: true, variantStock: { [VARIANT_1_ID]: false } }
  );

  // Variant fallback ignores inactive variants and other products.
  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [
        { product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: false },
        { product_id: PRODUCT_ID, variant_id: VARIANT_2_ID, in_stock: true },
        { product_id: OTHER_PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: true },
        { product_id: PRODUCT_ID, variant_id: OTHER_ID, in_stock: true },
      ],
      [activeVariant, inactiveVariant]
    ),
    { inStock: false, variantStock: { [VARIANT_1_ID]: false } }
  );

  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [{ product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: true }],
      [activeVariant, inactiveVariant]
    ),
    { inStock: true, variantStock: { [VARIANT_1_ID]: true } }
  );

  // Unknown variant rows without the active variant list cannot mark stock.
  assert.deepEqual(
    aggregateInventory(
      PRODUCT_ID,
      [{ product_id: PRODUCT_ID, variant_id: VARIANT_1_ID, in_stock: true }],
      []
    ),
    { inStock: false, variantStock: {} }
  );

  assert.deepEqual(
    aggregateInventory(
      "invalid-id",
      [{ product_id: "invalid-id", variant_id: null, in_stock: true }],
      []
    ),
    { inStock: false, variantStock: {} }
  );
});

/* -------------------------------------------------------------------------- */
/* Images                                                                     */
/* -------------------------------------------------------------------------- */

test("sanitizeImageUrl accepts only https URLs and root-relative paths", () => {
  assert.equal(sanitizeImageUrl("/images/product.jpg"), "/images/product.jpg");
  assert.equal(sanitizeImageUrl("  /images/product.jpg  "), "/images/product.jpg");
  assert.equal(
    sanitizeImageUrl("https://cdn.example.com/products/p.jpg?width=600"),
    "https://cdn.example.com/products/p.jpg?width=600"
  );

  for (const invalid of [
    null,
    undefined,
    123,
    "",
    "   ",
    "http://cdn.example.com/p.jpg",
    "//cdn.example.com/p.jpg",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "blob:https://example.com/id",
    "https://user:pass@cdn.example.com/p.jpg",
    "/\\evil.example.com/p.jpg",
    "https:\\\\evil.example.com/p.jpg",
    "/images/my photo.jpg",
    "https://cdn.example.com/my photo.jpg",
    "images/product.jpg",
    `/${"a".repeat(2050)}`,
  ]) {
    assert.equal(sanitizeImageUrl(invalid), undefined, String(invalid).slice(0, 60));
  }
});

test("orderProductImages orders primary first then display_order, created_at, id", () => {
  const images = [
    makeImage({ id: IMAGE_2_ID, display_order: 0, created_at: "2026-12-02T00:00:00.000Z" }),
    makeImage({ id: IMAGE_1_ID, display_order: 5, is_primary: true }),
    makeImage({ id: OTHER_ID, display_order: 0, created_at: "2026-12-01T00:00:00.000Z" }),
  ];

  const ordered = orderProductImages(images, PRODUCT_ID);
  assert.deepEqual(
    ordered.map((image) => image.id),
    [IMAGE_1_ID, OTHER_ID, IMAGE_2_ID]
  );
  assert.equal(selectPrimaryImage(images, PRODUCT_ID)?.id, IMAGE_1_ID);
  assert.equal(
    selectPrimaryImageUrl(images, PRODUCT_ID),
    "https://cdn.example.com/products/headphones.jpg"
  );

  // Same display_order falls back to created_at, then id.
  const sameOrder = [
    makeImage({ id: OTHER_ID, display_order: 1, created_at: "2026-12-02T00:00:00.000Z" }),
    makeImage({ id: IMAGE_2_ID, display_order: 1, created_at: "2026-12-01T00:00:00.000Z" }),
    makeImage({ id: IMAGE_1_ID, display_order: 1, created_at: "2026-12-01T00:00:00.000Z" }),
  ];
  assert.deepEqual(
    orderProductImages(sameOrder, PRODUCT_ID).map((image) => image.id),
    [IMAGE_1_ID, IMAGE_2_ID, OTHER_ID]
  );
});

test("orderProductImages skips invalid URLs and falls back past an invalid primary", () => {
  const images = [
    makeImage({ id: IMAGE_1_ID, url: "javascript:alert(1)", is_primary: true }),
    makeImage({ id: IMAGE_2_ID, url: "http://insecure.example.com/p.jpg" }),
    makeImage({ id: OTHER_ID, url: "/images/valid.jpg" }),
  ];

  assert.deepEqual(
    orderProductImages(images, PRODUCT_ID).map((image) => image.id),
    [OTHER_ID]
  );
  assert.equal(selectPrimaryImageUrl(images, PRODUCT_ID), "/images/valid.jpg");
  assert.equal(selectPrimaryImageUrl([], PRODUCT_ID), undefined);
  assert.equal(selectPrimaryImageUrl(images, OTHER_PRODUCT_ID), undefined);
  assert.equal(selectPrimaryImage([], PRODUCT_ID), undefined);
});

/* -------------------------------------------------------------------------- */
/* Seller                                                                     */
/* -------------------------------------------------------------------------- */

test("mapSellerInfo maps only public storefront fields with sentinel metrics", () => {
  assert.deepEqual(mapSellerInfo(makeSeller()), {
    name: "SoundLab India",
    rating: 0,
    totalReviews: 0,
    location: "Bengaluru, Karnataka, India",
    responseTime: "",
    verified: true,
  });

  assert.deepEqual(
    mapSellerInfo(makeSeller({ city: null, state: "  ", country: "India" })),
    {
      name: "SoundLab India",
      rating: 0,
      totalReviews: 0,
      location: "India",
      responseTime: "",
      verified: true,
    }
  );

  assert.equal(
    mapSellerInfo(makeSeller({ city: null, state: null, country: null }))
      ?.location,
    "Location unavailable"
  );
  assert.equal(mapSellerInfo(null), null);
  assert.equal(mapSellerInfo(undefined), null);
  assert.equal(mapSellerInfo(makeSeller({ business_name: "   " })), null);
  assert.equal(mapSellerInfo(makeSeller({ id: "not-a-uuid" })), null);
  assert.equal(mapSellerInfo(makeSeller(), OTHER_ID), null);
  assert.ok(mapSellerInfo(makeSeller(), SELLER_ID));
});

/* -------------------------------------------------------------------------- */
/* Reviews                                                                    */
/* -------------------------------------------------------------------------- */

test("aggregateReviews computes rounded average and count, ignoring invalid rows", () => {
  assert.deepEqual(aggregateReviews([]), { rating: 0, reviews: 0 });
  assert.deepEqual(
    aggregateReviews([
      { product_id: PRODUCT_ID, rating: 5 },
      { product_id: PRODUCT_ID, rating: 4 },
      { product_id: PRODUCT_ID, rating: 4 },
    ]),
    { rating: 4.3, reviews: 3 }
  );

  assert.deepEqual(
    aggregateReviews(
      [
        { product_id: PRODUCT_ID, rating: 5 },
        { product_id: OTHER_PRODUCT_ID, rating: 1 },
        { product_id: PRODUCT_ID, rating: 0 },
        { product_id: PRODUCT_ID, rating: 6 },
        { product_id: PRODUCT_ID, rating: 4.5 },
        { product_id: PRODUCT_ID, rating: "5" },
      ],
      PRODUCT_ID
    ),
    { rating: 5, reviews: 1 }
  );
});

test("mapPublicReview maps fields with privacy-safe author and UTC date", () => {
  const verified = mapPublicReview(makeReview());
  assert.deepEqual(verified, {
    id: REVIEW_1_ID,
    author: "Verified Buyer",
    rating: 5,
    date: "12 Dec 2026",
    title: "Great",
    comment: "Works well",
    verified: true,
  });

  const anonymous = mapPublicReview(
    makeReview({
      id: REVIEW_2_ID,
      is_verified_purchase: false,
      title: "  ",
      body: null,
      rating: 4,
      created_at: "2026-12-31T23:30:00.000-05:00",
    })
  );
  assert.deepEqual(anonymous, {
    id: REVIEW_2_ID,
    author: "ShopSphere Customer",
    rating: 4,
    date: "01 Jan 2027",
    title: "",
    comment: "",
    verified: false,
  });

  assert.equal(mapPublicReview(makeReview({ id: "bad" })), null);
  assert.equal(mapPublicReview(makeReview({ rating: 0 })), null);
  assert.equal(mapPublicReview(makeReview({ rating: 5.5 })), null);
  assert.equal(mapPublicReview(makeReview({ created_at: "bad-date" })), null);
});

test("mapSampleReviews filters, sorts newest first, and honors limit", () => {
  const reviews = [
    makeReview({ id: REVIEW_2_ID, created_at: "2026-12-10T10:00:00.000Z" }),
    makeReview({ id: REVIEW_1_ID, created_at: "2026-12-12T10:00:00.000Z" }),
    makeReview({ id: REVIEW_3_ID, created_at: "2026-12-12T10:00:00.000Z", rating: 0 }),
    makeReview({ id: REVIEW_4_ID, product_id: OTHER_PRODUCT_ID, created_at: "2026-12-20T10:00:00.000Z" }),
    makeReview({ id: OTHER_ID, created_at: "2026-12-12T10:00:00.000Z" }),
  ];

  assert.deepEqual(
    mapSampleReviews(reviews, { productId: PRODUCT_ID }).map((review) => review.id),
    [OTHER_ID, REVIEW_1_ID, REVIEW_2_ID]
  );
  assert.deepEqual(
    mapSampleReviews(reviews, { productId: PRODUCT_ID, limit: 2 }).map((review) => review.id),
    [OTHER_ID, REVIEW_1_ID]
  );
  assert.deepEqual(
    mapSampleReviews(reviews, { productId: PRODUCT_ID, limit: 0 }),
    []
  );
  assert.deepEqual(
    mapSampleReviews(reviews, { productId: PRODUCT_ID, limit: -3 }),
    []
  );
});

/* -------------------------------------------------------------------------- */
/* Featured ordering and selection                                            */
/* -------------------------------------------------------------------------- */

test("sortProductsByFeaturedOrder is deterministic and never drops products", () => {
  const products = [
    makeProduct({ id: "00000000-0000-4000-8000-000000000003", rating: 4.5, reviews: 20, dateAdded: "2026-12-02T00:00:00.000Z" }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000002", rating: 4.5, reviews: 20, dateAdded: "2026-12-02T00:00:00.000Z" }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000001", rating: 4.9, reviews: 5, inStock: true }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000004", rating: 5.0, reviews: 100, inStock: false }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000005", rating: 4.5, reviews: 30, dateAdded: "2026-12-01T00:00:00.000Z" }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000006", rating: 4.5, reviews: 30, dateAdded: "2026-12-03T00:00:00.000Z" }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000007", isFeatured: true, rating: 1, reviews: 0, inStock: false }),
  ];

  const sorted = sortProductsByFeaturedOrder(products);
  assert.equal(sorted.length, products.length);
  assert.deepEqual(
    sorted.map((product) => product.id),
    [
      "00000000-0000-4000-8000-000000000007", // explicit featured marker first
      "00000000-0000-4000-8000-000000000001", // in-stock, top rating
      "00000000-0000-4000-8000-000000000006", // in-stock, 4.5/30, newest
      "00000000-0000-4000-8000-000000000005", // in-stock, 4.5/30, older
      "00000000-0000-4000-8000-000000000002", // in-stock, 4.5/20, id order
      "00000000-0000-4000-8000-000000000003", // in-stock, 4.5/20, higher id
      "00000000-0000-4000-8000-000000000004", // out-of-stock last
    ]
  );
  assert.equal(compareFeaturedProducts(sorted[0], sorted[1]) < 0, true);
});

test("selectFeaturedProducts returns only explicitly marked products when any exist", () => {
  const markedA = makeProduct({ id: "00000000-0000-4000-8000-00000000000a", isFeatured: true, rating: 3 });
  const markedB = makeProduct({ id: "00000000-0000-4000-8000-00000000000b", isFeatured: true, rating: 4 });
  const unmarkedTop = makeProduct({ id: "00000000-0000-4000-8000-00000000000c", rating: 5 });

  assert.deepEqual(
    selectFeaturedProducts([markedA, unmarkedTop, markedB]).map((product) => product.id),
    [markedB.id, markedA.id]
  );
  assert.deepEqual(
    selectFeaturedProducts([markedA, unmarkedTop, markedB], 1).map((product) => product.id),
    [markedB.id]
  );
});

test("selectFeaturedProducts falls back to top deterministic ordering and respects limit", () => {
  const products = [
    makeProduct({ id: "00000000-0000-4000-8000-000000000001", rating: 3, inStock: true }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000002", rating: 5, inStock: true }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000003", rating: 5, inStock: false }),
    makeProduct({ id: "00000000-0000-4000-8000-000000000004", rating: 4, inStock: true }),
  ];

  assert.deepEqual(
    selectFeaturedProducts(products, 2).map((product) => product.id),
    [
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000004",
    ]
  );
  assert.deepEqual(selectFeaturedProducts(products, 0), []);
  assert.deepEqual(selectFeaturedProducts([], 8), []);
});

/* -------------------------------------------------------------------------- */
/* Visual key and backdrop fallbacks                                          */
/* -------------------------------------------------------------------------- */

test("selectVisualKey and selectBackdropClass always return fixed valid values", () => {
  const validVisualKeys = new Set([
    "headphones",
    "smartwatch",
    "handbag",
    "sneaker",
    "lamp",
    "skincare",
    "blocks",
    "sunglasses",
    "speaker",
    "book",
    "backpack",
    "bottle",
    "candle",
    "wallet",
    "cream",
    "puzzle",
  ]);

  for (const category of [...CATEGORIES.map((entry) => entry.id), "other"]) {
    const visualKey = selectVisualKey(category);
    const backdropClass = selectBackdropClass(category);
    assert.ok(validVisualKeys.has(visualKey), `${category} -> ${visualKey}`);
    assert.match(backdropClass, /^from-\[#/);
  }

  // Runtime-unknown categories, including Object prototype names, never leak.
  for (const unknownCategory of [
    "unknown-category",
    "constructor",
    "toString",
    "__proto__",
  ]) {
    assert.ok(validVisualKeys.has(selectVisualKey(unknownCategory)));
    assert.equal(
      selectBackdropClass(unknownCategory),
      "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"
    );
  }
  assert.equal(selectVisualKey("other"), "headphones");
  assert.equal(
    selectBackdropClass("other"),
    "from-[#F1F5F9] via-[#F1F5F9] to-[#E8EEF5]"
  );
});
