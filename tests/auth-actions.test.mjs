import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AUTH_ACTION_MESSAGES,
  AUTH_CALLBACK_PATHS,
  createAuthActions,
  loginAction,
  logoutAction,
  requestPasswordResetAction,
  resendVerificationAction,
  signupAction,
  updatePasswordAction,
} from "../lib/auth/actions.ts";
import {
  getSiteOrigin,
  SITE_ORIGIN_CONFIGURATION_ERROR,
  SITE_ORIGIN_ENV_NAME,
} from "../lib/auth/config.ts";
import { AUTH_ERROR_MESSAGES } from "../lib/auth/errors.ts";
import { VALIDATION_MESSAGES } from "../lib/auth/validation.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const AUTH_USER = { id: USER_ID, email: "buyer@example.com" };
const TEST_ORIGIN = "https://shopsphere.test";
const ACCOUNT_CALLBACK_URL = `${TEST_ORIGIN}/auth/callback?next=/account`;
const RECOVERY_CALLBACK_URL = `${TEST_ORIGIN}/auth/callback?next=/reset-password`;

class RedirectSignal extends Error {
  constructor(url) {
    super(`redirect:${url}`);
    this.name = "RedirectSignal";
    this.url = url;
  }
}

function createForm(fields) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) {
      formData.append(key, value);
    }
  }
  return formData;
}

function createHarness(options = {}) {
  const calls = {
    createClient: 0,
    getCurrentUser: 0,
    getSiteOrigin: 0,
    redirects: [],
    revalidations: [],
    signUp: [],
    signInWithPassword: [],
    signOut: 0,
    resetPasswordForEmail: [],
    updateUser: [],
    resend: [],
  };

  const client = {
    auth: {
      async signUp(payload) {
        calls.signUp.push(payload);
        if (options.throws?.signUp) throw options.throws.signUp;
        return {
          data:
            options.data?.signUp ?? {
              user: { id: USER_ID, email: payload.email },
              session: null,
            },
          error: options.errors?.signUp ?? null,
        };
      },
      async signInWithPassword(payload) {
        calls.signInWithPassword.push(payload);
        if (options.throws?.signInWithPassword) {
          throw options.throws.signInWithPassword;
        }
        return {
          data:
            options.data?.signInWithPassword ?? {
              user: { id: USER_ID, email: payload.email },
              session: {
                access_token: "secret-access-token",
                refresh_token: "secret-refresh-token",
              },
            },
          error: options.errors?.signInWithPassword ?? null,
        };
      },
      async signOut() {
        calls.signOut += 1;
        if (options.throws?.signOut) throw options.throws.signOut;
        return { error: options.errors?.signOut ?? null };
      },
      async resetPasswordForEmail(email, resetOptions) {
        calls.resetPasswordForEmail.push([email, resetOptions]);
        if (options.throws?.resetPasswordForEmail) {
          throw options.throws.resetPasswordForEmail;
        }
        return {
          data: options.data?.resetPasswordForEmail ?? {},
          error: options.errors?.resetPasswordForEmail ?? null,
        };
      },
      async updateUser(attributes) {
        calls.updateUser.push(attributes);
        if (options.throws?.updateUser) throw options.throws.updateUser;
        return {
          data:
            options.data?.updateUser ?? {
              user: { id: USER_ID, email: AUTH_USER.email },
            },
          error: options.errors?.updateUser ?? null,
        };
      },
      async resend(payload) {
        calls.resend.push(payload);
        if (options.throws?.resend) throw options.throws.resend;
        return {
          data: options.data?.resend ?? { user: null, session: null },
          error: options.errors?.resend ?? null,
        };
      },
      async getSession() {
        throw new Error("getSession must never be called by auth actions");
      },
    },
  };

  const actions = createAuthActions({
    async createClient() {
      calls.createClient += 1;
      if (options.clientThrows) throw options.clientThrows;
      return client;
    },
    async getCurrentUser() {
      calls.getCurrentUser += 1;
      if (options.getCurrentUserThrows) {
        throw options.getCurrentUserThrows;
      }
      return options.currentUser ?? null;
    },
    getSiteOrigin() {
      calls.getSiteOrigin += 1;
      if (options.getSiteOrigin) {
        return options.getSiteOrigin();
      }
      return TEST_ORIGIN;
    },
    redirect(url) {
      calls.redirects.push(url);
      throw new RedirectSignal(url);
    },
    revalidatePath(path, type) {
      calls.revalidations.push([path, type]);
    },
  });

  return { actions, calls };
}

async function withSiteOriginEnv(value, callback) {
  const previous = process.env[SITE_ORIGIN_ENV_NAME];
  try {
    if (value === undefined) {
      delete process.env[SITE_ORIGIN_ENV_NAME];
    } else {
      process.env[SITE_ORIGIN_ENV_NAME] = value;
    }
    return await callback();
  } finally {
    if (previous === undefined) {
      delete process.env[SITE_ORIGIN_ENV_NAME];
    } else {
      process.env[SITE_ORIGIN_ENV_NAME] = previous;
    }
  }
}

