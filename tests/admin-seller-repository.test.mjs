import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ADMIN_SELLER_MUTATION_PROJECTION,
  ADMIN_SELLER_REVIEW_TABLE,
  approvePendingSellerApplication,
  createAdminSellerReviewRepository,
  rejectPendingSellerApplication,
} from "../lib/admin/seller-review-repository.ts";
import {
  ADMIN_SELLER_VALIDATION_MESSAGES,
  REJECTION_REASON_MAX_LENGTH,
} from "../lib/admin/seller-review-validation.ts";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";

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
      `repository result must not contain ${marker}`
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

function approvedRow(overrides = {}) {
  return {
    id: SELLER_ID,
    approval_status: "approved",
    rejection_reason: null,
    approved_at: "2026-01-03T00:00:00.000Z",
    ...overrides,
  };
}

function rejectedRow(overrides = {}) {
  return {
    id: SELLER_ID,
    approval_status: "rejected",
    rejection_reason: "Missing PAN details",
    approved_at: null,
    ...overrides,
  };
}

function createMockClient(options = {}) {
  const result =
    options.result !== undefined
      ? options.result
      : { data: null, error: null };
  const {
    updateThrows = null,
    eqThrows = null,
    selectThrows = null,
    maybeSingleThrows = null,
    fromThrows = null,
  } = options;
  const calls = {
    from: [],
    update: [],
    eq: [],
    select: [],
    maybeSingle: 0,
  };

  const client = {
    from(table) {
      calls.from.push(table);
      if (fromThrows) throw fromThrows;
      return {
        update(payload) {
          calls.update.push(payload);
          if (updateThrows) throw updateThrows;
          return {
            eq(column, value) {
              calls.eq.push([column, value]);
              if (eqThrows) throw eqThrows;
              return {
                eq(column2, value2) {
                  calls.eq.push([column2, value2]);
                  if (eqThrows) throw eqThrows;
                  return {
                    select(columns) {
                      calls.select.push(columns);
                      if (selectThrows) throw selectThrows;
                      return {
                        async maybeSingle() {
                          calls.maybeSingle += 1;
                          if (maybeSingleThrows) throw maybeSingleThrows;
                          return result;
                        },
                      };
                    },
                  };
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
    result,
    updateThrows = null,
    eqThrows = null,
    selectThrows = null,
    maybeSingleThrows = null,
    fromThrows = null,
  } = options;
  const mock = createMockClient({
    result,
    updateThrows,
    eqThrows,
    selectThrows,
    maybeSingleThrows,
    fromThrows,
  });
  const calls = { requireAdmin: 0, createClient: 0 };

  const repository = createAdminSellerReviewRepository({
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

  return { repository, calls, mockCalls: mock.calls };
}

test("exports repository surface and enforces server-only explicit projection", () => {
  assert.equal(ADMIN_SELLER_REVIEW_TABLE, "seller_profiles");
  assert.equal(
    ADMIN_SELLER_MUTATION_PROJECTION,
    "id, approval_status, rejection_reason, approved_at"
  );
  assert.equal(typeof createAdminSellerReviewRepository, "function");
  assert.equal(typeof approvePendingSellerApplication, "function");
  assert.equal(typeof rejectPendingSellerApplication, "function");

  const source = readFileSync(
    new URL("../lib/admin/seller-review-repository.ts", import.meta.url),
    "utf8"
  );
  assert.match(source, /import\s+"server-only"/);
  assert.match(source, /requireRole\("admin"\)/);
  assert.match(source, /\.eq\("approval_status",\s*"pending"\)/);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(source.includes("@supabase/"), false);
  assert.equal(source.includes("getSession"), false);
  assert.equal(source.includes(".insert("), false);
  assert.equal(source.includes(".delete("), false);
  assert.equal(source.includes(".upsert("), false);
});

test("repository mutations reject non-admins and thrown auth before any database access", async () => {
  const rejectedProfiles = [
    null,
    undefined,
    {},
    { id: ADMIN_ID, role: "customer" },
    { id: ADMIN_ID, role: "seller" },
    { id: "", role: "admin" },
    { id: ADMIN_ID, role: "admin " },
  ];

  for (const profile of rejectedProfiles) {
    for (const invoke of [
      (repository) => repository.approvePendingSellerApplication(SELLER_ID),
      (repository) =>
        repository.rejectPendingSellerApplication(
          SELLER_ID,
          "Missing PAN details"
        ),
      (repository) =>
        repository.rejectPendingSellerApplication(SELLER_ID, "no"),
    ]) {
      const { repository, calls, mockCalls } = createHarness({ profile });
      const result = await invoke(repository);

      assert.deepEqual(result, errorResult("forbidden"), JSON.stringify(profile));
      assert.equal(calls.requireAdmin, 1);
      assert.equal(calls.createClient, 0);
      assert.equal(mockCalls.from.length, 0);
      assert.equal(mockCalls.update.length, 0);
      assertSafeResult(result);
    }
  }

  const throwing = createHarness({
    requireAdminThrows: new Error("NEXT_REDIRECT /login"),
  });
  const result = await throwing.repository.approvePendingSellerApplication(
    SELLER_ID
  );
  assert.deepEqual(result, errorResult("forbidden"));
  assert.equal(throwing.calls.createClient, 0);
  assert.equal(throwing.mockCalls.from.length, 0);
  assertSafeResult(result);
});

test("approval updates only pending applications and never writes approved_at", async () => {
  const { repository, mockCalls } = createHarness({
    result: { data: approvedRow(), error: null },
  });

  const result = await repository.approvePendingSellerApplication(
    ` ${SELLER_ID.toUpperCase()} `
  );

  assert.deepEqual(mockCalls.from, ["seller_profiles"]);
  assert.deepEqual(mockCalls.update, [{ approval_status: "approved" }]);
  assert.deepEqual(Object.keys(mockCalls.update[0]), ["approval_status"]);
  assert.equal("approved_at" in mockCalls.update[0], false);
  assert.equal("rejection_reason" in mockCalls.update[0], false);
  assert.equal("id" in mockCalls.update[0], false);
  assert.deepEqual(mockCalls.eq, [
    ["id", SELLER_ID],
    ["approval_status", "pending"],
  ]);
  assert.deepEqual(mockCalls.select, [ADMIN_SELLER_MUTATION_PROJECTION]);
  assert.equal(mockCalls.maybeSingle, 1);

  assert.deepEqual(result, {
    status: "updated",
    application: {
      id: SELLER_ID,
      approvalStatus: "approved",
      rejectionReason: null,
      approvedAt: "2026-01-03T00:00:00.000Z",
    },
  });
  assertSafeResult(result);
});

test("rejection validates and normalizes the reason and never writes approved_at", async () => {
  const { repository, mockCalls } = createHarness({
    result: { data: rejectedRow(), error: null },
  });

  const result = await repository.rejectPendingSellerApplication(
    SELLER_ID,
    "  Missing PAN details  "
  );

  assert.deepEqual(mockCalls.update, [
    {
      approval_status: "rejected",
      rejection_reason: "Missing PAN details",
    },
  ]);
  assert.deepEqual(Object.keys(mockCalls.update[0]).sort(), [
    "approval_status",
    "rejection_reason",
  ]);
  assert.equal("approved_at" in mockCalls.update[0], false);
  assert.equal("id" in mockCalls.update[0], false);
  assert.deepEqual(mockCalls.eq, [
    ["id", SELLER_ID],
    ["approval_status", "pending"],
  ]);
  assert.deepEqual(result, {
    status: "updated",
    application: {
      id: SELLER_ID,
      approvalStatus: "rejected",
      rejectionReason: "Missing PAN details",
      approvedAt: null,
    },
  });
  assertSafeResult(result);

  const multiline = createHarness({
    result: {
      data: rejectedRow({ rejection_reason: "Line one\nLine two" }),
      error: null,
    },
  });
  await multiline.repository.rejectPendingSellerApplication(
    SELLER_ID,
    "Line one\r\nLine two"
  );
  assert.equal(
    multiline.mockCalls.update[0].rejection_reason,
    "Line one\nLine two"
  );
});

test("rejection rejects invalid reasons before any database call", async () => {
  const invalidReasons = [
    undefined,
    null,
    "",
    "   ",
    "no",
    "x".repeat(REJECTION_REASON_MAX_LENGTH + 1),
    "Bad\u0000reason",
    42,
  ];

  for (const reason of invalidReasons) {
    const { repository, calls, mockCalls } = createHarness({
      result: { data: rejectedRow(), error: null },
    });
    const result = await repository.rejectPendingSellerApplication(
      SELLER_ID,
      reason
    );

    assert.deepEqual(result, errorResult("invalid_input"), String(reason));
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.createClient, 0);
    assert.equal(mockCalls.from.length, 0);
    assert.equal(mockCalls.update.length, 0);
    assertSafeResult(result);
  }

  // The validation message constant exists and is not echoed from raw input.
  assert.equal(
    typeof ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    "string"
  );
});

test("invalid seller ids never reach the database", async () => {
  for (const invalidId of [
    "",
    "   ",
    "not-a-uuid",
    "../admin",
    `${SELLER_ID};drop`,
    123,
  ]) {
    const { repository, calls, mockCalls } = createHarness({
      result: { data: approvedRow(), error: null },
    });
    const result = await repository.approvePendingSellerApplication(invalidId);
    assert.deepEqual(result, errorResult("invalid_input"), String(invalidId));
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.createClient, 0);
    assert.equal(mockCalls.from.length, 0);
    assertSafeResult(result);
  }
});

test("conditional update returning no row reports not_pending for duplicate or processed decisions", async () => {
  for (const resultValue of [
    { data: null, error: null },
    { data: null, error: { code: "PGRST116", message: "no rows" } },
  ]) {
    const approve = createHarness({ result: resultValue });
    const approveResult =
      await approve.repository.approvePendingSellerApplication(SELLER_ID);
    if (resultValue.error) {
      assert.deepEqual(approveResult, errorResult("seller_not_found"));
    } else {
      assert.deepEqual(approveResult, { status: "not_pending" });
    }
    assertSafeResult(approveResult);

    const reject = createHarness({ result: resultValue });
    const rejectResult =
      await reject.repository.rejectPendingSellerApplication(
        SELLER_ID,
        "Missing PAN details"
      );
    if (resultValue.error) {
      assert.deepEqual(rejectResult, errorResult("seller_not_found"));
    } else {
      assert.deepEqual(rejectResult, { status: "not_pending" });
    }
    assertSafeResult(rejectResult);
  }
});

test("repository maps database, network, and malformed-return failures safely", async () => {
  const failureCases = [
    {
      label: "rls error",
      options: {
        result: {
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
      label: "network error result",
      options: {
        result: {
          data: null,
          error: { code: "network", message: "RAW_INTERNAL_ERROR fetch failed" },
        },
      },
      expected: errorResult("network"),
    },
    {
      label: "update throws network",
      options: { updateThrows: new TypeError("fetch failed") },
      expected: errorResult("network"),
    },
    {
      label: "update throws unknown",
      options: { updateThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "eq throws unknown",
      options: { eqThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "select throws unknown",
      options: { selectThrows: new Error("RAW_INTERNAL_ERROR secret-token") },
      expected: errorResult("generic"),
    },
    {
      label: "maybeSingle throws unknown",
      options: {
        maybeSingleThrows: new Error("RAW_INTERNAL_ERROR secret-token"),
      },
      expected: errorResult("generic"),
    },
    {
      label: "from throws unknown",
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
      label: "undefined data",
      options: { result: { data: undefined, error: null } },
      expected: errorResult("generic"),
    },
    {
      label: "wrong returned status",
      options: {
        result: { data: approvedRow({ approval_status: "rejected" }), error: null },
      },
      expected: errorResult("generic"),
    },
    {
      label: "wrong returned id",
      options: {
        result: { data: approvedRow({ id: OTHER_ID }), error: null },
      },
      expected: errorResult("generic"),
    },
    {
      label: "malformed approved_at",
      options: {
        result: { data: approvedRow({ approved_at: "not-a-date" }), error: null },
      },
      expected: errorResult("generic"),
    },
    {
      label: "malformed rejection reason",
      options: {
        result: { data: approvedRow({ rejection_reason: 42 }), error: null },
      },
      expected: errorResult("generic"),
    },
  ];

  for (const { label, options, expected } of failureCases) {
    const { repository } = createHarness(options);
    const result = await repository.approvePendingSellerApplication(SELLER_ID);
    assert.deepEqual(result, expected, label);
    assertSafeResult(result);
  }
});
