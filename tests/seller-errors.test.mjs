import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  SELLER_ERROR_MESSAGES,
  getSafeSellerErrorMessage,
  mapSellerError,
} from "../lib/seller/errors.ts";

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
  "seller_profiles",
  "gstin_uidx",
  "postgres",
  "constraint",
  "relation",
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

test("mapSellerError maps aliases and SQLSTATE codes to fixed safe messages", () => {
  const cases = [
    [{ code: "duplicate_gstin" }, "duplicate_gstin"],
    [{ code: "gstin_already_exists" }, "duplicate_gstin"],
    [{ code: "gstin_taken" }, "duplicate_gstin"],
    [{ code: "42501" }, "forbidden"],
    [{ code: "insufficient_privilege" }, "forbidden"],
    [{ code: "permission_denied" }, "forbidden"],
    [{ code: "forbidden" }, "forbidden"],
    [{ code: "rls_denied" }, "forbidden"],
    [{ code: "row_level_security_violation" }, "forbidden"],
    [{ code: "PGRST301" }, "forbidden"],
    [{ code: "pgrst302" }, "forbidden"],
    [{ code: "23502" }, "invalid_input"],
    [{ code: "23503" }, "invalid_input"],
    [{ code: "23514" }, "invalid_input"],
    [{ code: "22P02" }, "invalid_input"],
    [{ code: "22001" }, "invalid_input"],
    [{ code: "22003" }, "invalid_input"],
    [{ code: "invalid_input" }, "invalid_input"],
    [{ code: "validation_failed" }, "invalid_input"],
    [{ code: "PGRST116" }, "seller_not_found"],
    [{ code: "seller_not_found" }, "seller_not_found"],
    [{ code: "application_not_found" }, "seller_not_found"],
    [{ code: "not_found" }, "seller_not_found"],
    [{ code: "network" }, "network"],
    [{ code: "configuration" }, "configuration"],
  ];

  for (const [input, expectedCode] of cases) {
    const mapping = mapSellerError({
      ...input,
      message: "RAW upstream detail sb_secret_token password=abc token=xyz",
      details: "RAW detail user@example.com",
      hint: "RAW hint service_role",
      status: 400,
    });
    assert.equal(mapping.code, expectedCode, JSON.stringify(input));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES[expectedCode]);
    assertSafeMessage(mapping.message);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
  }
});

test("mapSellerError normalizes error_code aliases, case, and surrounding whitespace", () => {
  assert.equal(
    mapSellerError({ error_code: "  DUPLICATE_GSTIN  " }).code,
    "duplicate_gstin"
  );
  assert.equal(mapSellerError({ code: " 42501 " }).code, "forbidden");
  assert.equal(
    mapSellerError({ code: "Permission_Denied" }).code,
    "forbidden"
  );
  assert.equal(
    mapSellerError({ code: "PGRST116" }).code,
    "seller_not_found"
  );
});

test("mapSellerError maps GSTIN unique violations without exposing index or key details", () => {
  const gstinErrors = [
    {
      code: "23505",
      message:
        'duplicate key value violates unique constraint "seller_profiles_gstin_uidx"',
      details: "Key (upper(gstin))=(27AAPFU0939F1ZV) already exists.",
      status: 409,
    },
    {
      code: "23505",
      message: "duplicate key value violates unique constraint",
      constraint: "seller_profiles_gstin_uidx",
      status: 409,
    },
    {
      code: "23505",
      message: "duplicate key value",
      index: "seller_profiles_gstin_uidx",
      status: 409,
    },
    {
      code: "23505",
      message: "duplicate key value violates unique constraint",
      details: "GSTIN value is already present",
    },
    {
      code: "unique_violation",
      message: "duplicate key value violates unique constraint seller_profiles_gstin_uidx",
    },
  ];

  for (const error of gstinErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "duplicate_gstin");
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.duplicate_gstin);
    assert.equal(mapping.message.includes("27AAPFU0939F1ZV"), false);
    assertSafeMessage(mapping.message);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
  }
});