function assertSafeConfigurationError(state, rawValue, label) {
  assert.deepEqual(
    state,
    {
      status: "error",
      code: "configuration",
      message: AUTH_ERROR_MESSAGES.configuration,
    },
    label
  );
  const serialized = JSON.stringify(state);
  const rawText = typeof rawValue === "string" ? rawValue.trim() : "";
  if (rawText) {
    assert.equal(
      serialized.includes(rawText),
      false,
      `${label} must not expose the raw configuration value`
    );
  }
}

function assertNoSensitiveLeak(value) {
  const serialized = JSON.stringify(value);
  for (const marker of [
    "RAW",
    "secret-access-token",
    "secret-refresh-token",
    "sb_secret_",
    "password=abc",
    "token=secret",
    "NEXT_PUBLIC_SUPABASE",
    "service_role",
    "SUPABASE_SERVICE_ROLE_KEY",
  ]) {
    assert.equal(
      serialized.includes(marker),
      false,
      `action result must not contain ${marker}`
    );
  }
}

test("exports all required action functions and safe callback paths", () => {
  for (const action of [
    signupAction,
    loginAction,
    logoutAction,
    requestPasswordResetAction,
    updatePasswordAction,
    resendVerificationAction,
  ]) {
    assert.equal(typeof action, "function");
  }
  assert.equal(typeof createAuthActions, "function");
  assert.equal(typeof getSiteOrigin, "function");
  assert.deepEqual(AUTH_CALLBACK_PATHS, {
    account: "/auth/callback?next=/account",
    resetPassword: "/auth/callback?next=/reset-password",
  });
  assert.equal(
    AUTH_ACTION_MESSAGES.passwordResetRequested,
    "If an account exists for that email, we've sent password reset instructions."
  );
  assert.equal(
    AUTH_ACTION_MESSAGES.verificationResent,
    "If an account exists for that email, we've sent a new verification email."
  );
});

test("getSiteOrigin validates and normalizes the configured application origin", async () => {
  const cases = [
    ["https://shopsphere.test", "https://shopsphere.test"],
    ["https://ShopSphere.test/", "https://shopsphere.test"],
    ["https://shopsphere.test:443", "https://shopsphere.test"],
    ["http://localhost:3000/", "http://localhost:3000"],
  ];

  for (const [configured, expected] of cases) {
    await withSiteOriginEnv(configured, () => {
      assert.equal(getSiteOrigin(), expected);
    });
  }
});

test("getSiteOrigin rejects missing or unsafe configuration without exposing the value", async () => {
  const invalidCases = [
    ["missing", undefined],
    ["empty", ""],
    ["whitespace-only", "   \t  "],
    ["malformed", "not-a-url?secret=raw-configuration-value"],
    ["non-http(s) protocol", "ftp://shopsphere.test"],
    ["credentials", "https://user:raw-secret@shopsphere.test"],
    ["username only credentials", "https://user@shopsphere.test"],
    ["non-root path", "https://shopsphere.test/account"],
    ["query string", "https://shopsphere.test?next=/account"],
    ["fragment", "https://shopsphere.test#account"],
  ];

  for (const [label, configured] of invalidCases) {
    await withSiteOriginEnv(configured, () => {
      let caught;
      try {
        getSiteOrigin();
      } catch (error) {
        caught = error;
      }

      assert.equal(caught instanceof Error, true, label);
      assert.equal(caught.message, SITE_ORIGIN_CONFIGURATION_ERROR, label);
      if (typeof configured === "string" && configured.trim()) {
        assert.equal(
          caught.message.includes(configured.trim()),
          false,
          `${label} must not expose the raw configuration value`
        );
      }
    });
  }
});

