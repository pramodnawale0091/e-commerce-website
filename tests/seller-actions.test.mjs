import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  SELLER_ACTION_MESSAGES,
  createSellerActions,
  submitSellerApplicationAction,
} from "../lib/seller/actions.ts";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";
import {
  FORBIDDEN_SELLER_INPUT_KEYS,
  SELLER_APPLICATION_FIELDS,
  SELLER_VALIDATION_MESSAGES,
} from "../lib/seller/validation.ts";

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

function assertSafeState(state) {
  const serialized = JSON.stringify(state);
  for (const marker of SENSITIVE_MARKERS) {
    assert.equal(
      serialized.toLowerCase().includes(marker.toLowerCase()),
      false,
      `action state must not contain ${marker}`
    );
  }
}

const VALIDATED_APPLICATION = {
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
};

function validValues(overrides = {}) {
  return {
    businessName: "  Sharma   Traders ",
    businessDescription: "  Quality   goods  ",
    businessEmail: "  Sales@SharmaTraders.IN ",
    businessPhone: "+91 98765 43210",
    gstin: "27aapfu0939f1zv",
    panNumber: "aapfu0939f",
    addressLine1: "  12  MG   Road ",
    addressLine2: "  Suite  4 ",
    city: "  Pune ",
    state: "  Maharashtra ",
    postalCode: " 411001 ",
    country: "  India ",
    ...overrides,
  };
}

function buildForm(values) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) {
      form.set(key, value);
    }
  }
  return form;
}

function validForm(overrides = {}) {
  return buildForm(validValues(overrides));
}

function createHarness(options = {}) {
  const user = Object.prototype.hasOwnProperty.call(options, "user")
    ? options.user
    : { id: USER_ID, email: "seller@example.com" };
  const {
    userThrows = null,
    lookupResult = { status: "not_found" },
    lookupThrows = null,
    createResult = {
      ok: true,
      application: { id: USER_ID, approvalStatus: "pending" },
    },
    createThrows = null,
    revalidateThrows = null,
  } = options;
  const calls = {
    getCurrentUser: 0,
    getCurrentSellerApplication: 0,
    createSellerApplication: [],
    revalidatePath: [],
  };

  const actions = createSellerActions({
    async getCurrentUser() {
      calls.getCurrentUser += 1;
      if (userThrows) throw userThrows;
      return user;
    },
    async getCurrentSellerApplication() {
      calls.getCurrentSellerApplication += 1;
      if (lookupThrows) throw lookupThrows;
      return lookupResult;
    },
    async createSellerApplication(userId, application) {
      calls.createSellerApplication.push({ userId, application });
      if (createThrows) throw createThrows;
      return createResult;
    },
    revalidatePath(path, type) {
      calls.revalidatePath.push([path, type]);
      if (revalidateThrows) throw revalidateThrows;
    },
  });

  return { actions, calls };
}

test("exports the seller action factory, exported action, and fixed messages", () => {
  assert.equal(typeof createSellerActions, "function");
  assert.equal(typeof submitSellerApplicationAction, "function");
  assert.deepEqual(SELLER_ACTION_MESSAGES, {
    applicationSubmitted:
      "Your seller application has been submitted for review.",
    unauthenticated: "Please sign in to submit your seller application.",
    alreadyApplied: "You already have a seller application for this account.",
  });
});

test("valid submission validates, normalizes, persists pending application with verified user id, and returns safe state", async () => {
  const { actions, calls } = createHarness();

  const state = await actions.submitSellerApplicationAction(
    null,
    validForm()
  );

  assert.deepEqual(state, {
    status: "success",
    code: "application_submitted",
    message: SELLER_ACTION_MESSAGES.applicationSubmitted,
    approvalStatus: "pending",
  });
  assert.equal(calls.getCurrentUser, 1);
  assert.equal(calls.getCurrentSellerApplication, 1);
  assert.equal(calls.createSellerApplication.length, 1);
  const call = calls.createSellerApplication[0];
  assert.equal(call.userId, USER_ID);
  assert.deepEqual(call.application, VALIDATED_APPLICATION);
  assert.deepEqual(Object.keys(call.application).sort(), [
    "addressLine1",
    "addressLine2",
    "businessDescription",
    "businessEmail",
    "businessName",
    "businessPhone",
    "city",
    "country",
    "gstin",
    "panNumber",
    "postalCode",
    "state",
  ]);
  assert.deepEqual(calls.revalidatePath, [["/", "layout"]]);
  assertSafeState(state);
});

