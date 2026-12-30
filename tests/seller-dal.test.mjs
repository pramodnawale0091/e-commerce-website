import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  SELLER_APPROVAL_STATUSES,
  createSellerDal,
  getCurrentSellerApplication,
} from "../lib/seller/dal.ts";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

const SENSITIVE_MARKERS = [
  "sb_secret_",
  "service_role",
  "service-role",
  "SUPABASE_SERVICE_ROLE_KEY",
  "password=",
  "token=",
  "user@example.com",
  "auth.users",
  "seller_profiles",
  "gstin_uidx",
  "gstin_key",
  "postgres",
  "constraint",
  "relation",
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

function createMockClient(options = {}) {
  const row = Object.prototype.hasOwnProperty.call(options, "row")
    ? options.row
    : null;
  const {
    error = null,
    maybeSingleThrows = null,
    fromThrows = null,
  } = options;
  const calls = {
    from: [],
    select: [],
    eq: [],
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
                async maybeSingle() {
                  calls.maybeSingle += 1;
                  if (maybeSingleThrows) throw maybeSingleThrows;
                  return { data: row, error };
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
  const user = Object.prototype.hasOwnProperty.call(options, "user")
    ? options.user
    : { id: USER_ID, email: "seller@example.com" };
  const row = Object.prototype.hasOwnProperty.call(options, "row")
    ? options.row
    : null;
  const {
    userThrows = null,
    createClientThrows = null,
    error = null,
    maybeSingleThrows = null,
    fromThrows = null,
  } = options;
  const mock = createMockClient({ row, error, maybeSingleThrows, fromThrows });
  let createClientCalls = 0;
  let getCurrentUserCalls = 0;

  const dal = createSellerDal({
    async getCurrentUser() {
      getCurrentUserCalls += 1;
      if (userThrows) throw userThrows;
      return user;
    },
    async createClient() {
      createClientCalls += 1;
      if (createClientThrows) throw createClientThrows;
      return mock.client;
    },
  });

  return {
    dal,
    calls: mock.calls,
    getCreateClientCalls: () => createClientCalls,
    getCurrentUserCalls: () => getCurrentUserCalls,
  };
}

function validRow(overrides = {}) {
  return {
    id: USER_ID,
    business_name: "Sharma Traders",
    approval_status: "pending",
    rejection_reason: null,
    approved_at: null,
    ...overrides,
  };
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

test("exports the required seller DAL surface and approval statuses", () => {
  assert.deepEqual(SELLER_APPROVAL_STATUSES, [
    "pending",
    "approved",
    "rejected",
    "suspended",
  ]);
  assert.equal(typeof createSellerDal, "function");
  assert.equal(typeof getCurrentSellerApplication, "function");
});

test("retrieves only the verified user's application with explicit projection and ownership filter", async () => {
  const { dal, calls, getCurrentUserCalls } = createHarness({
    row: validRow(),
  });

  const result = await dal.getCurrentSellerApplication();

  assert.equal(getCurrentUserCalls(), 1);
  assert.deepEqual(calls.from, ["seller_profiles"]);
  assert.deepEqual(calls.select, [
    "id, business_name, approval_status, rejection_reason, approved_at",
  ]);
  assert.deepEqual(calls.eq, [["id", USER_ID]]);
  assert.equal(calls.maybeSingle, 1);
  assert.deepEqual(result, {
    status: "found",
    application: {
      id: USER_ID,
      businessName: "Sharma Traders",
      approvalStatus: "pending",
      rejectionReason: null,
      approvedAt: null,
    },
  });
});

test("returns only status and ownership fields and excludes private seller data", async () => {
  const { dal } = createHarness({
    row: validRow({
      business_email: "private@example.com",
      business_phone: "+91 98765 43210",
      business_description: "Private description",
      gstin: "27AAPFU0939F1ZV",
      pan_number: "AAPFU0939F",
      address_line1: "12 MG Road",
      address_line2: "Suite 4",
      city: "Pune",
      state: "Maharashtra",
      postal_code: "411001",
      country: "India",
      role: "admin",
      user_metadata: { role: "admin" },
    }),
  });

  const result = await dal.getCurrentSellerApplication();

  assert.equal(result.status, "found");
  const { application } = result;
  assert.deepEqual(Object.keys(application).sort(), [
    "approvalStatus",
    "approvedAt",
    "businessName",
    "id",
    "rejectionReason",
  ]);
  assert.equal("gstin" in application, false);
  assert.equal("panNumber" in application, false);
  assert.equal("businessEmail" in application, false);
  assert.equal("businessPhone" in application, false);
  assert.equal("role" in application, false);
  assert.equal(JSON.stringify(application).includes("private@example.com"), false);
});

test("supports all approval statuses and preserves optional review fields", async () => {
  for (const status of SELLER_APPROVAL_STATUSES) {
    const { dal } = createHarness({
      row: validRow({
        approval_status: status,
        rejection_reason: status === "rejected" ? "Incomplete details" : null,
        approved_at:
          status === "approved" ? "2026-01-02T03:04:05.000Z" : null,
      }),
    });

    const result = await dal.getCurrentSellerApplication();
    assert.equal(result.status, "found");
    assert.equal(result.application.approvalStatus, status);
  }
});

test("successful lookup with no row reports not_found", async () => {
  const { dal, calls, getCurrentUserCalls } = createHarness({
    row: null,
    error: null,
  });

  const result = await dal.getCurrentSellerApplication();

  assert.deepEqual(result, { status: "not_found" });
  assert.equal(getCurrentUserCalls(), 1);
  assert.deepEqual(calls.from, ["seller_profiles"]);
  assert.equal(calls.maybeSingle, 1);
  assertSafeResult(result);
});

test("unauthenticated callers receive an error result and no database query is made", async () => {
  const { dal, calls, getCreateClientCalls, getCurrentUserCalls } =
    createHarness({ user: null, row: validRow() });

  const result = await dal.getCurrentSellerApplication();

  assert.deepEqual(result, errorResult("forbidden"));
  assert.equal(getCurrentUserCalls(), 1);
  assert.equal(getCreateClientCalls(), 0);
  assert.equal(calls.from.length, 0);
  assertSafeResult(result);
});

test("rejects malformed authenticated users and auth DAL failures with safe error results", async () => {
  const cases = [
    {
      label: "undefined user",
      options: { user: undefined },
      expectedCode: "forbidden",
    },
    {
      label: "empty object",
      options: { user: {} },
      expectedCode: "forbidden",
    },
    {
      label: "missing id",
      options: { user: { email: "seller@example.com" } },
      expectedCode: "forbidden",
    },
    {
      label: "non-string id",
      options: { user: { id: 123 } },
      expectedCode: "forbidden",
    },
    {
      label: "blank id",
      options: { user: { id: "   " } },
      expectedCode: "forbidden",
    },
    {
      label: "auth DAL throws unknown error",
      options: { userThrows: new Error("auth upstream failed") },
      expectedCode: "generic",
    },
    {
      label: "auth DAL throws network error",
      options: { userThrows: new TypeError("fetch failed") },
      expectedCode: "network",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { dal, calls, getCreateClientCalls } = createHarness(options);
    const result = await dal.getCurrentSellerApplication();
    assert.deepEqual(result, errorResult(expectedCode), label);
    assert.equal(getCreateClientCalls(), 0, label);
    assert.equal(calls.from.length, 0, label);
    assertSafeResult(result);
  }
});

test("never returns another seller's row even if the database returns one", async () => {
  const { dal } = createHarness({
    user: { id: USER_ID, email: "seller@example.com" },
    row: validRow({ id: OTHER_ID, business_name: "Other Seller" }),
  });

  const result = await dal.getCurrentSellerApplication();

  assert.deepEqual(result, errorResult("generic"));
  assertSafeResult(result);
});

test("no row reports not_found while malformed rows report error", async () => {
  const { dal: notFoundDal } = createHarness({ row: null });
  assert.deepEqual(await notFoundDal.getCurrentSellerApplication(), {
    status: "not_found",
  });

  const malformedCases = [
    { label: "undefined data", row: undefined },
    { label: "array row", row: [] },
    { label: "string row", row: "seller" },
    { label: "missing id", row: validRow({ id: undefined }) },
    { label: "missing business name", row: validRow({ business_name: null }) },
    {
      label: "non-string business name",
      row: validRow({ business_name: 42 }),
    },
    {
      label: "unknown approval status",
      row: validRow({ approval_status: "escalated" }),
    },
    {
      label: "non-string approval status",
      row: validRow({ approval_status: 1 }),
    },
    {
      label: "invalid rejection reason",
      row: validRow({ rejection_reason: 123 }),
    },
    {
      label: "invalid approved at",
      row: validRow({ approved_at: { at: "now" } }),
    },
  ];

  for (const { label, row } of malformedCases) {
    const { dal } = createHarness({ row });
    const result = await dal.getCurrentSellerApplication();
    assert.deepEqual(result, errorResult("generic"), label);
    assertSafeResult(result);
  }
});

test("database, client, and network failures report safe error results without leaking details", async () => {
  const cases = [
    {
      label: "RLS query error",
      options: {
        row: null,
        error: {
          code: "42501",
          message: "permission denied for table seller_profiles",
          details: "service_role sb_secret_token",
        },
      },
      expectedCode: "forbidden",
    },
    {
      label: "network query error",
      options: {
        row: null,
        error: {
          code: "unexpected",
          message: "network request failed",
          details: "postgres constraint seller_profiles",
        },
      },
      expectedCode: "network",
    },
    {
      label: "network query throws",
      options: { maybeSingleThrows: new Error("fetch failed") },
      expectedCode: "network",
    },
    {
      label: "from throws network error",
      options: { fromThrows: new Error("socket hang up") },
      expectedCode: "network",
    },
    {
      label: "client creation configuration error",
      options: {
        createClientThrows: new Error("Missing Supabase environment variables"),
      },
      expectedCode: "configuration",
    },
    {
      label: "unknown query error",
      options: {
        row: null,
        error: {
          code: "XX000",
          message: "internal postgres failure password=secret token=abc",
        },
      },
      expectedCode: "generic",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { dal } = createHarness(options);
    const result = await dal.getCurrentSellerApplication();
    assert.deepEqual(result, errorResult(expectedCode), label);
    assertSafeResult(result);
  }
});

test("seller DAL source is server-only, uses the auth DAL, error mapper, and has no security shortcuts", () => {
  const source = readFileSync(
    new URL("../lib/seller/dal.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../auth/dal"), true);
  assert.equal(source.includes("./errors"), true);
  assert.equal(source.includes("mapSellerError"), true);
  assert.equal(source.includes("getCurrentUser"), true);
  assert.equal(source.includes("seller_profiles"), true);
  assert.equal(source.includes(".select("), true);
  assert.equal(source.includes(".select(\"*\")"), false);
  assert.equal(source.includes(".select('*')"), false);
  assert.equal(source.includes('.eq("id"'), true);
  assert.equal(source.includes("maybeSingle"), true);
  assert.equal(source.includes(".from(\"seller_profiles\")"), true);
  assert.equal(source.includes("not_found"), true);
  assert.equal(source.includes("getSession"), false);
  assert.equal(source.includes("user_metadata"), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
});