test("getSiteOrigin source is server-only and never falls back to request headers", () => {
  const source = readFileSync(
    new URL("../lib/auth/config.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("process.env[SITE_ORIGIN_ENV_NAME]"), true);
  assert.equal(source.includes("NEXT_PUBLIC_SITE_URL"), true);
  assert.equal(source.includes("headers("), false);
  assert.equal(source.includes("request.headers"), false);
  assert.equal(source.includes("x-forwarded-host"), false);
});

test("signupAction validates, normalizes, sends only full_name metadata, and returns check-email state", async () => {
  const harness = createHarness();
  const formData = createForm({
    fullName: "  Ada   Lovelace  ",
    email: "  Buyer@Example.COM  ",
    password: "StrongPass123!",
    confirmPassword: "StrongPass123!",
  });

  const state = await harness.actions.signupAction(null, formData);

  assert.deepEqual(state, {
    status: "success",
    code: "check_email",
    message: AUTH_ACTION_MESSAGES.checkEmail,
  });
  assert.equal(harness.calls.createClient, 1);
  assert.equal(harness.calls.signUp.length, 1);

  const payload = harness.calls.signUp[0];
  assert.deepEqual(payload, {
    email: "buyer@example.com",
    password: "StrongPass123!",
    options: {
      data: { full_name: "Ada Lovelace" },
      emailRedirectTo: ACCOUNT_CALLBACK_URL,
    },
  });
  const callbackUrl = new URL(payload.options.emailRedirectTo);
  assert.equal(callbackUrl.origin, TEST_ORIGIN);
  assert.equal(callbackUrl.pathname, "/auth/callback");
  assert.equal(callbackUrl.searchParams.get("next"), "/account");
  assert.deepEqual(Object.keys(payload.options.data), ["full_name"]);
  assert.equal("role" in payload, false);
  assert.equal("role" in payload.options.data, false);
  assert.equal("role" in payload.options, false);
  assert.equal(harness.calls.signInWithPassword.length, 0);
  assert.deepEqual(harness.calls.redirects, []);
  assertNoSensitiveLeak(state);
});

test("signupAction supports direct FormData invocation and does not assume an immediate session", async () => {
  const harness = createHarness({
    data: {
      signUp: { user: { id: USER_ID }, session: null },
    },
  });

  const state = await harness.actions.signupAction(
    createForm({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      password: "StrongPass123!",
      confirmPassword: "StrongPass123!",
    })
  );

  assert.equal(state.status, "success");
  assert.equal(state.code, "check_email");
  assert.deepEqual(Object.keys(state).sort(), ["code", "message", "status"]);
  assert.equal(harness.calls.signUp.length, 1);
});

test("signupAction rejects client-supplied role fields and never calls Supabase", async () => {
  const roleFields = [
    { role: "admin" },
    { role: "seller" },
    { user_role: "admin" },
    { "user_metadata[role]": "admin" },
    { "metadata.role": "admin" },
  ];

  for (const roleField of roleFields) {
    const harness = createHarness();
    const formData = createForm({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      password: "StrongPass123!",
      confirmPassword: "StrongPass123!",
      ...roleField,
    });

    const state = await harness.actions.signupAction(null, formData);

    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(state.message, VALIDATION_MESSAGES.roleNotAllowed);
    assert.equal(state.errors.form, VALIDATION_MESSAGES.roleNotAllowed);
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.signUp.length, 0);
  }
});

test("signupAction rejects weak passwords, mismatches, and invalid email before Supabase", async () => {
  const cases = [
    {
      fields: {
        fullName: "Ada Lovelace",
        email: "ada@example.com",
        password: "short",
        confirmPassword: "short",
      },
      field: "password",
      message: VALIDATION_MESSAGES.passwordTooShort,
    },
    {
      fields: {
        fullName: "Ada Lovelace",
        email: "ada@example.com",
        password: "StrongPass123!",
        confirmPassword: "StrongPass456!",
      },
      field: "confirmPassword",
      message: VALIDATION_MESSAGES.confirmPasswordMismatch,
    },
    {
      fields: {
        fullName: "A",
        email: "not-an-email",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      },
      field: "email",
      message: VALIDATION_MESSAGES.emailInvalid,
    },
  ];

  for (const testCase of cases) {
    const harness = createHarness();
    const state = await harness.actions.signupAction(
      null,
      createForm(testCase.fields)
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(state.errors[testCase.field], testCase.message);
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.signUp.length, 0);
  }

  const weakShort = createHarness();
  const tooLongState = await weakShort.actions.signupAction(
    null,
    createForm({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      password: "a".repeat(129),
      confirmPassword: "a".repeat(129),
    })
  );
  assert.equal(
    tooLongState.errors.password,
    VALIDATION_MESSAGES.passwordTooLong
  );
});

test("signupAction maps provider and unexpected errors without leaking raw details", async () => {
  const cases = [
    {
      options: {
        errors: {
          signUp: {
            code: "signup_disabled",
            message: "RAW provider disabled for user@example.com",
            status: 422,
          },
        },
      },
      expectedMessage: AUTH_ERROR_MESSAGES.signup_unavailable,
      expectedCode: "signup_unavailable",
    },
    {
      options: {
        errors: {
          signUp: {
            code: "user_already_exists",
            message: "RAW user@example.com already exists token=secret",
            status: 422,
          },
        },
      },
      expectedMessage: AUTH_ERROR_MESSAGES.email_in_use_generic,
      expectedCode: "email_in_use_generic",
    },
    {
      options: {
        throws: {
          signUp: new Error("RAW sb_secret_token user@example.com password=abc"),
        },
      },
      expectedMessage: AUTH_ERROR_MESSAGES.generic,
      expectedCode: "generic",
    },
    {
      options: {
        clientThrows: new Error(
          "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL."
        ),
      },
      expectedMessage: AUTH_ERROR_MESSAGES.configuration,
      expectedCode: "configuration",
    },
  ];

  for (const testCase of cases) {
    const harness = createHarness(testCase.options);
    const state = await harness.actions.signupAction(
      null,
      createForm({
        fullName: "Ada Lovelace",
        email: "ada@example.com",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
      })
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, testCase.expectedCode);
    assert.equal(state.message, testCase.expectedMessage);
    assert.deepEqual(harness.calls.redirects, []);
    assertNoSensitiveLeak(state);
  }
});

test("loginAction validates, normalizes email, and redirects to a safe next destination", async () => {
  const harness = createHarness();
  const next = "/products?category=electronics&page=2";

  await assert.rejects(
    () =>
      harness.actions.loginAction(
        null,
        createForm({
          email: "  Buyer@Example.COM  ",
          password: "StrongPass123!",
          next,
        })
      ),
    (error) => error instanceof RedirectSignal && error.url === next
  );

  assert.deepEqual(harness.calls.signInWithPassword, [
    { email: "buyer@example.com", password: "StrongPass123!" },
  ]);
  assert.deepEqual(harness.calls.redirects, [next]);
  assert.equal(harness.calls.signUp.length, 0);
});

test("loginAction supports FormData as the only argument", async () => {
  const harness = createHarness();

  await assert.rejects(
    () =>
      harness.actions.loginAction(
        createForm({
          email: "buyer@example.com",
          password: "StrongPass123!",
        })
      ),
    (error) => error instanceof RedirectSignal && error.url === "/account"
  );

  assert.equal(harness.calls.signInWithPassword.length, 1);
});

test("loginAction rejects unsafe, invalid, and loop-inducing next destinations", async () => {
  const cases = [
    [undefined, "/account"],
    ["", "/account"],
    ["https://evil.example/steal", "/account"],
    ["//evil.example", "/account"],
    ["/\\evil.example", "/account"],
    ["/%2f%2fevil.example", "/account"],
    ["/account\r\nX-Injected: 1", "/account"],
    ["/login", "/account"],
    ["/login?next=/account", "/account"],
    ["/login#section", "/account"],
    ["/login/", "/account"],
    ["/%6cogin", "/account"],
    ["/account/orders?tab=recent#items", "/account/orders?tab=recent#items"],
  ];

  for (const [next, expected] of cases) {
    const harness = createHarness();
    await assert.rejects(
      () =>
        harness.actions.loginAction(
          null,
          createForm({
            email: "buyer@example.com",
            password: "StrongPass123!",
            ...(next === undefined ? {} : { next }),
          })
        ),
      (error) => error instanceof RedirectSignal && error.url === expected,
      JSON.stringify(next)
    );
    assert.deepEqual(harness.calls.redirects, [expected]);
  }
});

test("loginAction rejects invalid input before calling Supabase", async () => {
  const cases = [
    [{ email: "", password: "StrongPass123!" }, "email"],
    [{ email: "not-an-email", password: "StrongPass123!" }, "email"],
    [{ email: "buyer@example.com", password: "" }, "password"],
    [{ email: "buyer@example.com", password: "short" }, "password"],
  ];

  for (const [fields, field] of cases) {
    const harness = createHarness();
    const state = await harness.actions.loginAction(null, createForm(fields));
    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(typeof state.errors[field], "string");
    assert.equal(harness.calls.createClient, 0);
    assert.deepEqual(harness.calls.redirects, []);
  }
});

test("loginAction returns safe errors for invalid credentials and unverified email without account probing", async () => {
  const invalidCredentials = createHarness({
    errors: {
      signInWithPassword: {
        code: "invalid_credentials",
        message: "RAW invalid login credentials for user@example.com",
        status: 400,
      },
    },
  });
  const wrongPassword = await invalidCredentials.actions.loginAction(
    null,
    createForm({
      email: "buyer@example.com",
      password: "StrongPass123!",
      next: "/account",
    })
  );

  const userNotFound = createHarness({
    errors: {
      signInWithPassword: {
        code: "user_not_found",
        message: "RAW User user@example.com not found token=secret",
        status: 400,
      },
    },
  });
  const unknownEmail = await userNotFound.actions.loginAction(
    null,
    createForm({
      email: "missing@example.com",
      password: "StrongPass123!",
      next: "/account",
    })
  );

  assert.deepEqual(unknownEmail, wrongPassword);
  assert.equal(wrongPassword.status, "error");
  assert.equal(wrongPassword.code, "invalid_credentials");
  assert.equal(wrongPassword.message, AUTH_ERROR_MESSAGES.invalid_credentials);
  assertNoSensitiveLeak(wrongPassword);
  assert.deepEqual(invalidCredentials.calls.redirects, []);
  assert.deepEqual(userNotFound.calls.redirects, []);

  const unverified = createHarness({
    errors: {
      signInWithPassword: {
        code: "email_not_confirmed",
        message: "RAW email not confirmed user@example.com",
        status: 400,
      },
    },
  });
  const unverifiedState = await unverified.actions.loginAction(
    null,
    createForm({
      email: "buyer@example.com",
      password: "StrongPass123!",
    })
  );
  assert.equal(unverifiedState.status, "error");
  assert.equal(unverifiedState.code, "email_not_confirmed");
  assert.equal(
    unverifiedState.message,
    AUTH_ERROR_MESSAGES.email_not_confirmed
  );
  assertNoSensitiveLeak(unverifiedState);
});

test("loginAction fails closed and maps unexpected failures safely", async () => {
  const cases = [
    {
      options: {
        throws: {
          signInWithPassword: new Error(
            "RAW sb_secret_token password=abc user@example.com"
          ),
        },
      },
      expectedCode: "generic",
      expectedMessage: AUTH_ERROR_MESSAGES.generic,
    },
    {
      options: {
        data: { signInWithPassword: { user: null, session: null } },
      },
      expectedCode: "generic",
      expectedMessage: AUTH_ERROR_MESSAGES.generic,
    },
    {
      options: {
        clientThrows: new Error(
          "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL."
        ),
      },
      expectedCode: "configuration",
      expectedMessage: AUTH_ERROR_MESSAGES.configuration,
    },
  ];

  for (const testCase of cases) {
    const harness = createHarness(testCase.options);
    const state = await harness.actions.loginAction(
      null,
      createForm({
        email: "buyer@example.com",
        password: "StrongPass123!",
        next: "/account",
      })
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, testCase.expectedCode);
    assert.equal(state.message, testCase.expectedMessage);
    assert.deepEqual(harness.calls.redirects, []);
    assertNoSensitiveLeak(state);
  }
});

test("logoutAction signs out through the server client and redirects to login", async () => {
  const harness = createHarness();

  await assert.rejects(
    () => harness.actions.logoutAction(null, new FormData()),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );

  assert.equal(harness.calls.createClient, 1);
  assert.equal(harness.calls.signOut, 1);
  assert.deepEqual(harness.calls.revalidations, [["/", "layout"]]);
  assert.deepEqual(harness.calls.redirects, ["/login"]);
});

test("logoutAction redirects to login even when cleanup reports errors or throws", async () => {
  const scenarios = [
    {
      errors: {
        signOut: { code: "unexpected_failure", message: "RAW token=secret" },
      },
    },
    {
      throws: { signOut: new Error("RAW network failure password=abc") },
    },
    {
      clientThrows: new Error(
        "Missing Supabase environment variables. NEXT_PUBLIC_SUPABASE_URL"
      ),
    },
  ];

  for (const options of scenarios) {
    const harness = createHarness(options);
    await assert.rejects(
      () => harness.actions.logoutAction(),
      (error) => error instanceof RedirectSignal && error.url === "/login"
    );
    assert.deepEqual(harness.calls.redirects, ["/login"]);
  }
});

test("requestPasswordResetAction validates, normalizes email, sets redirectTo, and returns a generic success", async () => {
  const harness = createHarness();

  const state = await harness.actions.requestPasswordResetAction(
    null,
    createForm({ email: "  Buyer@Example.COM  " })
  );

  assert.deepEqual(state, {
    status: "success",
    code: "password_reset_requested",
    message: AUTH_ACTION_MESSAGES.passwordResetRequested,
  });
  assert.deepEqual(harness.calls.resetPasswordForEmail, [
    ["buyer@example.com", { redirectTo: RECOVERY_CALLBACK_URL }],
  ]);
  const callbackUrl = new URL(
    harness.calls.resetPasswordForEmail[0][1].redirectTo
  );
  assert.equal(callbackUrl.origin, TEST_ORIGIN);
  assert.equal(callbackUrl.pathname, "/auth/callback");
  assert.equal(callbackUrl.searchParams.get("next"), "/reset-password");
  assert.deepEqual(harness.calls.redirects, []);
  assertNoSensitiveLeak(state);
});

test("requestPasswordResetAction rejects invalid email before Supabase", async () => {
  const cases = [
    ["", VALIDATION_MESSAGES.emailRequired],
    ["not-an-email", VALIDATION_MESSAGES.emailInvalid],
    ["user@localhost", VALIDATION_MESSAGES.emailInvalid],
  ];

  for (const [email, expectedMessage] of cases) {
    const harness = createHarness();
    const state = await harness.actions.requestPasswordResetAction(
      null,
      createForm({ email })
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(state.errors.email, expectedMessage);
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.resetPasswordForEmail.length, 0);
  }
});

test("requestPasswordResetAction hides account existence and leaks no raw errors", async () => {
  const existenceErrors = [
    { code: "user_not_found", message: "RAW user@example.com not found" },
    { code: "email_not_confirmed", message: "RAW email not confirmed" },
  ];

  let expectedState = null;
  for (const error of existenceErrors) {
    const harness = createHarness({
      errors: { resetPasswordForEmail: error },
    });
    const state = await harness.actions.requestPasswordResetAction(
      null,
      createForm({ email: "maybe@example.com" })
    );

    assert.equal(state.status, "success");
    assert.equal(state.code, "password_reset_requested");
    assert.equal(
      state.message,
      AUTH_ACTION_MESSAGES.passwordResetRequested
    );
    if (expectedState) {
      assert.deepEqual(state, expectedState);
    } else {
      expectedState = state;
    }
    assertNoSensitiveLeak(state);
  }

  const rateLimited = createHarness({
    errors: {
      resetPasswordForEmail: {
        code: "over_email_send_rate_limit",
        message: "RAW rate limit token=secret",
        status: 429,
      },
    },
  });
  const rateState = await rateLimited.actions.requestPasswordResetAction(
    null,
    createForm({ email: "buyer@example.com" })
  );
  assert.equal(rateState.status, "error");
  assert.equal(rateState.code, "rate_limited");
  assert.equal(rateState.message, AUTH_ERROR_MESSAGES.rate_limited);
  assertNoSensitiveLeak(rateState);

  const thrown = createHarness({
    throws: {
      resetPasswordForEmail: new Error(
        "RAW sb_secret_token user@example.com password=abc"
      ),
    },
  });
  const thrownState = await thrown.actions.requestPasswordResetAction(
    null,
    createForm({ email: "buyer@example.com" })
  );
  assert.equal(thrownState.status, "error");
  assert.equal(thrownState.message, AUTH_ERROR_MESSAGES.generic);
  assertNoSensitiveLeak(thrownState);
});

test("updatePasswordAction requires a verified DAL user and never calls Supabase when unauthenticated", async () => {
  const harness = createHarness({ currentUser: null });

  const state = await harness.actions.updatePasswordAction(
    null,
    createForm({
      password: "NewStrongPass123!",
      confirmPassword: "NewStrongPass123!",
    })
  );

  assert.equal(state.status, "error");
  assert.equal(state.code, "session_expired");
  assert.equal(state.message, AUTH_ERROR_MESSAGES.session_expired);
  assert.equal(harness.calls.getCurrentUser, 1);
  assert.equal(harness.calls.createClient, 0);
  assert.equal(harness.calls.updateUser.length, 0);
  assert.deepEqual(harness.calls.redirects, []);
});

test("updatePasswordAction updates only the verified user's password and ignores client identity or role fields", async () => {
  const harness = createHarness({ currentUser: AUTH_USER });

  const state = await harness.actions.updatePasswordAction(
    null,
    createForm({
      password: "NewStrongPass123!",
      confirmPassword: "NewStrongPass123!",
      userId: "99999999-9999-4999-8999-999999999999",
      user_id: "99999999-9999-4999-8999-999999999999",
      role: "admin",
      user_metadata: "admin",
    })
  );

  assert.deepEqual(state, {
    status: "success",
    code: "password_updated",
    message: AUTH_ACTION_MESSAGES.passwordUpdated,
  });
  assert.equal(harness.calls.getCurrentUser, 1);
  assert.equal(harness.calls.createClient, 1);
  assert.deepEqual(harness.calls.updateUser, [
    { password: "NewStrongPass123!" },
  ]);
  assert.equal("id" in harness.calls.updateUser[0], false);
  assert.equal("role" in harness.calls.updateUser[0], false);
  assert.equal("data" in harness.calls.updateUser[0], false);
  assertNoSensitiveLeak(state);
});

test("updatePasswordAction rejects weak passwords and mismatched confirmations before updating", async () => {
  const cases = [
    {
      fields: {
        password: "short",
        confirmPassword: "short",
      },
      field: "password",
      message: VALIDATION_MESSAGES.passwordTooShort,
    },
    {
      fields: {
        password: "NewStrongPass123!",
        confirmPassword: "DifferentPass123!",
      },
      field: "confirmPassword",
      message: VALIDATION_MESSAGES.confirmPasswordMismatch,
    },
    {
      fields: {
        password: "NewStrongPass123!",
        confirmPassword: "",
      },
      field: "confirmPassword",
      message: VALIDATION_MESSAGES.confirmPasswordRequired,
    },
    {
      fields: {
        password: "a".repeat(129),
        confirmPassword: "a".repeat(129),
      },
      field: "password",
      message: VALIDATION_MESSAGES.passwordTooLong,
    },
  ];

  for (const testCase of cases) {
    const harness = createHarness({ currentUser: AUTH_USER });
    const state = await harness.actions.updatePasswordAction(
      null,
      createForm(testCase.fields)
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, "validation");
    assert.equal(state.errors[testCase.field], testCase.message);
    assert.equal(harness.calls.getCurrentUser, 1);
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.updateUser.length, 0);
  }
});

