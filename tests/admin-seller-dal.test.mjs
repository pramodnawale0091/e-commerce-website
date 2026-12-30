import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ADMIN_SELLER_DETAIL_PROJECTION,
  ADMIN_SELLER_LIST_PROJECTION,
  ADMIN_SELLER_REVIEW_TABLE,
  createAdminSellerReviewDal,
  getSellerApplicationForAdmin,
  listPendingSellerApplications,
} from "../lib/admin/seller-review-dal.ts";
import { createAuthDal } from "../lib/auth/dal.ts";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";
import {
  ADMIN_SELLER_VALIDATION_MESSAGES,
  FORBIDDEN_ADMIN_SELLER_INPUT_KEYS,
  REJECTION_REASON_MAX_LENGTH,
  hasForbiddenAdminSellerFormFields,
  isForbiddenAdminSellerFieldName,
  normalizeSellerApplicationId,
  validateRejectionReason,
} from "../lib/admin/seller-review-validation.ts";

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SELLER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const ADMIN_PROFILE = {
  id: ADMIN_ID,
  fullName: "Ada Admin",
  role: "admin",
};

const SENSITIVE_MARKERS = [
  "RAW_INTERNAL_ERROR",
  "secret-token",
  "sb_secret_",
  "service_role",
  "SUPABASE_SERVICE_ROLE_KEY",
  "password_hash",
  "auth.users",
  "postgres",
  "constraint",
  "row-level security",
  "stack",
];

function assertSafeResult(result) {
  const serialized = JSON.stringify(result);
  for (const marker of SENSITIVE_MARKERS) {
    assert.equal(
      serialized.toLowerCase().includes(marker.toLowerCase()),
      false,
      `DAL result must not contain ${marker}`
    );
  }
}

function errorResult(code) {
  return {
    status: "error",
    error: {
      code,
      message: SELLER_ERROR_MESSAGES[code],
    },
  };
}

function validListRow(overrides = {}) {
  return {
    id: SELLER_ID,
    business_name: "Sharma Traders",
    business_email: "sales@sharmatraders.in",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    approval_status: "pending",
    created_at: "2026-01-02T03:04:05.000Z",
    ...overrides,
  };
}

function validDetailRow(overrides = {}) {
  return {
    id: SELLER_ID,
    business_name: "Sharma Traders",
    business_description: "Quality goods",
    business_email: "sales@sharmatraders.in",
    business_phone: "+91 98765 43210",
    gstin: "27AAPFU0939F1ZV",
    pan_number: "AAPFU0939F",
    address_line1: "12 MG Road",
    address_line2: "Suite 4",
    city: "Pune",
    state: "Maharashtra",
    postal_code: "411001",
    country: "India",
    approval_status: "pending",
    rejection_reason: null,
    approved_at: null,
    created_at: "2026-01-02T03:04:05.000Z",
    ...overrides,
  };
}

function createMockClient(options = {}) {
  const listResult =
    options.listResult !== undefined
      ? options.listResult
      : { data: [], error: null };
  const detailResult =
    options.detailResult !== undefined
      ? options.detailResult
      : { data: null, error: null };
  const { listThrows = null, detailThrows = null, fromThrows = null } = options;
  const calls = {
    from: [],
    select: [],
    eq: [],
    order: [],
    maybeSingle: 0,
  };

  const client = {
    from(table) {
      calls.from.push(table);
      if (fromThrows) throw fromThrows;
      return {
        select(columns) {
          calls.select.push(columns);
          return {
            eq(column, value) {
              calls.eq.push([column, value]);
              return {
                order(orderColumn, orderOptions) {
                  calls.order.push([orderColumn, orderOptions]);
                  if (listThrows) throw listThrows;
                  return Promise.resolve(listResult);
                },
                async maybeSingle() {
                  calls.maybeSingle += 1;
                  if (detailThrows) throw detailThrows;
                  return detailResult;
                },
              };
            },
          };
        },
      };
    },
  };

  return { calls, client };
}

function createHarness(options = {}) {
  const profile = Object.prototype.hasOwnProperty.call(options, "profile")
    ? options.profile
    : ADMIN_PROFILE;
  const {
    requireAdminThrows = null,
    createClientThrows = null,
    listResult,
    detailResult,
    listThrows = null,
    detailThrows = null,
    fromThrows = null,
  } = options;
  const mock = createMockClient({
    listResult,
    detailResult,
    listThrows,
    detailThrows,
    fromThrows,
  });
  const calls = { requireAdmin: 0, createClient: 0 };

  const dal = createAdminSellerReviewDal({
    async requireAdmin() {
      calls.requireAdmin += 1;
      if (requireAdminThrows) throw requireAdminThrows;
      return profile;
    },
    async createClient() {
      calls.createClient += 1;
      if (createClientThrows) throw createClientThrows;
      return mock.client;
    },
  });

  return { dal, calls, mockCalls: mock.calls };
}

