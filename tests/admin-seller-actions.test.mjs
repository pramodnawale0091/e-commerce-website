import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ADMIN_SELLER_ACTION_MESSAGES,
  approveSellerApplicationAction,
  createAdminSellerReviewActions,
  rejectSellerApplicationAction,
} from "../lib/admin/seller-review-actions.ts";
import {
  ADMIN_SELLER_VALIDATION_MESSAGES,
  FORBIDDEN_ADMIN_SELLER_INPUT_KEYS,
  REJECTION_REASON_MAX_LENGTH,
} from "../lib/admin/seller-review-validation.ts";
import { SELLER_ERROR_MESSAGES } from "../lib/seller/errors.ts";

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SELLER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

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

function defaultApproveResult() {
  return {
    status: "updated",
    application: {
      id: SELLER_ID,
      approvalStatus: "approved",
      rejectionReason: null,
      approvedAt: "2026-01-03T00:00:00.000Z",
    },
  };
}

function defaultRejectResult() {
  return {
    status: "updated",
    application: {
      id: SELLER_ID,
      approvalStatus: "rejected",
      rejectionReason: "Missing PAN details",
      approvedAt: null,
    },
  };
}

function reasonForm(value) {
  const form = new FormData();
  if (value !== undefined) {
    form.set("rejectionReason", value);
  }
  return form;
}

function createHarness(options = {}) {
  const admin = Object.prototype.hasOwnProperty.call(options, "admin")
    ? options.admin
    : ADMIN_PROFILE;
  const {
    requireAdminThrows = null,
    approveThrows = null,
    rejectThrows = null,
    revalidateThrows = null,
  } = options;
  // Use own-property checks so tests can pass explicit `undefined` or `null`
  // malformed repository results without falling back to the success default.
  const approveResult = Object.prototype.hasOwnProperty.call(
    options,
    "approveResult"
  )
    ? options.approveResult
    : defaultApproveResult();
  const rejectResult = Object.prototype.hasOwnProperty.call(
    options,
    "rejectResult"
  )
    ? options.rejectResult
    : defaultRejectResult();
  const calls = {
    requireAdmin: 0,
    approve: [],
    reject: [],
    revalidatePath: [],
  };

  const actions = createAdminSellerReviewActions({
    async requireAdmin() {
      calls.requireAdmin += 1;
      if (requireAdminThrows) throw requireAdminThrows;
      return admin;
    },
    async approvePendingSellerApplication(sellerId) {
      calls.approve.push(sellerId);
      if (approveThrows) throw approveThrows;
      return approveResult;
    },
    async rejectPendingSellerApplication(sellerId, rejectionReason) {
      calls.reject.push([sellerId, rejectionReason]);
      if (rejectThrows) throw rejectThrows;
      return rejectResult;
    },
    revalidatePath(targetPath, type) {
      calls.revalidatePath.push([targetPath, type]);
      if (revalidateThrows) throw revalidateThrows;
    },
  });

  return { actions, calls };
}

test("exports testable admin action factory, server actions, and fixed messages", () => {
  assert.equal(typeof createAdminSellerReviewActions, "function");
  assert.equal(typeof approveSellerApplicationAction, "function");
  assert.equal(typeof rejectSellerApplicationAction, "function");
  assert.deepEqual(ADMIN_SELLER_ACTION_MESSAGES, {
    approved: "The seller application has been approved.",
    rejected: "The seller application has been rejected.",
    notPending: "Only pending seller applications can be reviewed.",
  });

  const source = readFileSync(
    new URL("../lib/admin/seller-review-actions.ts", import.meta.url),
    "utf8"
  );
  assert.match(source, /import\s+"server-only"/);
  assert.match(source, /import\s*\{\s*revalidatePath\s*\}\s*from\s*"next\/cache\.js"/);
  assert.match(source, /requireRole\("admin"\)/);
  assert.equal((source.match(/"use server";/g) ?? []).length, 2);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(source.includes("@supabase/"), false);
  assert.equal(source.includes("getSession"), false);
  assert.equal(source.includes(".from("), false);
  assert.equal(source.includes(".update("), false);
  assert.equal(source.includes(".insert("), false);
  assert.equal(source.includes(".delete("), false);
});