test("updatePasswordAction maps provider, DAL, and unexpected errors safely", async () => {
  const cases = [
    {
      options: {
        currentUser: AUTH_USER,
        errors: {
          updateUser: {
            code: "same_password",
            message: "RAW new password should be different token=secret",
            status: 422,
          },
        },
      },
      expectedCode: "same_password",
      expectedMessage: AUTH_ERROR_MESSAGES.same_password,
      expectedUpdateCalls: 1,
    },
    {
      options: {
        currentUser: AUTH_USER,
        errors: {
          updateUser: {
            code: "weak_password",
            message: "RAW password too weak password=abc",
            status: 422,
          },
        },
      },
      expectedCode: "weak_password",
      expectedMessage: AUTH_ERROR_MESSAGES.weak_password,
      expectedUpdateCalls: 1,
    },
    {
      options: {
        currentUser: AUTH_USER,
        throws: {
          updateUser: new Error("RAW sb_secret_token user@example.com"),
        },
      },
      expectedCode: "generic",
      expectedMessage: AUTH_ERROR_MESSAGES.generic,
      expectedUpdateCalls: 1,
    },
    {
      options: {
        currentUser: AUTH_USER,
        clientThrows: new Error(
          "Missing Supabase environment variables. NEXT_PUBLIC_SUPABASE_URL"
        ),
      },
      expectedCode: "configuration",
      expectedMessage: AUTH_ERROR_MESSAGES.configuration,
      expectedUpdateCalls: 0,
    },
    {
      options: {
        getCurrentUserThrows: new Error(
          "RAW session lookup failure token=secret"
        ),
      },
      expectedCode: "generic",
      expectedMessage: AUTH_ERROR_MESSAGES.generic,
      expectedUpdateCalls: 0,
    },
  ];

  for (const testCase of cases) {
    const harness = createHarness(testCase.options);
    const state = await harness.actions.updatePasswordAction(
      null,
      createForm({
        password: "NewStrongPass123!",
        confirmPassword: "NewStrongPass123!",
      })
    );

    assert.equal(state.status, "error");
    assert.equal(state.code, testCase.expectedCode);
    assert.equal(state.message, testCase.expectedMessage);
    assert.equal(harness.calls.updateUser.length, testCase.expectedUpdateCalls);
    assert.equal(JSON.stringify(state).includes("NewStrongPass123!"), false);
    assert.deepEqual(harness.calls.redirects, []);
    assertNoSensitiveLeak(state);
  }
});