test("supports direct FormData invocation and derives seller identity only from the verified session user", async () => {
  const { actions, calls } = createHarness({
    user: { id: OTHER_ID, email: "other@example.com" },
    createResult: {
      ok: true,
      application: { id: OTHER_ID, approvalStatus: "pending" },
    },
  });

  const form = validForm();
  // Unrelated client-supplied fields are ignored; no identity field survives.
  form.set("clientUserId", USER_ID);
  form.set("clientId", USER_ID);
  form.set("extra", "ignored");

  const state = await actions.submitSellerApplicationAction(form);

  assert.equal(state.status, "success");
  assert.equal(calls.createSellerApplication.length, 1);
  assert.equal(calls.createSellerApplication[0].userId, OTHER_ID);
  assert.equal(
    JSON.stringify(calls.createSellerApplication[0].application).includes(
      USER_ID
    ),
    false
  );
  assert.equal(
    "id" in calls.createSellerApplication[0].application,
    false
  );
  assert.equal(
    "role" in calls.createSellerApplication[0].application,
    false
  );
  assert.equal(
    "approval_status" in calls.createSellerApplication[0].application,
    false
  );
});

test("omitted optional fields are normalized to null and country defaults without leaking unknown fields", async () => {
  const { actions, calls } = createHarness();

  const form = buildForm({
    businessName: "Sharma Traders",
    businessEmail: "sales@sharmatraders.in",
    addressLine1: "12 MG Road",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
    unknownField: "ignored",
  });

  const state = await actions.submitSellerApplicationAction(null, form);

  assert.equal(state.status, "success");
  assert.deepEqual(calls.createSellerApplication[0].application, {
    businessName: "Sharma Traders",
    businessDescription: null,
    businessEmail: "sales@sharmatraders.in",
    businessPhone: null,
    gstin: null,
    panNumber: null,
    addressLine1: "12 MG Road",
    addressLine2: null,
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
    country: "India",
  });
});

test("unauthenticated submissions return a safe authentication error and never call the DAL or repository", async () => {
  const cases = [
    { label: "null user", options: { user: null } },
    { label: "undefined user", options: { user: undefined } },
    { label: "empty user", options: { user: {} } },
    { label: "non-string id", options: { user: { id: 123 } } },
    { label: "blank id", options: { user: { id: "  " } } },
  ];

  for (const { label, options } of cases) {
    const { actions, calls } = createHarness(options);
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(
      state,
      {
        status: "error",
        code: "unauthenticated",
        message: SELLER_ACTION_MESSAGES.unauthenticated,
      },
      label
    );
    assert.equal(calls.getCurrentUser, 1, label);
    assert.equal(calls.getCurrentSellerApplication, 0, label);
    assert.equal(calls.createSellerApplication.length, 0, label);
    assert.equal(calls.revalidatePath.length, 0, label);
    assertSafeState(state);
  }
});