test("administrator approval normalizes target id, updates through repository, and revalidates affected routes", async () => {
  const form = new FormData();
  const { actions, calls } = createHarness();

  const state = await actions.approveSellerApplicationAction(
    ` ${SELLER_ID.toUpperCase()} `,
    null,
    form
  );

  assert.deepEqual(state, {
    status: "success",
    code: "application_approved",
    message: ADMIN_SELLER_ACTION_MESSAGES.approved,
    approvalStatus: "approved",
  });
  assert.equal(calls.requireAdmin, 1);
  assert.deepEqual(calls.approve, [SELLER_ID]);
  assert.equal(calls.reject.length, 0);
  assert.deepEqual(calls.revalidatePath, [
    ["/admin/sellers", undefined],
    [`/admin/sellers/${SELLER_ID}`, undefined],
    ["/seller/status", undefined],
  ]);
  assertSafeState(state);

  const direct = createHarness();
  const directState = await direct.actions.approveSellerApplicationAction(
    SELLER_ID,
    new FormData()
  );
  assert.equal(directState.status, "success");
  assert.deepEqual(direct.calls.approve, [SELLER_ID]);
});

test("administrator rejection normalizes the validated reason and reports success safely", async () => {
  const rejectResult = {
    status: "updated",
    application: {
      id: SELLER_ID,
      approvalStatus: "rejected",
      rejectionReason: "Missing PAN details",
      approvedAt: null,
    },
  };
  const { actions, calls } = createHarness({ rejectResult });

  const state = await actions.rejectSellerApplicationAction(
    SELLER_ID,
    { status: "error", code: "validation", message: "previous state" },
    reasonForm("  Missing PAN details  ")
  );

  assert.deepEqual(state, {
    status: "success",
    code: "application_rejected",
    message: ADMIN_SELLER_ACTION_MESSAGES.rejected,
    approvalStatus: "rejected",
  });
  assert.equal(calls.requireAdmin, 1);
  assert.equal(calls.approve.length, 0);
  assert.deepEqual(calls.reject, [[SELLER_ID, "Missing PAN details"]]);
  assert.deepEqual(calls.revalidatePath, [
    ["/admin/sellers", undefined],
    [`/admin/sellers/${SELLER_ID}`, undefined],
    ["/seller/status", undefined],
  ]);
  assertSafeState(state);

  const direct = createHarness({ rejectResult });
  const directState = await direct.actions.rejectSellerApplicationAction(
    SELLER_ID,
    reasonForm("Line one\r\nLine two")
  );
  assert.equal(directState.status, "success");
  assert.deepEqual(direct.calls.reject, [[SELLER_ID, "Line one\nLine two"]]);
});

test("customer, seller, unauthenticated, and malformed admin identities are rejected before any input work or mutation", async () => {
  const rejectedAdmins = [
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

  for (const admin of rejectedAdmins) {
    const tamperedForm = reasonForm("Valid reason");
    tamperedForm.set("approval_status", "approved");

    const approve = createHarness({ admin });
    const approveState = await approve.actions.approveSellerApplicationAction(
      SELLER_ID,
      null,
      tamperedForm
    );
    assert.deepEqual(
      approveState,
      {
        status: "error",
        code: "forbidden",
        message: SELLER_ERROR_MESSAGES.forbidden,
      },
      JSON.stringify(admin)
    );
    assert.equal(approve.calls.requireAdmin, 1);
    assert.equal(approve.calls.approve.length, 0);
    assert.equal(approve.calls.revalidatePath.length, 0);
    assertSafeState(approveState);

    const reject = createHarness({ admin });
    const rejectState = await reject.actions.rejectSellerApplicationAction(
      SELLER_ID,
      reasonForm("no")
    );
    assert.deepEqual(
      rejectState,
      {
        status: "error",
        code: "forbidden",
        message: SELLER_ERROR_MESSAGES.forbidden,
      },
      JSON.stringify(admin)
    );
    assert.equal(reject.calls.requireAdmin, 1);
    assert.equal(reject.calls.reject.length, 0);
    assert.equal(reject.calls.revalidatePath.length, 0);
    assertSafeState(rejectState);
  }

  for (const actionName of [
    "approveSellerApplicationAction",
    "rejectSellerApplicationAction",
  ]) {
    const { actions, calls } = createHarness({
      requireAdminThrows: new Error("NEXT_REDIRECT /login"),
    });
    const state = await actions[actionName](
      SELLER_ID,
      null,
      reasonForm("Valid reason")
    );
    assert.equal(state.status, "error");
    assert.equal(state.code, "forbidden");
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.approve.length, 0);
    assert.equal(calls.reject.length, 0);
    assert.equal(calls.revalidatePath.length, 0);
    assertSafeState(state);
  }
});