test("resendVerificationAction validates, normalizes email, uses signup resend, and returns a generic response", async () => {
  const harness = createHarness();

  const state = await harness.actions.resendVerificationAction(
    null,
    createForm({ email: "  Buyer@Example.COM  " })
  );

  assert.deepEqual(state, {
    status: "success",
    code: "verification_resent",
    message: AUTH_ACTION_MESSAGES.verificationResent,
  });
  assert.deepEqual(harness.calls.resend, [
    {
      type: "signup",
      email: "buyer@example.com",
      options: {
        emailRedirectTo: ACCOUNT_CALLBACK_URL,
      },
    },
  ]);
  const callbackUrl = new URL(harness.calls.resend[0].options.emailRedirectTo);
  assert.equal(callbackUrl.origin, TEST_ORIGIN);
  assert.equal(callbackUrl.pathname, "/auth/callback");
  assert.equal(callbackUrl.searchParams.get("next"), "/account");
  assert.deepEqual(harness.calls.redirects, []);
  assertNoSensitiveLeak(state);
});

test("resendVerificationAction rejects invalid email before Supabase", async () => {
  const harness = createHarness();
  const state = await harness.actions.resendVerificationAction(
    null,
    createForm({ email: "invalid" })
  );

  assert.equal(state.status, "error");
  assert.equal(state.code, "validation");
  assert.equal(state.errors.email, VALIDATION_MESSAGES.emailInvalid);
  assert.equal(harness.calls.createClient, 0);
  assert.equal(harness.calls.resend.length, 0);
});