test("invalid application data returns field-specific validation errors without database calls", async () => {
  const { actions, calls } = createHarness();

  const form = validForm({
    businessName: "",
    businessDescription: "x".repeat(2001),
    businessEmail: "not-an-email",
    businessPhone: "123",
    gstin: "BAD",
    panNumber: "BAD",
    addressLine1: "",
    addressLine2: "x".repeat(256),
    city: "",
    state: "",
    postalCode: "12",
    country: " ",
  });

  const state = await actions.submitSellerApplicationAction(null, form);

  assert.equal(state.status, "error");
  assert.equal(state.code, "validation");
  assert.equal(state.message, SELLER_VALIDATION_MESSAGES.businessNameRequired);
  assert.deepEqual(state.errors, {
    businessName: SELLER_VALIDATION_MESSAGES.businessNameRequired,
    businessDescription:
      SELLER_VALIDATION_MESSAGES.businessDescriptionTooLong,
    businessEmail: SELLER_VALIDATION_MESSAGES.businessEmailInvalid,
    businessPhone: SELLER_VALIDATION_MESSAGES.businessPhoneInvalid,
    gstin: SELLER_VALIDATION_MESSAGES.gstinInvalid,
    panNumber: SELLER_VALIDATION_MESSAGES.panInvalid,
    addressLine1: SELLER_VALIDATION_MESSAGES.addressLine1Required,
    addressLine2: SELLER_VALIDATION_MESSAGES.addressLine2Invalid,
    city: SELLER_VALIDATION_MESSAGES.cityRequired,
    state: SELLER_VALIDATION_MESSAGES.stateRequired,
    postalCode: SELLER_VALIDATION_MESSAGES.postalCodeInvalid,
  });
  assert.equal("country" in state.errors, false);
  assert.equal(calls.getCurrentSellerApplication, 0);
  assert.equal(calls.createSellerApplication.length, 0);
  assertSafeState(state);
});

test("missing form data and malformed states return validation errors without database calls", async () => {
  const invocations = [
    (actions) => actions.submitSellerApplicationAction(),
    (actions) => actions.submitSellerApplicationAction(null),
    (actions) => actions.submitSellerApplicationAction(null, undefined),
    (actions) => actions.submitSellerApplicationAction("not-form-data"),
    (actions) =>
      actions.submitSellerApplicationAction({
        status: "error",
        code: "validation",
        message: "previous state",
      }),
  ];

  for (const invoke of invocations) {
    const { actions, calls } = createHarness();
    const state = await invoke(actions);

    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(state.errors?.businessName, SELLER_VALIDATION_MESSAGES.businessNameRequired);
    assert.equal(calls.getCurrentSellerApplication, 0);
    assert.equal(calls.createSellerApplication.length, 0);
  }
});

test("forbidden identity, role, and approval fields are rejected before any validation or database work", async () => {
  for (const field of FORBIDDEN_SELLER_INPUT_KEYS) {
    const { actions, calls } = createHarness();
    const form = validForm();
    form.set(field, field === "role" ? "admin" : "tampered");

    const state = await actions.submitSellerApplicationAction(null, form);

    assert.deepEqual(
      state,
      {
        status: "error",
        code: "validation",
        message: SELLER_VALIDATION_MESSAGES.forbiddenFields,
        errors: { form: SELLER_VALIDATION_MESSAGES.forbiddenFields },
      },
      field
    );
    assert.equal(calls.getCurrentSellerApplication, 0, field);
    assert.equal(calls.createSellerApplication.length, 0, field);
    assertSafeState(state);
  }
});

test("nested or image metadata-style forbidden keys are also rejected", async () => {
  const forbiddenKeys = [
    "user_metadata[role]",
    "metadata.approval_status",
    "approval_status",
    "approvedAt",
    "rejection_reason",
    "is_admin",
    "admin",
  ];

  for (const key of forbiddenKeys) {
    const { actions, calls } = createHarness();
    const form = validForm();
    form.set(key, "tampered");

    const state = await actions.submitSellerApplicationAction(null, form);

    assert.deepEqual(
      state,
      {
        status: "error",
        code: "validation",
        message: SELLER_VALIDATION_MESSAGES.forbiddenFields,
        errors: { form: SELLER_VALIDATION_MESSAGES.forbiddenFields },
      },
      key
    );
    assert.equal(calls.createSellerApplication.length, 0, key);
  }
});

test("successful lookup with an existing application returns already_applied before insert", async () => {
  const existingStatuses = [
    {
      id: USER_ID,
      businessName: "Sharma Traders",
      approvalStatus: "pending",
      rejectionReason: null,
      approvedAt: null,
    },
    {
      id: USER_ID,
      businessName: "Sharma Traders",
      approvalStatus: "approved",
      rejectionReason: null,
      approvedAt: "2026-01-02T03:04:05.000Z",
    },
    {
      id: USER_ID,
      businessName: "Sharma Traders",
      approvalStatus: "rejected",
      rejectionReason: "Incomplete details",
      approvedAt: null,
    },
  ];

  for (const existing of existingStatuses) {
    const { actions, calls } = createHarness({
      lookupResult: { status: "found", application: existing },
    });
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(state, {
      status: "error",
      code: "already_applied",
      message: SELLER_ACTION_MESSAGES.alreadyApplied,
    });
    assert.equal(calls.getCurrentSellerApplication, 1);
    assert.equal(calls.createSellerApplication.length, 0);
    assert.equal(calls.revalidatePath.length, 0);
    assertSafeState(state);
  }
});