test("invalid seller application identifiers are rejected before repository calls", async () => {
  const invalidIds = [
    "",
    "   ",
    "not-a-uuid",
    "../admin",
    `${SELLER_ID};drop`,
    123,
    null,
    undefined,
  ];

  for (const invalidId of invalidIds) {
    const approve = createHarness();
    const approveState = await approve.actions.approveSellerApplicationAction(
      invalidId,
      null,
      new FormData()
    );
    assert.deepEqual(approveState, {
      status: "error",
      code: "validation",
      message: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication,
      errors: { form: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication },
    });
    assert.equal(approve.calls.requireAdmin, 1);
    assert.equal(approve.calls.approve.length, 0);
    assert.equal(approve.calls.revalidatePath.length, 0);
    assertSafeState(approveState);

    const reject = createHarness();
    const rejectState = await reject.actions.rejectSellerApplicationAction(
      invalidId,
      reasonForm("Missing PAN details")
    );
    assert.deepEqual(rejectState, {
      status: "error",
      code: "validation",
      message: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication,
      errors: { form: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication },
    });
    assert.equal(reject.calls.requireAdmin, 1);
    assert.equal(reject.calls.reject.length, 0);
    assert.equal(reject.calls.revalidatePath.length, 0);
    assertSafeState(rejectState);
  }
});

test("rejection requires a valid reason and returns field-level errors without touching the repository", async () => {
  const cases = [
    {
      label: "missing form data",
      form: undefined,
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    },
    {
      label: "missing reason field",
      form: new FormData(),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    },
    {
      label: "empty reason",
      form: reasonForm(""),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    },
    {
      label: "whitespace reason",
      form: reasonForm("   \n  "),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    },
    {
      label: "too short reason",
      form: reasonForm("no"),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    },
    {
      label: "too long reason",
      form: reasonForm("x".repeat(REJECTION_REASON_MAX_LENGTH + 1)),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonTooLong,
    },
    {
      label: "control characters in reason",
      form: reasonForm("Bad\u0000reason"),
      expectedError: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    },
  ];

  for (const { label, form, expectedError } of cases) {
    const { actions, calls } = createHarness();
    const state =
      form === undefined
        ? await actions.rejectSellerApplicationAction(SELLER_ID)
        : await actions.rejectSellerApplicationAction(SELLER_ID, form);

    assert.deepEqual(
      state,
      {
        status: "error",
        code: "validation",
        message: expectedError,
        errors: { rejectionReason: expectedError },
      },
      label
    );
    assert.equal(calls.requireAdmin, 1, label);
    assert.equal(calls.reject.length, 0, label);
    assert.equal(calls.revalidatePath.length, 0, label);
    assertSafeState(state);
  }
});

test("client-supplied identity, role, status, and approval fields are rejected for both actions", async () => {
  const forbiddenFields = [
    ...FORBIDDEN_ADMIN_SELLER_INPUT_KEYS,
    "user_metadata[role]",
    "metadata.approval_status",
    "admin.role",
  ];

  for (const field of forbiddenFields) {
    const approveForm = new FormData();
    approveForm.set(field, field === "role" ? "admin" : "tampered");
    const approve = createHarness();
    const approveState = await approve.actions.approveSellerApplicationAction(
      SELLER_ID,
      null,
      approveForm
    );
    assert.deepEqual(
      approveState,
      {
        status: "error",
        code: "validation",
        message: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields,
        errors: { form: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields },
      },
      `approve ${field}`
    );
    assert.equal(approve.calls.approve.length, 0, field);
    assert.equal(approve.calls.revalidatePath.length, 0, field);
    assertSafeState(approveState);

    const rejectForm = reasonForm("Missing PAN details");
    rejectForm.set(field, field === "role" ? "admin" : "tampered");
    const reject = createHarness();
    const rejectState = await reject.actions.rejectSellerApplicationAction(
      SELLER_ID,
      rejectForm
    );
    assert.deepEqual(
      rejectState,
      {
        status: "error",
        code: "validation",
        message: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields,
        errors: { form: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields },
      },
      `reject ${field}`
    );
    assert.equal(reject.calls.reject.length, 0, field);
    assert.equal(reject.calls.revalidatePath.length, 0, field);
    assertSafeState(rejectState);
  }
});