test("resendVerificationAction hides account existence and maps failures safely", async () => {
  const unknown = createHarness({
    errors: {
      resend: {
        code: "user_not_found",
        message: "RAW user@example.com does not exist",
        status: 400,
      },
    },
  });
  const unknownState = await unknown.actions.resendVerificationAction(
    null,
    createForm({ email: "missing@example.com" })
  );
  assert.equal(unknownState.status, "success");
  assert.equal(unknownState.code, "verification_resent");
  assert.equal(
    unknownState.message,
    AUTH_ACTION_MESSAGES.verificationResent
  );
  assertNoSensitiveLeak(unknownState);

  const limited = createHarness({
    errors: {
      resend: {
        code: "over_email_send_rate_limit",
        message: "RAW token=secret",
        status: 429,
      },
    },
  });
  const limitedState = await limited.actions.resendVerificationAction(
    null,
    createForm({ email: "buyer@example.com" })
  );
  assert.equal(limitedState.status, "error");
  assert.equal(limitedState.code, "rate_limited");
  assert.equal(limitedState.message, AUTH_ERROR_MESSAGES.rate_limited);
  assertNoSensitiveLeak(limitedState);

  const thrown = createHarness({
    throws: {
      resend: new Error("RAW sb_secret_token password=abc"),
    },
  });
  const thrownState = await thrown.actions.resendVerificationAction(
    null,
    createForm({ email: "buyer@example.com" })
  );
  assert.equal(thrownState.status, "error");
  assert.equal(thrownState.message, AUTH_ERROR_MESSAGES.generic);
  assertNoSensitiveLeak(thrownState);
});