test("mapSellerError keeps non-GSTIN unique violations generic", () => {
  const otherUniqueErrors = [
    {
      code: "23505",
      message:
        'duplicate key value violates unique constraint "seller_profiles_pkey"',
      details: "Key (id)=(11111111-1111-4111-8111-111111111111) already exists.",
      status: 409,
    },
    {
      code: "23505",
      message: 'duplicate key value violates unique constraint "products_slug_key"',
    },
    {
      code: "unique_violation",
      message: "duplicate key value violates unique constraint",
    },
  ];

  for (const error of otherUniqueErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "generic", JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.generic);
    assert.equal(mapping.message.includes("11111111"), false);
    assertSafeMessage(mapping.message);
  }
});

test("mapSellerError maps permission and RLS failures safely", () => {
  const permissionErrors = [
    {
      code: "42501",
      message:
        'new row violates row-level security policy for table "seller_profiles"',
      status: 403,
    },
    {
      code: "42501",
      message: "Only administrators can change seller approval status",
      details: "RAW detail",
      status: 400,
    },
    { status: 401, message: "RAW JWT expired token=abc" },
    { status: 403, message: "RAW forbidden user@example.com" },
    { status: "403", message: "RAW forbidden" },
    { name: "AuthError", code: "PGRST301", message: "JWT expired" },
  ];

  for (const error of permissionErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "forbidden", JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.forbidden);
    assertSafeMessage(mapping.message);
    assert.equal(mapping.message.includes("seller_profiles"), false);
    assert.equal(mapping.message.includes("Only administrators"), false);
  }
});

test("mapSellerError maps validation, missing application, and HTTP fallbacks safely", () => {
  const cases = [
    [
      {
        code: "23514",
        message: 'new row for relation "seller_profiles" violates check constraint "seller_profiles_business_name_check"',
        status: 400,
      },
      "invalid_input",
    ],
    [{ code: "23502", message: "null value violates not-null constraint" }, "invalid_input"],
    [{ code: "22P02", message: "invalid input syntax for type uuid" }, "invalid_input"],
    [{ code: "22001", message: "value too long for type character varying" }, "invalid_input"],
    [{ status: 400, message: "RAW bad request token=abc" }, "invalid_input"],
    [{ status: 409, message: "RAW conflict" }, "invalid_input"],
    [{ status: 422, message: "RAW unprocessable user@example.com" }, "invalid_input"],
    [{ status: "422", message: "RAW unprocessable" }, "invalid_input"],
    [{ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }, "seller_not_found"],
    [{ status: 404, message: "RAW not found seller_profiles" }, "seller_not_found"],
  ];

  for (const [error, expectedCode] of cases) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, expectedCode, JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES[expectedCode]);
    assertSafeMessage(mapping.message);
    assert.equal(mapping.message.includes("seller_profiles"), false);
    assert.equal(mapping.message.includes("RAW"), false);
  }

  // A known code takes precedence over a generic status.
  assert.equal(
    mapSellerError({ code: "PGRST116", status: 400 }).code,
    "seller_not_found"
  );
  assert.equal(
    mapSellerError({ code: "42501", status: 400 }).code,
    "forbidden"
  );
});

test("mapSellerError maps network failures safely", () => {
  const networkErrors = [
    new TypeError("fetch failed"),
    { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" },
    { name: "FetchTypeError", message: "Load failed" },
    {
      message:
        "request to https://secret-project.supabase.co failed, ECONNREFUSED",
    },
    { message: "socket hang up" },
    { message: "getaddrinfo ENOTFOUND secret-project.supabase.co" },
    { message: "connect ETIMEDOUT" },
    { message: "read ECONNRESET token=abc" },
    { status: 0, message: "RAW offline" },
    { status: 408, message: "RAW timeout" },
    { status: 500, message: "RAW internal failure token=abc user@example.com" },
    { status: 503, message: "RAW unavailable" },
    { status: "502", message: "RAW bad gateway" },
  ];

  for (const error of networkErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "network", JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.network);
    assert.equal(mapping.message.includes("secret-project"), false);
    assertSafeMessage(mapping.message);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
  }
});