test("duplicate or already-processed decisions return a safe not_pending error and never revalidate", async () => {
  for (const actionName of [
    "approveSellerApplicationAction",
    "rejectSellerApplicationAction",
  ]) {
    const { actions, calls } = createHarness({
      approveResult: { status: "not_pending" },
      rejectResult: { status: "not_pending" },
    });
    const state = await actions[actionName](
      SELLER_ID,
      null,
      reasonForm("Missing PAN details")
    );

    assert.deepEqual(state, {
      status: "error",
      code: "not_pending",
      message: ADMIN_SELLER_ACTION_MESSAGES.notPending,
    });
    assert.equal(calls.requireAdmin, 1);
    assert.equal(calls.revalidatePath.length, 0);
    assertSafeState(state);
  }

  const malformedResults = [
    null,
    undefined,
    {},
    { status: "updated" },
    { status: "updated", application: null },
    {
      status: "updated",
      application: {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        approvalStatus: "approved",
        rejectionReason: null,
        approvedAt: null,
      },
    },
    {
      status: "updated",
      application: {
        id: SELLER_ID,
        approvalStatus: "rejected",
        rejectionReason: null,
        approvedAt: null,
      },
    },
    { status: "unexpected" },
  ];

  for (const result of malformedResults) {
    const { actions, calls } = createHarness({
      approveResult: result,
      rejectResult: result,
    });
    const state = await actions.approveSellerApplicationAction(
      SELLER_ID,
      new FormData()
    );
    assert.deepEqual(
      state,
      {
        status: "error",
        code: "generic",
        message: SELLER_ERROR_MESSAGES.generic,
      },
      String(JSON.stringify(result) ?? String(result))
    );
    assert.equal(calls.revalidatePath.length, 0);
    assertSafeState(state);
  }
});

test("database, network, configuration, and thrown repository errors map to fixed safe messages", async () => {
  const cases = [
    {
      label: "rls error mapping",
      options: {
        approveResult: {
          status: "error",
          error: {
            code: "42501",
            message:
              "RAW_INTERNAL_ERROR permission denied seller_profiles service_role",
            details: "secret-token",
          },
        },
      },
      expectedCode: "forbidden",
    },
    {
      label: "network error mapping",
      options: {
        approveResult: {
          status: "error",
          error: { code: "network", message: "RAW_INTERNAL_ERROR fetch failed" },
        },
      },
      expectedCode: "network",
    },
    {
      label: "configuration error mapping",
      options: {
        approveResult: {
          status: "error",
          error: {
            code: "configuration",
            message: "RAW_INTERNAL_ERROR Missing Supabase environment variables",
          },
        },
      },
      expectedCode: "configuration",
    },
    {
      label: "not found mapping",
      options: {
        approveResult: {
          status: "error",
          error: { code: "seller_not_found", message: "RAW_INTERNAL_ERROR" },
        },
      },
      expectedCode: "seller_not_found",
    },
    {
      label: "unknown error code mapping",
      options: {
        approveResult: {
          status: "error",
          error: { code: "some_unknown_code", message: "RAW_INTERNAL_ERROR" },
        },
      },
      expectedCode: "generic",
    },
    {
      label: "repository throws network",
      options: { approveThrows: new TypeError("fetch failed") },
      expectedCode: "network",
    },
    {
      label: "repository throws unknown",
      options: {
        approveThrows: new Error("RAW_INTERNAL_ERROR secret-token password_hash"),
      },
      expectedCode: "generic",
    },
  ];

  for (const { label, options, expectedCode } of cases) {
    const { actions, calls } = createHarness(options);
    const state = await actions.approveSellerApplicationAction(
      SELLER_ID,
      new FormData()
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

test("revalidation failure does not turn a persisted approval or rejection into an error", async () => {
  const approve = createHarness({ revalidateThrows: new Error("cache down") });
  const approveState =
    await approve.actions.approveSellerApplicationAction(
      SELLER_ID,
      new FormData()
    );
  assert.equal(approveState.status, "success");
  assert.equal(approve.calls.revalidatePath.length, 3);

  const reject = createHarness({ revalidateThrows: new Error("cache down") });
  const rejectState = await reject.actions.rejectSellerApplicationAction(
    SELLER_ID,
    reasonForm("Missing PAN details")
  );
  assert.equal(rejectState.status, "success");
  assert.equal(reject.calls.revalidatePath.length, 3);
});