test("exports admin seller DAL surface and explicit safe projections", () => {
  assert.equal(ADMIN_SELLER_REVIEW_TABLE, "seller_profiles");
  assert.equal(typeof createAdminSellerReviewDal, "function");
  assert.equal(typeof listPendingSellerApplications, "function");
  assert.equal(typeof getSellerApplicationForAdmin, "function");

  assert.equal(
    ADMIN_SELLER_LIST_PROJECTION,
    "id, business_name, business_email, city, state, country, approval_status, created_at"
  );
  assert.equal(
    ADMIN_SELLER_DETAIL_PROJECTION,
    "id, business_name, business_description, business_email, business_phone, gstin, pan_number, address_line1, address_line2, city, state, postal_code, country, approval_status, rejection_reason, approved_at, created_at"
  );

  for (const projection of [
    ADMIN_SELLER_LIST_PROJECTION,
    ADMIN_SELLER_DETAIL_PROJECTION,
  ]) {
    for (const forbidden of [
      "password",
      "token",
      "metadata",
      "email_verified",
      "role",
      "auth.users",
      "phone_number",
    ]) {
      assert.equal(
        projection.toLowerCase().includes(forbidden),
        false,
        `${forbidden} must not be selected`
      );
    }
  }

  const source = readFileSync(
    new URL("../lib/admin/seller-review-dal.ts", import.meta.url),
    "utf8"
  );
  assert.match(source, /import\s+"server-only"/);
  assert.match(source, /requireRole\("admin"\)/);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(source.includes("@supabase/"), false);
  assert.equal(source.includes("getSession"), false);
});

test("pending list requires an exact verified admin profile and never trusts caller identity", async () => {
  const rejectedProfiles = [
    null,
    undefined,
    {},
    "admin",
    { id: ADMIN_ID, role: "customer" },
    { id: ADMIN_ID, role: "seller" },
    { id: ADMIN_ID, role: "superadmin" },
    { id: ADMIN_ID, role: "admin " },
    { id: "", role: "admin" },
    { id: "   ", role: "admin" },
    { id: 123, role: "admin" },
  ];

  for (const profile of rejectedProfiles) {
    const { dal, calls, mockCalls } = createHarness({ profile });
    const result = await dal.listPendingSellerApplications();

    assert.deepEqual(result, errorResult("forbidden"), JSON.stringify(profile));
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.createClient, 0);
    assert.equal(mockCalls.from.length, 0);
    assertSafeResult(result);
  }

  const throwing = createHarness({
    requireAdminThrows: new Error("NEXT_REDIRECT /login"),
  });
  const throwingResult = await throwing.dal.listPendingSellerApplications();
  assert.deepEqual(throwingResult, errorResult("forbidden"));
  assert.equal(throwing.calls.createClient, 0);
  assert.equal(throwing.mockCalls.from.length, 0);
  assertSafeResult(throwingResult);

  for (const profile of rejectedProfiles) {
    const { dal, calls, mockCalls } = createHarness({ profile });
    const result = await dal.getSellerApplicationForAdmin(SELLER_ID);

    assert.deepEqual(result, errorResult("forbidden"), JSON.stringify(profile));
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.createClient, 0);
    assert.equal(mockCalls.from.length, 0);
    assertSafeResult(result);
  }
});

test("pending list uses explicit projection, pending filter, ordering, and maps only safe fields", async () => {
  const rowWithExtras = {
    ...validListRow(),
    password_hash: "SHOULD_NOT_LEAK",
    role: "admin",
    auth_metadata: { token: "secret-token" },
  };
  const { dal, mockCalls } = createHarness({
    listResult: { data: [rowWithExtras, validListRow({ id: OTHER_ID })], error: null },
  });

  const result = await dal.listPendingSellerApplications();

  assert.deepEqual(mockCalls.from, ["seller_profiles"]);
  assert.deepEqual(mockCalls.select, [ADMIN_SELLER_LIST_PROJECTION]);
  assert.deepEqual(mockCalls.eq, [["approval_status", "pending"]]);
  assert.deepEqual(mockCalls.order, [
    ["created_at", { ascending: true }],
  ]);
  assert.equal(mockCalls.maybeSingle, 0);

  assert.equal(result.status, "ok");
  assert.equal(result.applications.length, 2);
  assert.deepEqual(result.applications[0], {
    id: SELLER_ID,
    businessName: "Sharma Traders",
    businessEmail: "sales@sharmatraders.in",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    approvalStatus: "pending",
    createdAt: "2026-01-02T03:04:05.000Z",
  });
  assert.deepEqual(Object.keys(result.applications[0]).sort(), [
    "approvalStatus",
    "businessEmail",
    "businessName",
    "city",
    "country",
    "createdAt",
    "id",
    "state",
  ]);
  assert.equal(JSON.stringify(result).includes("SHOULD_NOT_LEAK"), false);
  assert.equal(JSON.stringify(result).includes("secret-token"), false);
  assert.equal(JSON.stringify(result).includes("admin"), false);
  assertSafeResult(result);
});