test("mapSellerError maps configuration failures safely", () => {
  const configurationErrors = [
    new Error(
      "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local."
    ),
    { message: "Missing Supabase environment variables." },
    { message: "Supabase environment variables are not configured" },
    "Missing Supabase environment variables",
  ];

  for (const error of configurationErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "configuration", JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.configuration);
    assert.equal(mapping.message.includes("NEXT_PUBLIC"), false);
    assert.equal(mapping.message.includes(".env.local"), false);
    assertSafeMessage(mapping.message);
  }
});

test("mapSellerError never reflects unknown error content", () => {
  const unknownErrors = [
    null,
    undefined,
    "RAW user@example.com token=abc",
    "RAW seller_profiles row-level security",
    new Error("SQL relation seller_profiles password=abc"),
    new Error("secret"),
    {
      code: "some_future_code",
      message: "RAW border control details",
      detail: "secret",
      hint: "secret",
      status: 418,
    },
    { name: "AuthError", status: 429, message: "RAW teapot" },
    { name: "AuthError", status: 204, message: "RAW no content" },
    [],
    ["code", "42501"],
    {},
    42,
  ];

  for (const error of unknownErrors) {
    const mapping = mapSellerError(error);
    assert.equal(mapping.code, "generic", JSON.stringify(error));
    assert.equal(mapping.message, SELLER_ERROR_MESSAGES.generic);
    assert.deepEqual(Object.keys(mapping).sort(), ["code", "message"]);
    assertSafeMessage(mapping.message);
    assert.equal(mapping.message.includes("RAW"), false);
  }

  assert.equal(
    getSafeSellerErrorMessage("RAW secret token=abc"),
    SELLER_ERROR_MESSAGES.generic
  );
  assert.equal(
    getSafeSellerErrorMessage({
      code: "23505",
      message: "duplicate key value violates unique constraint seller_profiles_gstin_uidx",
    }),
    SELLER_ERROR_MESSAGES.duplicate_gstin
  );
  assert.equal(
    getSafeSellerErrorMessage({ code: "42501" }),
    SELLER_ERROR_MESSAGES.forbidden
  );
});

test("all exported seller error messages are non-empty, fixed, and safe", () => {
  const codes = [
    "duplicate_gstin",
    "forbidden",
    "invalid_input",
    "seller_not_found",
    "network",
    "configuration",
    "generic",
  ];
  assert.deepEqual(Object.keys(SELLER_ERROR_MESSAGES).sort(), [...codes].sort());

  for (const code of codes) {
    const message = SELLER_ERROR_MESSAGES[code];
    assertSafeMessage(message);
    assert.equal(mapSellerError({ code }).code, code);
    assert.equal(mapSellerError({ code }).message, message);
  }
  assert.equal(
    SELLER_ERROR_MESSAGES[mapSellerError({ code: "invalid_input" }).code],
    mapSellerError({ code: "invalid_input" }).message
  );
});

test("seller validation and error utilities stay pure and contain no credential or database access", () => {
  const sources = [
    readFileSync(new URL("../lib/seller/validation.ts", import.meta.url), "utf8"),
    readFileSync(new URL("../lib/seller/errors.ts", import.meta.url), "utf8"),
  ];

  for (const source of sources) {
    assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
    assert.equal(source.includes("service_role"), false);
    assert.equal(source.includes("process.env"), false);
    assert.equal(source.includes("@supabase/"), false);
    assert.equal(source.includes("createClient"), false);
    assert.equal(source.includes("console."), false);
    assert.equal(source.includes("from \"next"), false);
    assert.equal(source.includes("next/server"), false);
    assert.equal(source.includes("next/navigation"), false);
    assert.equal(source.includes("next/headers"), false);
    assert.equal(source.includes("fetch("), false);
  }

  // Validation rejects raw database/identity fields and only imports pure helpers.
  assert.equal(sources[0].includes("sql"), false);
  assert.equal(sources[0].includes("supabase"), false);
  assert.equal(sources[0].includes("from \"../auth/validation\""), true);

  // Error mapping stays independent of database access or raw error reflection.
  assert.equal(sources[1].includes(".stack"), false);
  assert.equal(sources[1].includes("throw "), false);
});
