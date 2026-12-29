import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AUTH_ERROR_MESSAGES,
  getSafeAuthErrorMessage,
  mapAuthError,
} from "../lib/auth/errors.ts";
import { sanitizeRedirectDestination } from "../lib/auth/validation.ts";

const SENSITIVE_MARKERS = [
  "sb_secret_",
  "service_role",
  "service-role",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE",
  "password=",
  "token=",
  "user@example.com",
  "auth.users",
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

test("mapAuthError maps known Supabase codes to fixed safe messages", () => {
  const cases = [
    [{ code: "invalid_credentials" }, "invalid_credentials"],
    [{ code: "invalid_login_credentials" }, "invalid_credentials"],
    [{ code: "invalid_grant" }, "invalid_credentials"],
    [{ code: "user_not_found" }, "invalid_credentials"],
    [{ code: "email_not_confirmed" }, "email_not_confirmed"],
    [{ code: "over_request_rate_limit" }, "rate_limited"],
    [{ code: "over_email_send_rate_limit" }, "rate_limited"],
    [{ code: "too_many_requests" }, "rate_limited"],
    [{ code: "rate_limit_exceeded" }, "rate_limited"],
    [{ code: "weak_password" }, "weak_password"],
    [{ code: "weak_password_length" }, "weak_password"],
    [{ code: "weak_password_characters" }, "weak_password"],
    [{ code: "weak_password_pwned" }, "weak_password"],
    [{ code: "email_address_invalid" }, "invalid_email"],
    [{ code: "validation_failed" }, "invalid_request"],
    [{ code: "signup_disabled" }, "signup_unavailable"],
    [{ code: "email_provider_disabled" }, "signup_unavailable"],
    [{ code: "provider_disabled" }, "signup_unavailable"],
    [{ code: "user_already_exists" }, "email_in_use_generic"],
    [{ code: "email_exists" }, "email_in_use_generic"],
    [{ code: "otp_expired" }, "link_invalid_or_expired"],
    [{ code: "token_expired" }, "link_invalid_or_expired"],
    [{ code: "invalid_token" }, "link_invalid_or_expired"],
    [{ code: "session_not_found" }, "session_expired"],
    [{ code: "refresh_token_not_found" }, "session_expired"],
    [{ code: "refresh_token_already_used" }, "session_expired"],
    [{ code: "bad_jwt" }, "session_expired"],
    [{ code: "no_authorization" }, "session_expired"],
    [{ code: "same_password" }, "same_password"],
  ];

  for (const [input, expectedCode] of cases) {
    const mapping = mapAuthError({
      ...input,
      message: "RAW upstream detail sb_secret_token password=abc token=xyz",
      status: 400,
    });
    assert.equal(mapping.code, expectedCode, JSON.stringify(input));
    assert.equal(mapping.message, AUTH_ERROR_MESSAGES[expectedCode]);
    assertSafeMessage(mapping.message);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
  }
});

test("mapAuthError handles error_code aliases and case normalization", () => {
  assert.equal(
    mapAuthError({ error_code: "  INVALID_CREDENTIALS  " }).code,
    "invalid_credentials"
  );
  assert.equal(
    mapAuthError({ code: "Weak_Password" }).code,
    "weak_password"
  );
});

test("mapAuthError does not reveal whether an email address exists", () => {
  const nonexistent = mapAuthError({
    code: "user_not_found",
    message: "User user@example.com not found",
    status: 400,
  });
  const badPassword = mapAuthError({
    code: "invalid_credentials",
    message: "Invalid login credentials",
    status: 400,
  });

  assert.deepEqual(nonexistent, badPassword);
  assert.equal(nonexistent.message, AUTH_ERROR_MESSAGES.invalid_credentials);
  assertSafeMessage(nonexistent.message);

  const alreadyExists = mapAuthError({
    code: "user_already_exists",
    message: "User user@example.com already exists",
    status: 422,
  });
  assert.equal(alreadyExists.code, "email_in_use_generic");
  assert.equal(alreadyExists.message, AUTH_ERROR_MESSAGES.email_in_use_generic);
  assert.equal(alreadyExists.message.toLowerCase().includes("exists"), false);
  assertSafeMessage(alreadyExists.message);
});

test("mapAuthError maps HTTP status fallbacks without exposing raw details", () => {
  const cases = [
    [429, "rate_limited"],
    [401, "invalid_credentials"],
    [403, "invalid_request"],
    [400, "invalid_request"],
    [422, "invalid_request"],
    [500, "network"],
    [503, "network"],
    [0, "network"],
  ];

  for (const [status, expectedCode] of cases) {
    const mapping = mapAuthError({
      status,
      message: "RAW internal failure token=abc user@example.com",
    });
    assert.equal(mapping.code, expectedCode, `status ${status}`);
    assertSafeMessage(mapping.message);
  }

  // A known code takes precedence over a generic status.
  assert.equal(
    mapAuthError({ code: "email_not_confirmed", status: 400 }).code,
    "email_not_confirmed"
  );
  assert.equal(
    mapAuthError({ code: "over_request_rate_limit", status: 400 }).code,
    "rate_limited"
  );
});

test("mapAuthError maps network and configuration failures safely", () => {
  const networkErrors = [
    new TypeError("fetch failed"),
    { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" },
    { message: "request to https://secret-project.supabase.co failed, ECONNREFUSED" },
    new Error("socket hang up"),
    new Error("Load failed"),
  ];

  for (const error of networkErrors) {
    const mapping = mapAuthError(error);
    assert.equal(mapping.code, "network");
    assert.equal(mapping.message, AUTH_ERROR_MESSAGES.network);
    assert.equal(mapping.message.includes("secret-project"), false);
    assertSafeMessage(mapping.message);
  }

  const configErrors = [
    new Error(
      "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local."
    ),
    { message: "Missing Supabase environment variables." },
  ];

  for (const error of configErrors) {
    const mapping = mapAuthError(error);
    assert.equal(mapping.code, "configuration");
    assert.equal(mapping.message, AUTH_ERROR_MESSAGES.configuration);
    assert.equal(mapping.message.includes("NEXT_PUBLIC"), false);
    assert.equal(mapping.message.includes(".env.local"), false);
    assertSafeMessage(mapping.message);
  }
});

test("mapAuthError never reflects unknown error content", () => {
  const unknownErrors = [
    null,
    undefined,
    "RAW user@example.com token=abc",
    new Error("SQL relation auth.users password=abc"),
    { code: "some_future_code", message: "RAW border control details", detail: "secret", hint: "secret" },
    { name: "AuthError", status: 418, message: "RAW teapot" },
    [],
  ];

  for (const error of unknownErrors) {
    const mapping = mapAuthError(error);
    assert.equal(mapping.code, "generic");
    assert.equal(mapping.message, AUTH_ERROR_MESSAGES.generic);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
    assertSafeMessage(mapping.message);
  }

  assert.equal(getSafeAuthErrorMessage("RAW secret"), AUTH_ERROR_MESSAGES.generic);
  assert.equal(
    getSafeAuthErrorMessage({ code: "weak_password" }),
    AUTH_ERROR_MESSAGES.weak_password
  );
});

test("all exported auth error messages are non-empty and safe", () => {
  for (const message of Object.values(AUTH_ERROR_MESSAGES)) {
    assertSafeMessage(message);
  }
  assert.equal(
    AUTH_ERROR_MESSAGES[mapAuthError({ code: "invalid_credentials" }).code],
    mapAuthError({ code: "invalid_credentials" }).message
  );
});

test("auth validation and error utilities stay pure and contain no credential access", () => {
  const sources = [
    readFileSync(new URL("../lib/auth/validation.ts", import.meta.url), "utf8"),
    readFileSync(new URL("../lib/auth/errors.ts", import.meta.url), "utf8"),
  ];

  for (const source of sources) {
    assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
    assert.equal(source.includes("service_role"), false);
    assert.equal(source.includes("process.env"), false);
    assert.equal(source.includes("@supabase/"), false);
    assert.equal(source.includes("createClient"), false);
    assert.equal(source.includes("console."), false);
  }
  assert.equal(
    sources[0].includes("password="),
    false,
    "validation source must not contain credential patterns"
  );
});

test("unsafe redirect destinations are never accepted as auth redirects", () => {
  const attempts = [
    "//evil.example",
    "https://evil.example",
    "\\\\evil.example",
    "/%5cevil.example",
    "/%2f%2fevil.example",
    "/account\r\nX-Injected: 1",
  ];
  for (const attempt of attempts) {
    assert.equal(sanitizeRedirectDestination(attempt), "/account");
  }
});