test("email actions fail safely without calling Supabase when the origin is missing or invalid", async () => {
  const invalidCases = [
    ["missing", undefined],
    ["empty", ""],
    ["whitespace-only", "   \t  "],
    ["malformed", "not-a-url?secret=raw-configuration-value"],
    ["non-http(s) protocol", "ftp://shopsphere.test"],
    ["credentials", "https://user:raw-secret@shopsphere.test"],
    ["username only credentials", "https://user@shopsphere.test"],
    ["non-root path", "https://shopsphere.test/account"],
    ["query string", "https://shopsphere.test?next=/account"],
    ["fragment", "https://shopsphere.test#account"],
  ];

  for (const [label, configured] of invalidCases) {
    await withSiteOriginEnv(configured, async () => {
      const signupHarness = createHarness({ getSiteOrigin });
      const signupState = await signupHarness.actions.signupAction(
        null,
        createForm({
          fullName: "Ada Lovelace",
          email: "buyer@example.com",
          password: "StrongPass123!",
          confirmPassword: "StrongPass123!",
        })
      );
      assertSafeConfigurationError(signupState, configured, `signup ${label}`);
      assert.equal(signupHarness.calls.createClient, 0, `signup ${label}`);
      assert.equal(signupHarness.calls.signUp.length, 0, `signup ${label}`);

      const resendHarness = createHarness({ getSiteOrigin });
      const resendState = await resendHarness.actions.resendVerificationAction(
        null,
        createForm({ email: "buyer@example.com" })
      );
      assertSafeConfigurationError(resendState, configured, `resend ${label}`);
      assert.equal(resendHarness.calls.createClient, 0, `resend ${label}`);
      assert.equal(resendHarness.calls.resend.length, 0, `resend ${label}`);

      const resetHarness = createHarness({ getSiteOrigin });
      const resetState =
        await resetHarness.actions.requestPasswordResetAction(
          null,
          createForm({ email: "buyer@example.com" })
        );
      assertSafeConfigurationError(resetState, configured, `reset ${label}`);
      assert.equal(resetHarness.calls.createClient, 0, `reset ${label}`);
      assert.equal(
        resetHarness.calls.resetPasswordForEmail.length,
        0,
        `reset ${label}`
      );
      assert.equal(resetHarness.calls.redirects.length, 0, `reset ${label}`);
    });
  }
});