test("database and network lookup failures stop immediately and never attempt insertion", async () => {
  const cases = [
    {
      label: "RLS database lookup error result",
      options: {
        lookupResult: {
          status: "error",
          error: {
            code: "42501",
            message:
              'permission denied for table seller_profiles "seller_profiles_gstin_uidx" service_role',
            details: "sb_secret_token",
          },
        },
      },
      expectedCode: "forbidden",
    },
    {
      label: "network lookup error result",
      options: {
        lookupResult: {
          status: "error",
          error: {
            code: "network",
            message: "RAW network request failed token=abc",
          },
        },
      },
      expectedCode: "network",
    },
    {
      label: "network lookup throws",
      options: { lookupThrows: new TypeError("fetch failed") },
      expectedCode: "network",
    },
    {
      label: "configuration lookup error result",
      options: {
        lookupResult: {
          status: "error",
          error: {
            code: "configuration",
            message: "RAW Missing Supabase environment variables",
          },
        },
      },
      expectedCode: "configuration",
    },
    {
      label: "unknown lookup failure",
      options: {
        lookupThrows: new Error(
          "unexpected postgres failure password=secret token=abc"
        ),
      },
      expectedCode: "generic",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { actions, calls } = createHarness(options);
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(
      state,
      {
        status: "error",
        code: expectedCode,
        message: SELLER_ERROR_MESSAGES[expectedCode],
      },
      label
    );
    assert.equal(calls.getCurrentSellerApplication, 1, label);
    assert.equal(calls.createSellerApplication.length, 0, label);
    assert.equal(calls.revalidatePath.length, 0, label);
    assertSafeState(state);
  }
});

test("malformed lookup responses stop immediately with a safe generic error and never attempt insertion", async () => {
  const malformedLookups = [
    null,
    "not_found",
    {},
    { status: "unexpected" },
    { status: "found" },
    { status: "found", application: null },
    {
      status: "found",
      application: { id: OTHER_ID, approvalStatus: "pending" },
    },
    {
      status: "found",
      application: { id: USER_ID, approvalStatus: 123 },
    },
    { status: "error" },
    { status: "error", error: { code: "unknown_code", message: "raw" } },
  ];

  for (const lookupResult of malformedLookups) {
    const label = JSON.stringify(lookupResult);
    const { actions, calls } = createHarness({ lookupResult });
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(
      state,
      {
        status: "error",
        code: "generic",
        message: SELLER_ERROR_MESSAGES.generic,
      },
      label
    );
    assert.equal(calls.createSellerApplication.length, 0, label);
    assert.equal(calls.revalidatePath.length, 0, label);
    assertSafeState(state);
  }
});

test("duplicate GSTIN errors are mapped to the fixed safe message without raw error leakage", async () => {
  const rawErrors = [
    {
      code: "23505",
      message:
        'duplicate key value violates unique constraint "seller_profiles_gstin_key"',
      details: "Key (gstin)=(27AAPFU0939F1ZV) already exists. token=abc",
      hint: "user@example.com service_role",
    },
    {
      code: "duplicate_gstin",
      message: "RAW duplicate gstin detail seller_profiles",
    },
  ];

  for (const rawError of rawErrors) {
    const { actions, calls } = createHarness({
      createResult: { ok: false, error: rawError },
    });
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(state, {
      status: "error",
      code: "duplicate_gstin",
      message: SELLER_ERROR_MESSAGES.duplicate_gstin,
    });
    assert.equal(calls.createSellerApplication.length, 1);
    assert.equal(calls.revalidatePath.length, 0);
    assertSafeState(state);
  }
});

test("RLS, permission, network, and configuration failures return fixed safe messages", async () => {
  const cases = [
    {
      label: "rls result",
      options: {
        createResult: {
          ok: false,
          error: {
            code: "42501",
            message:
              'new row violates row-level security policy for table "seller_profiles"',
            details: "service_role sb_secret_token",
          },
        },
      },
      expectedCode: "forbidden",
    },
    {
      label: "rls thrown",
      options: {
        createThrows: Object.assign(
          new Error("permission denied for table seller_profiles"),
          { code: "42501" }
        ),
      },
      expectedCode: "forbidden",
    },
    {
      label: "network thrown",
      options: { createThrows: new TypeError("fetch failed") },
      expectedCode: "network",
    },
    {
      label: "lookup configuration failure",
      options: {
        lookupThrows: new Error(
          "Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL"
        ),
      },
      expectedCode: "configuration",
    },
    {
      label: "auth lookup network failure",
      options: { userThrows: new Error("ECONNREFUSED") },
      expectedCode: "network",
    },
    {
      label: "unknown thrown error",
      options: {
        createThrows: new Error(
          "unexpected postgres failure password=secret token=abc"
        ),
      },
      expectedCode: "generic",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { actions, calls } = createHarness(options);
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(
      state,
      {
        status: "error",
        code: expectedCode,
        message: SELLER_ERROR_MESSAGES[expectedCode],
      },
      label
    );
    assert.equal(calls.revalidatePath.length, 0, label);
    assertSafeState(state);
  }
});

test("unexpected or foreign repository success responses are not treated as success", async () => {
  const malformedResults = [
    null,
    "ok",
    { ok: true },
    { ok: true, application: null },
    { ok: false },
    {
      ok: true,
      application: { id: OTHER_ID, approvalStatus: "pending" },
    },
    {
      ok: true,
      application: { id: USER_ID, approvalStatus: "approved" },
    },
  ];

  for (const createResult of malformedResults) {
    const { actions, calls } = createHarness({ createResult });
    const state = await actions.submitSellerApplicationAction(
      null,
      validForm()
    );

    assert.deepEqual(state, {
      status: "error",
      code: "generic",
      message: SELLER_ERROR_MESSAGES.generic,
    });
    assert.equal(calls.revalidatePath.length, 0);
  }
});

test("a revalidation failure does not turn an already persisted application into an error", async () => {
  const { actions } = createHarness({
    revalidateThrows: new Error("revalidate failed"),
  });

  const state = await actions.submitSellerApplicationAction(null, validForm());

  assert.deepEqual(state, {
    status: "success",
    code: "application_submitted",
    message: SELLER_ACTION_MESSAGES.applicationSubmitted,
    approvalStatus: "pending",
  });
  assertSafeState(state);
});

test("server actions source is server-only, derives identity from auth DAL, validates, and avoids direct database or approval operations", () => {
  const source = readFileSync(
    new URL("../lib/seller/actions.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../auth/dal"), true);
  assert.equal(source.includes("./dal"), true);
  assert.equal(source.includes("./repository"), true);
  assert.equal(source.includes("./validation"), true);
  assert.equal(source.includes("./errors"), true);
  assert.equal(source.includes('"use server"'), true);
  assert.equal(source.includes("validateSellerApplicationInput"), true);
  assert.equal(source.includes("mapSellerError"), true);
  assert.equal(source.includes("FORBIDDEN_SELLER_INPUT_KEYS"), true);
  assert.equal(source.includes("SELLER_APPLICATION_FIELDS"), true);
  assert.equal(source.includes("SellerApplicationLookupResult"), true);
  assert.equal(source.includes("lookup.status"), true);
  assert.equal(source.includes("not_found"), true);
  assert.equal(source.includes(".from("), false);
  assert.equal(source.includes(".insert("), false);
  assert.equal(source.includes("getSession"), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(
    SELLER_APPLICATION_FIELDS.includes("approvalStatus"),
    false
  );
  assert.equal(SELLER_APPLICATION_FIELDS.includes("role"), false);
  assert.equal(SELLER_APPLICATION_FIELDS.includes("id"), false);
});
