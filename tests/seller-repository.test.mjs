import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";
import {
  SELLER_APPLICATION_INSERT_PROJECTION,
  SELLER_APPLICATION_TABLE,
  createSellerApplication,
  createSellerRepository,
} from "../lib/seller/repository.ts";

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

function assertSafeMessage(message) {
  assert.equal(typeof message, "string");
  assert.equal(message.length > 0, true);
  for (const marker of SENSITIVE_MARKERS) {
    assert.equal(
      message.toLowerCase().includes(marker.toLowerCase()),
      false,
      `safe message must not contain ${marker}`
    );
  }
}

function createMockSupabase({
  row = { id: USER_ID, approval_status: "pending" },
  error = null,
  singleThrows = null,
  insertThrows = null,
  fromThrows = null,
} = {}) {
  const calls = {
    from: [],
    insert: [],
    select: [],
    single: 0,
  };

  const client = {
    from(table) {
      calls.from.push(table);
      if (fromThrows) throw fromThrows;
      return {
        insert(rowToInsert) {
          calls.insert.push(rowToInsert);
          if (insertThrows) throw insertThrows;
          return {
            select(columns) {
              calls.select.push(columns);
              return {
                async single() {
                  calls.single += 1;
                  if (singleThrows) throw singleThrows;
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

function createHarness({
  createClientThrows = null,
  row,
  error = null,
  singleThrows = null,
  insertThrows = null,
  fromThrows = null,
} = {}) {
  const mock = createMockSupabase({
    row,
    error,
    singleThrows,
    insertThrows,
    fromThrows,
  });
  let createClientCalls = 0;

  const repository = createSellerRepository({
    async createClient() {
      createClientCalls += 1;
      if (createClientThrows) throw createClientThrows;
      return mock.client;
    },
  });

  return {
    repository,
    calls: mock.calls,
    getCreateClientCalls: () => createClientCalls,
  };
}

function validApplication(overrides = {}) {
  return {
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
    ...overrides,
  };
}

test("exports the seller repository surface and explicit table/projection constants", () => {
  assert.equal(SELLER_APPLICATION_TABLE, "seller_profiles");
  assert.equal(SELLER_APPLICATION_INSERT_PROJECTION, "id, approval_status");
  assert.equal(typeof createSellerRepository, "function");
  assert.equal(typeof createSellerApplication, "function");
});

test("inserts only mapped validated business fields with the verified user id", async () => {
  const { repository, calls, getCreateClientCalls } = createHarness();

  const application = validApplication();
  const result = await repository.createSellerApplication(USER_ID, application);

  assert.deepEqual(result, {
    ok: true,
    application: { id: USER_ID, approvalStatus: "pending" },
  });
  assert.equal(getCreateClientCalls(), 1);
  assert.deepEqual(calls.from, ["seller_profiles"]);
  assert.equal(calls.insert.length, 1);
  assert.deepEqual(calls.insert[0], {
    id: USER_ID,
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
  });
  assert.deepEqual(Object.keys(calls.insert[0]).sort(), [
    "address_line1",
    "address_line2",
    "business_description",
    "business_email",
    "business_name",
    "business_phone",
    "city",
    "country",
    "gstin",
    "id",
    "pan_number",
    "postal_code",
    "state",
  ]);
  assert.equal("approval_status" in calls.insert[0], false);
  assert.equal("approved_at" in calls.insert[0], false);
  assert.equal("rejection_reason" in calls.insert[0], false);
  assert.equal("role" in calls.insert[0], false);
  assert.deepEqual(calls.select, ["id, approval_status"]);
  assert.equal(calls.single, 1);
  assert.deepEqual(application, validApplication());
});

test("never accepts client-provided identity, role, or approval values from the application object", async () => {
  const { repository, calls } = createHarness({
    row: { id: OTHER_ID, approval_status: "pending" },
  });
  const tampered = {
    ...validApplication(),
    id: USER_ID,
    sellerId: USER_ID,
    userId: USER_ID,
    role: "admin",
    approval_status: "approved",
    approvalStatus: "approved",
    approved_at: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    rejection_reason: null,
    rejectionReason: null,
    extra: "ignored",
  };

  const result = await repository.createSellerApplication(
    OTHER_ID,
    tampered
  );

  assert.deepEqual(result, {
    ok: true,
    application: { id: OTHER_ID, approvalStatus: "pending" },
  });
  assert.equal(calls.insert.length, 1);
  assert.equal(calls.insert[0].id, OTHER_ID);
  assert.equal("approval_status" in calls.insert[0], false);
  assert.equal("approved_at" in calls.insert[0], false);
  assert.equal("rejection_reason" in calls.insert[0], false);
  assert.equal("role" in calls.insert[0], false);
  assert.equal("sellerId" in calls.insert[0], false);
  assert.equal("userId" in calls.insert[0], false);
  assert.equal("extra" in calls.insert[0], false);
});

test("supports nullable optional business fields", async () => {
  const { repository, calls } = createHarness();

  const result = await repository.createSellerApplication(
    USER_ID,
    validApplication({
      businessDescription: null,
      businessPhone: null,
      gstin: null,
      panNumber: null,
      addressLine2: null,
    })
  );

  assert.equal(result.ok, true);
  assert.equal(calls.insert[0].business_description, null);
  assert.equal(calls.insert[0].business_phone, null);
  assert.equal(calls.insert[0].gstin, null);
  assert.equal(calls.insert[0].pan_number, null);
  assert.equal(calls.insert[0].address_line2, null);
});

test("rejects missing or invalid user ids before touching the database", async () => {
  const cases = [undefined, null, "", "   ", 123, {}];

  for (const userId of cases) {
    const { repository, calls, getCreateClientCalls } = createHarness();
    const result = await repository.createSellerApplication(
      userId,
      validApplication()
    );

    assert.deepEqual(result, {
      ok: false,
      error: {
        code: "forbidden",
        message: SELLER_ERROR_MESSAGES.forbidden,
      },
    });
    assert.equal(getCreateClientCalls(), 0);
    assert.equal(calls.from.length, 0);
    assertSafeMessage(result.error.message);
  }
});

test("maps duplicate GSTIN errors to the fixed safe duplicate message", async () => {
  const rawDuplicateGstin = {
    code: "23505",
    message:
      'duplicate key value violates unique constraint "seller_profiles_gstin_key"',
    details: "Key (gstin)=(27AAPFU0939F1ZV) already exists. service_role token=abc",
    hint: "user@example.com",
  };
  const { repository, calls } = createHarness({ error: rawDuplicateGstin });

  const result = await repository.createSellerApplication(
    USER_ID,
    validApplication()
  );

  assert.deepEqual(result, {
    ok: false,
    error: {
      code: "duplicate_gstin",
      message: SELLER_ERROR_MESSAGES.duplicate_gstin,
    },
  });
  assert.equal(calls.single, 1);
  assertSafeMessage(result.error.message);
  assert.equal(result.error.message.includes("GSTIN"), true);
});

test("maps RLS and permission errors to the fixed safe forbidden message", async () => {
  const rawErrors = [
    {
      code: "42501",
      message:
        'new row violates row-level security policy for table "seller_profiles"',
      details: "service_role sb_secret_token password=secret",
    },
    {
      code: "PGRST301",
      message: "permission denied for table seller_profiles",
      details: "auth.users",
    },
  ];

  for (const rawError of rawErrors) {
    const { repository } = createHarness({ error: rawError });
    const result = await repository.createSellerApplication(
      USER_ID,
      validApplication()
    );

    assert.deepEqual(result, {
      ok: false,
      error: {
        code: "forbidden",
        message: SELLER_ERROR_MESSAGES.forbidden,
      },
    });
    assertSafeMessage(result.error.message);
    assert.equal(JSON.stringify(result).includes("42501"), false);
    assert.equal(JSON.stringify(result).includes("PGRST301"), false);
  }
});

test("maps database validation and generic errors without leaking details", async () => {
  const cases = [
    {
      rawError: {
        code: "23514",
        message: "new row violates check constraint seller_profiles_check",
      },
      expectedCode: "invalid_input",
    },
    {
      rawError: {
        code: "XX000",
        message: "internal postgres failure at relation seller_profiles",
        details: "stack trace sb_secret_token",
      },
      expectedCode: "generic",
    },
    {
      rawError: {
        code: "23505",
        message: "duplicate key value violates unique constraint seller_profiles_pkey",
        details: "Key (id)=(11111111-1111-4111-8111-111111111111)",
      },
      expectedCode: "generic",
    },
  ];

  for (const { rawError, expectedCode } of cases) {
    const { repository } = createHarness({ error: rawError });
    const result = await repository.createSellerApplication(
      USER_ID,
      validApplication()
    );

    assert.equal(result.ok, false);
    assert.equal(result.error.code, expectedCode);
    assert.equal(result.error.message, SELLER_ERROR_MESSAGES[expectedCode]);
    assertSafeMessage(result.error.message);
    assert.deepEqual(Object.keys(result.error).sort(), ["code", "message"]);
  }
});

test("maps network and configuration failures safely", async () => {
  const cases = [
    {
      label: "createClient network failure",
      options: { createClientThrows: new TypeError("fetch failed") },
      expectedCode: "network",
    },
    {
      label: "insert network failure",
      options: { singleThrows: new Error("ECONNREFUSED") },
      expectedCode: "network",
    },
    {
      label: "client configuration failure",
      options: {
        createClientThrows: new Error(
          "Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL"
        ),
      },
      expectedCode: "configuration",
    },
    {
      label: "from failure",
      options: { fromThrows: new Error("fetch failed") },
      expectedCode: "network",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { repository } = createHarness(options);
    const result = await repository.createSellerApplication(
      USER_ID,
      validApplication()
    );

    assert.equal(result.ok, false, label);
    assert.equal(result.error.code, expectedCode, label);
    assert.equal(result.error.message, SELLER_ERROR_MESSAGES[expectedCode], label);
    assertSafeMessage(result.error.message);
  }
});

test("rejects malformed or unexpected insert responses safely", async () => {
  const cases = [
    { label: "null row", row: null },
    { label: "array row", row: [] },
    { label: "foreign id", row: { id: OTHER_ID, approval_status: "pending" } },
    { label: "missing id", row: { approval_status: "pending" } },
    {
      label: "approved status",
      row: { id: USER_ID, approval_status: "approved" },
    },
    {
      label: "rejected status",
      row: { id: USER_ID, approval_status: "rejected" },
    },
    {
      label: "non-string status",
      row: { id: USER_ID, approval_status: 1 },
    },
  ];

  for (const { label, row } of cases) {
    const { repository } = createHarness({ row });
    const result = await repository.createSellerApplication(
      USER_ID,
      validApplication()
    );

    assert.deepEqual(
      result,
      {
        ok: false,
        error: {
          code: "generic",
          message: SELLER_ERROR_MESSAGES.generic,
        },
      },
      label
    );
  }
});

test("repository source uses server-only authenticated access, explicit columns, and no approval operations", () => {
  const source = readFileSync(
    new URL("../lib/seller/repository.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../supabase/server"), true);
  assert.equal(source.includes("./errors"), true);
  assert.equal(source.includes("mapSellerError"), true);
  assert.equal(source.includes('"seller_profiles"'), true);
  assert.equal(source.includes('.from(SELLER_APPLICATION_TABLE)'), true);
  assert.equal(source.includes(".insert("), true);
  assert.equal(source.includes(".select("), true);
  assert.equal(source.includes("select(\"*\")"), false);
  assert.equal(source.includes("select('*')"), false);
  assert.equal(source.includes(".update("), false);
  assert.equal(source.includes(".delete("), false);
  assert.equal(source.includes(".upsert("), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
});