test("pending list handles empty results, database failures, malformed rows, and network errors safely", async () => {
  const empty = createHarness({ listResult: { data: [], error: null } });
  assert.deepEqual(await empty.dal.listPendingSellerApplications(), {
    status: "ok",
    applications: [],
  });

  const failureCases = [
    {
      label: "database error",
      options: {
        listResult: {
          data: null,
          error: {
            code: "42501",
            message: "RAW_INTERNAL_ERROR permission denied seller_profiles",
            details: "secret-token",
          },
        },
      },
      expected: errorResult("forbidden"),
    },
    {
      label: "network result error",
      options: {
        listResult: {
          data: null,
          error: { code: "network", message: "RAW_INTERNAL_ERROR fetch failed" },
        },
      },
      expected: errorResult("network"),
    },
    {
      label: "configuration error",
      options: {
        listResult: {
          data: null,
          error: { code: "configuration", message: "Missing Supabase environment variables" },
        },
      },
      expected: errorResult("configuration"),
    },
    {
      label: "order throws network error",
      options: { listThrows: new TypeError("fetch failed") },
      expected: errorResult("network"),
    },
    {
      label: "order throws unknown error",
      options: { listThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "from throws unknown error",
      options: { fromThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "client creation throws",
      options: {
        createClientThrows: new Error("RAW_INTERNAL_ERROR secret-token"),
      },
      expected: errorResult("generic"),
    },
    {
      label: "null data",
      options: { listResult: { data: null, error: null } },
      expected: errorResult("generic"),
    },
    {
      label: "object data",
      options: { listResult: { data: {}, error: null } },
      expected: errorResult("generic"),
    },
    {
      label: "malformed missing fields",
      options: {
        listResult: { data: [{ id: SELLER_ID }], error: null },
      },
      expected: errorResult("generic"),
    },
    {
      label: "non-pending row",
      options: {
        listResult: {
          data: [validListRow({ approval_status: "approved" })],
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
    {
      label: "invalid timestamp",
      options: {
        listResult: {
          data: [validListRow({ created_at: "not-a-date" })],
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
    {
      label: "one malformed row among valid rows",
      options: {
        listResult: {
          data: [validListRow(), validListRow({ business_name: null })],
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
  ];

  for (const { label, options, expected } of failureCases) {
    const { dal } = createHarness(options);
    const result = await dal.listPendingSellerApplications();
    assert.deepEqual(result, expected, label);
    assertSafeResult(result);
  }
});

test("detail lookup validates ids, uses explicit projection, and distinguishes found from not_found", async () => {
  const invalidIds = [
    "",
    "   ",
    "not-a-uuid",
    "1; drop table seller_profiles",
    "../admin",
    "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb",
    "zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz",
  ];

  for (const invalidId of invalidIds) {
    const { dal, calls, mockCalls } = createHarness();
    const result = await dal.getSellerApplicationForAdmin(invalidId);
    assert.deepEqual(result, { status: "not_found" }, invalidId);
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.createClient, 0, invalidId);
    assert.equal(mockCalls.from.length, 0, invalidId);
  }

  const rowWithExtras = {
    ...validDetailRow(),
    password_hash: "SHOULD_NOT_LEAK",
    auth_metadata: { token: "secret-token" },
    role: "admin",
  };
  const { dal, mockCalls } = createHarness({
    detailResult: { data: rowWithExtras, error: null },
  });

  const result = await dal.getSellerApplicationForAdmin(
    `  ${SELLER_ID.toUpperCase()}  `
  );

  assert.deepEqual(mockCalls.from, ["seller_profiles"]);
  assert.deepEqual(mockCalls.select, [ADMIN_SELLER_DETAIL_PROJECTION]);
  assert.deepEqual(mockCalls.eq, [["id", SELLER_ID]]);
  assert.equal(mockCalls.maybeSingle, 1);
  assert.deepEqual(result, {
    status: "found",
    application: {
      id: SELLER_ID,
      businessName: "Sharma Traders",
      businessDescription: "Quality goods",
      businessEmail: "sales@sharmatraders.in",
      businessPhone: "+91 98765 43210",
      gstin: "27AAPFU0939F1ZV",
      panNumber: "AAPFU0939F",
      addressLine1: "12 MG Road",
      addressLine2: "Suite 4",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411001",
      country: "India",
      approvalStatus: "pending",
      rejectionReason: null,
      approvedAt: null,
      createdAt: "2026-01-02T03:04:05.000Z",
    },
  });
  assert.equal(JSON.stringify(result).includes("SHOULD_NOT_LEAK"), false);
  assert.equal(JSON.stringify(result).includes("secret-token"), false);
  assertSafeResult(result);

  const approved = createHarness({
    detailResult: {
      data: validDetailRow({
        approval_status: "approved",
        approved_at: "2026-01-03T00:00:00.000Z",
      }),
      error: null,
    },
  });
  const approvedResult = await approved.dal.getSellerApplicationForAdmin(
    SELLER_ID
  );
  assert.equal(approvedResult.status, "found");
  assert.equal(approvedResult.application.approvalStatus, "approved");
  assert.equal(
    approvedResult.application.approvedAt,
    "2026-01-03T00:00:00.000Z"
  );

  const notFound = createHarness({ detailResult: { data: null, error: null } });
  assert.deepEqual(await notFound.dal.getSellerApplicationForAdmin(SELLER_ID), {
    status: "not_found",
  });
});

test("detail lookup maps database, network, and malformed failures to safe errors instead of not_found", async () => {
  const failureCases = [
    {
      label: "rls database error",
      options: {
        detailResult: {
          data: null,
          error: {
            code: "42501",
            message: "RAW_INTERNAL_ERROR permission denied seller_profiles",
            details: "secret-token",
          },
        },
      },
      expected: errorResult("forbidden"),
    },
    {
      label: "network database error",
      options: {
        detailResult: {
          data: null,
          error: { code: "network", message: "RAW_INTERNAL_ERROR fetch failed" },
        },
      },
      expected: errorResult("network"),
    },
    {
      label: "maybeSingle throws network",
      options: { detailThrows: new TypeError("fetch failed") },
      expected: errorResult("network"),
    },
    {
      label: "maybeSingle throws unknown",
      options: { detailThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "client creation throws",
      options: {
        createClientThrows: new Error("RAW_INTERNAL_ERROR secret-token"),
      },
      expected: errorResult("generic"),
    },
    {
      label: "undefined data",
      options: { detailResult: { data: undefined, error: null } },
      expected: errorResult("generic"),
    },
    {
      label: "malformed row",
      options: {
        detailResult: {
          data: validDetailRow({ approval_status: "unknown" }),
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
    {
      label: "row id mismatch",
      options: {
        detailResult: {
          data: validDetailRow({ id: OTHER_ID }),
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
    {
      label: "invalid rejection reason type",
      options: {
        detailResult: {
          data: validDetailRow({ rejection_reason: 42 }),
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
    {
      label: "invalid approved_at",
      options: {
        detailResult: {
          data: validDetailRow({ approved_at: "not-a-date" }),
          error: null,
        },
      },
      expected: errorResult("generic"),
    },
  ];

  for (const { label, options, expected } of failureCases) {
    const { dal } = createHarness(options);
    const result = await dal.getSellerApplicationForAdmin(SELLER_ID);
    assert.deepEqual(result, expected, label);
    assert.notEqual(result.status, "not_found", label);
    assertSafeResult(result);
  }
});

test("existing auth DAL requireRole enforces exact admin role for admin routes", async () => {
  class RedirectSignal extends Error {
    constructor(url) {
      super(url);
      this.url = url;
    }
  }
  class NotFoundSignal extends Error {}

  function createAuthHarness({ user, profile, redirects, notFounds }) {
    return createAuthDal({
      async createClient() {
        return {
          auth: {
            async getUser() {
              return { data: { user }, error: null };
            },
          },
          from(table) {
            assert.equal(table, "profiles");
            return {
              select() {
                return {
                  eq() {
                    return {
                      async maybeSingle() {
                        return { data: profile, error: null };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
      redirect(url) {
        redirects.push(url);
        throw new RedirectSignal(url);
      },
      notFound() {
        notFounds.push(true);
        throw new NotFoundSignal();
      },
    });
  }

  const redirects = [];
  const notFounds = [];
  const authDal = createAuthHarness({
    user: { id: ADMIN_ID, email: "admin@example.com" },
    profile: { id: ADMIN_ID, full_name: "Ada Admin", role: "admin" },
    redirects,
    notFounds,
  });
  assert.deepEqual(await authDal.requireRole("admin", "/admin/sellers"), {
    id: ADMIN_ID,
    fullName: "Ada Admin",
    role: "admin",
  });
  assert.equal(redirects.length, 0);
  assert.equal(notFounds.length, 0);

  for (const role of ["customer", "seller"]) {
    const customerRedirects = [];
    const customerNotFounds = [];
    const customerDal = createAuthHarness({
      user: { id: SELLER_ID, email: "user@example.com" },
      profile: { id: SELLER_ID, full_name: "Regular User", role },
      redirects: customerRedirects,
      notFounds: customerNotFounds,
    });
    await assert.rejects(
      () => customerDal.requireRole("admin", "/admin/sellers"),
      (error) => error instanceof NotFoundSignal,
      role
    );
    assert.equal(customerRedirects.length, 0, role);
    assert.equal(customerNotFounds.length, 1, role);
  }

  const unauthRedirects = [];
  const unauthNotFounds = [];
  const unauthDal = createAuthHarness({
    user: null,
    profile: null,
    redirects: unauthRedirects,
    notFounds: unauthNotFounds,
  });
  await assert.rejects(
    () => unauthDal.requireRole("admin", "/admin/sellers"),
    (error) => error instanceof RedirectSignal
  );
  assert.deepEqual(unauthRedirects, ["/login?next=%2Fadmin%2Fsellers"]);
  assert.equal(unauthNotFounds.length, 0);

  const detailRedirects = [];
  const detailDal = createAuthHarness({
    user: null,
    profile: null,
    redirects: detailRedirects,
    notFounds: [],
  });
  await assert.rejects(
    () =>
      detailDal.requireRole(
        "admin",
        `/admin/sellers/${encodeURIComponent(SELLER_ID)}`
      ),
    (error) => error instanceof RedirectSignal
  );
  assert.deepEqual(detailRedirects, [
    `/login?next=${encodeURIComponent(`/admin/sellers/${SELLER_ID}`)}`,
  ]);
});

test("admin seller validation normalizes ids/reasons and rejects tampered fields", () => {
  assert.equal(
    normalizeSellerApplicationId(` ${SELLER_ID.toUpperCase()} `),
    SELLER_ID
  );
  for (const invalid of [
    null,
    undefined,
    123,
    "",
    "   ",
    "not-a-uuid",
    `${SELLER_ID};drop`,
    `${SELLER_ID}\nextra`,
    `${SELLER_ID.slice(0, -1)}`,
  ]) {
    assert.equal(normalizeSellerApplicationId(invalid), null);
  }

  assert.deepEqual(validateRejectionReason("  Missing PAN details  "), {
    ok: true,
    value: "Missing PAN details",
  });
  assert.deepEqual(validateRejectionReason("Line one\r\nLine two"), {
    ok: true,
    value: "Line one\nLine two",
  });
  assert.deepEqual(
    validateRejectionReason("x".repeat(REJECTION_REASON_MAX_LENGTH)),
    { ok: true, value: "x".repeat(REJECTION_REASON_MAX_LENGTH) }
  );

  const invalidReasons = [
    [undefined, ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired],
    [null, ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired],
    [42, ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired],
    ["", ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired],
    ["   ", ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired],
    ["no", ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid],
    [
      "x".repeat(REJECTION_REASON_MAX_LENGTH + 1),
      ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonTooLong,
    ],
    [
      "Bad\u0000reason",
      ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    ],
  ];
  for (const [input, expectedError] of invalidReasons) {
    assert.deepEqual(validateRejectionReason(input), {
      ok: false,
      error: expectedError,
    });
  }

  for (const key of FORBIDDEN_ADMIN_SELLER_INPUT_KEYS) {
    assert.equal(isForbiddenAdminSellerFieldName(key), true, key);
  }
  for (const key of [
    "user_metadata[role]",
    "metadata.approval_status",
    "admin.role",
    "approved_at",
    "role",
  ]) {
    assert.equal(isForbiddenAdminSellerFieldName(key), true, key);
  }
  assert.equal(isForbiddenAdminSellerFieldName("rejectionReason"), false);
  assert.equal(isForbiddenAdminSellerFieldName("note"), false);

  const form = new FormData();
  form.set("rejectionReason", "Valid reason");
  assert.equal(hasForbiddenAdminSellerFormFields(form), false);

  const tampered = new FormData();
  tampered.set("rejectionReason", "Valid reason");
  tampered.set("approval_status", "approved");
  assert.equal(hasForbiddenAdminSellerFormFields(tampered), true);
});