test("actions source uses server-only client access, validation, errors, DAL, and no security shortcuts", () => {
  const source = readFileSync(
    new URL("../lib/auth/actions.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../supabase/server"), true);
  assert.equal(source.includes("./validation"), true);
  assert.equal(source.includes("./errors"), true);
  assert.equal(source.includes("./dal"), true);
  assert.equal(source.includes("./config"), true);
  assert.equal(source.includes("next/navigation.js"), true);
  assert.equal(source.includes("supabase.auth.signUp"), true);
  assert.equal(source.includes("supabase.auth.signInWithPassword"), true);
  assert.equal(source.includes("supabase.auth.signOut"), true);
  assert.equal(source.includes("supabase.auth.resetPasswordForEmail"), true);
  assert.equal(source.includes("supabase.auth.updateUser"), true);
  assert.equal(source.includes("supabase.auth.resend"), true);
  assert.equal(source.includes('type: "signup"'), true);
  assert.equal(source.includes("getSiteOrigin"), true);
  assert.equal(source.includes("AUTH_CALLBACK_PATHS.account"), true);
  assert.equal(source.includes("AUTH_CALLBACK_PATHS.resetPassword"), true);
  assert.equal(
    source.includes("emailRedirectTo: confirmationCallbackUrl"),
    true
  );
  assert.equal(source.includes("redirectTo: recoveryCallbackUrl"), true);

  const forbidden = [
    "@supabase/",
    "SUPABASE_SERVICE_ROLE_KEY",
    "service_role",
    "getSession(",
    "localStorage",
    "sessionStorage",
    "createBrowserClient",
    "user_metadata",
    "console.",
    "process.env",
  ];
  for (const token of forbidden) {
    assert.equal(
      source.includes(token),
      false,
      `actions source must not contain ${token}`
    );
  }

  for (const actionName of [
    "signupAction",
    "loginAction",
    "logoutAction",
    "requestPasswordResetAction",
    "updatePasswordAction",
    "resendVerificationAction",
  ]) {
    const pattern = new RegExp(
      `export async function ${actionName}[\\s\\S]*?\\{\\s*"use server";`
    );
    assert.match(source, pattern, `${actionName} must be a Server Action`);
  }
});
