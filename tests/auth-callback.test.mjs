import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { GET } from "../app/auth/callback/route.ts";

const ORIGIN = "https://shopsphere.test";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const CALLBACK_PATH = "/auth/callback";

const CACHE_HEADERS = {
  "cache-control": "private, no-cache, no-store, must-revalidate, max-age=0",
  expires: "0",
  pragma: "no-cache",
};

function createRequest(pathname, params = undefined) {
  const url = new URL(pathname, ORIGIN);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value);
      }
    }
  }
  return new NextRequest(url);
}

function createCallbackHarness(options = {}) {
  const calls = {
    createClient: 0,
    exchangeCodeForSession: [],
    verifyOtp: [],
    getSession: 0,
    getUser: 0,
  };
  const cookieJar = [];
  const session =
    options.session !== undefined
      ? options.session
      : {
          access_token: "secret-access-token",
          refresh_token: "secret-refresh-token",
          user: { id: USER_ID },
        };

  const client = {
    auth: {
      async exchangeCodeForSession(code) {
        calls.exchangeCodeForSession.push(code);
        if (options.exchangeGate) {
          await options.exchangeGate;
        }
        if (options.exchangeThrows) {
          throw options.exchangeThrows;
        }
        if (options.simulateCookieWrite) {
          // Mirrors the Supabase SSR cookie adapter writing the exchanged
          // session cookies before the exchange call resolves.
          cookieJar.push({
            name: "sb-project-auth-token",
            value: "opaque-session-cookie",
          });
        }
        return {
          data:
            options.data !== undefined
              ? options.data
              : {
                  user: { id: USER_ID, email: "buyer@example.com" },
                  session,
                },
          error: options.error ?? null,
        };
      },
      async verifyOtp(params) {
        calls.verifyOtp.push(params);
        if (options.verifyOtpGate) {
          await options.verifyOtpGate;
        }
        if (options.verifyOtpThrows) {
          throw options.verifyOtpThrows;
        }
        if (options.simulateVerifyCookieWrite) {
          cookieJar.push({
            name: "sb-project-auth-token",
            value: "opaque-session-cookie",
          });
        }
        const verifyOtpSession =
          options.verifyOtpSession !== undefined
            ? options.verifyOtpSession
            : session;
        return {
          data:
            options.verifyOtpData !== undefined
              ? options.verifyOtpData
              : {
                  user: { id: USER_ID, email: "buyer@example.com" },
                  session: verifyOtpSession,
                },
          error: options.verifyOtpError ?? null,
        };
      },
      async getSession() {
        calls.getSession += 1;
        throw new Error("getSession must never be called by callback route");
      },
      async getUser() {
        calls.getUser += 1;
        throw new Error("getUser must never be called by callback route");
      },
    },
  };

  async function invoke(request) {
    return GET(
      request,
      { params: Promise.resolve({}) },
      {
        async createClient() {
          calls.createClient += 1;
          if (options.createClientThrows) {
            throw options.createClientThrows;
          }
          return client;
        },
      }
    );
  }

  return { invoke, calls, cookieJar };
}

function assertSameOrigin(location, expectedPathnameAndSearch) {
  assert.equal(typeof location, "string");
  const url = new URL(location);
  assert.equal(url.origin, ORIGIN);
  assert.equal(`${url.pathname}${url.search}${url.hash}`, expectedPathnameAndSearch);
}

function assertNoSensitiveLeak(response, markers = []) {
  const values = [];
  for (const [key, value] of response.headers.entries()) {
    values.push(`${key}: ${value}`);
  }
  values.push(response.statusText ?? "");
  const serialized = values.join("\n");
  for (const marker of [
    "secret-access-token",
    "secret-refresh-token",
    "sb_secret_",
    "service_role",
    "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SUPABASE",
    "error_description",
    ...markers,
  ]) {
    assert.equal(
      serialized.includes(marker),
      false,
      `callback response must not contain ${marker}`
    );
  }
}

test("exchanges the PKCE authorization code and redirects email verification to /account", async () => {
  const harness = createCallbackHarness();
  const request = createRequest(CALLBACK_PATH, {
    code: "pkce-code-123",
    next: "/account",
  });

  const response = await harness.invoke(request);

  assert.equal(response.status, 307);
  assertSameOrigin(response.headers.get("location"), "/account");
  assert.deepEqual(harness.calls.exchangeCodeForSession, ["pkce-code-123"]);
  assert.equal(harness.calls.createClient, 1);
  assert.equal(harness.calls.getSession, 0);
  assert.equal(harness.calls.getUser, 0);
  for (const [name, value] of Object.entries(CACHE_HEADERS)) {
    assert.equal(response.headers.get(name), value);
  }
  assertNoSensitiveLeak(response, ["pkce-code-123"]);
});

test("email verification defaults to /account when next is missing", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, { code: "email-code" })
  );

  assert.equal(response.status, 307);
  assertSameOrigin(response.headers.get("location"), "/account");
  assert.deepEqual(harness.calls.exchangeCodeForSession, ["email-code"]);
});

test("preserves safe same-origin next paths with query and hash", async () => {
  const destinations = [
    "/account/orders?page=2",
    "/checkout#payment",
    "/products/123?ref=email",
  ];

  for (const destination of destinations) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        code: "safe-next-code",
        next: destination,
      })
    );

    assertSameOrigin(response.headers.get("location"), destination);
    assert.equal(harness.calls.exchangeCodeForSession.length, 1);
  }
});

test("password recovery callback redirects to /reset-password after session exchange", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      code: "recovery-code-abc",
      next: "/reset-password",
    })
  );

  assert.equal(response.status, 307);
  assertSameOrigin(response.headers.get("location"), "/reset-password");
  assert.deepEqual(harness.calls.exchangeCodeForSession, ["recovery-code-abc"]);
  assertNoSensitiveLeak(response, ["recovery-code-abc"]);
});

test("recovery type always lands on the local reset-password route and blocks external next", async () => {
  const attempts = [
    "https://evil.example/reset",
    "//evil.example/reset",
    "/account",
    "/%5cevil.example",
  ];

  for (const next of attempts) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        code: "recovery-code",
        type: "recovery",
        next,
      })
    );

    assertSameOrigin(response.headers.get("location"), "/reset-password");
    assert.equal(response.headers.get("location").includes("evil.example"), false);
    assert.deepEqual(harness.calls.exchangeCodeForSession, ["recovery-code"]);
  }
});

test("recovery-style next path with query is normalized to /reset-password", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      code: "recovery-code",
      next: "/reset-password?source=email",
    })
  );

  assertSameOrigin(response.headers.get("location"), "/reset-password");
});

test("missing or whitespace-only code redirects safely without calling Supabase", async () => {
  for (const request of [
    createRequest(CALLBACK_PATH),
    createRequest(CALLBACK_PATH, { next: "/account" }),
    createRequest(CALLBACK_PATH, { code: "   " }),
  ]) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(request);

    assert.equal(response.status, 307);
    assertSameOrigin(
      response.headers.get("location"),
      "/login?error=link_invalid_or_expired"
    );
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response);
  }
});

test("invalid code exchange failure maps to a safe invalid-link redirect", async () => {
  const harness = createCallbackHarness({
    error: {
      code: "invalid_grant",
      message: "RAW invalid authorization code pkce-code-secret",
      status: 400,
    },
  });
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, { code: "pkce-code-secret" })
  );

  assertSameOrigin(
    response.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assert.equal(response.status, 307);
  assertNoSensitiveLeak(response, ["pkce-code-secret", "RAW invalid"]);
});

test("expired provider authentication links redirect safely without leaking provider details", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      error: "access_denied",
      error_code: "otp_expired",
      error_description: "RAW expired token=secret-link-token user@example.com",
    })
  );

  assertSameOrigin(
    response.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assert.equal(harness.calls.createClient, 0);
  assertNoSensitiveLeak(response, [
    "secret-link-token",
    "user@example.com",
    "access_denied",
    "otp_expired",
  ]);
});

test("expired exchange errors and missing sessions never redirect as authenticated", async () => {
  const expiredHarness = createCallbackHarness({
    error: {
      code: "otp_expired",
      message: "RAW expired exchange token",
      status: 400,
    },
  });
  const expiredResponse = await expiredHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "expired-code", next: "/account" })
  );
  assertSameOrigin(
    expiredResponse.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );

  const noSessionHarness = createCallbackHarness({
    data: {
      user: { id: USER_ID },
      session: null,
    },
    error: null,
  });
  const noSessionResponse = await noSessionHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "no-session-code", next: "/account" })
  );
  assertSameOrigin(
    noSessionResponse.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assertNoSensitiveLeak(expiredResponse, ["expired-code"]);
  assertNoSensitiveLeak(noSessionResponse, ["no-session-code"]);
});

test("exchange and client failures map to fixed safe error codes", async () => {
  const networkHarness = createCallbackHarness({
    exchangeThrows: new TypeError("fetch failed https://secret.supabase.co"),
  });
  const networkResponse = await networkHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "network-code" })
  );
  assertSameOrigin(
    networkResponse.headers.get("location"),
    "/login?error=network"
  );
  assertNoSensitiveLeak(networkResponse, ["network-code", "supabase.co"]);

  const rateLimitHarness = createCallbackHarness({
    error: {
      code: "over_request_rate_limit",
      message: "RAW rate limit",
      status: 429,
    },
  });
  const rateLimitResponse = await rateLimitHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "rate-code" })
  );
  assertSameOrigin(
    rateLimitResponse.headers.get("location"),
    "/login?error=rate_limited"
  );

  const configurationHarness = createCallbackHarness({
    createClientThrows: new Error(
      "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local."
    ),
  });
  const configurationResponse = await configurationHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "config-code" })
  );
  assertSameOrigin(
    configurationResponse.headers.get("location"),
    "/login?error=configuration"
  );
  assertNoSensitiveLeak(configurationResponse, [
    "config-code",
    "NEXT_PUBLIC",
    ".env.local",
  ]);

  const unexpectedHarness = createCallbackHarness({
    exchangeThrows: new Error(
      "RAW unexpected sb_secret_token password=abc service_role"
    ),
  });
  const unexpectedResponse = await unexpectedHarness.invoke(
    createRequest(CALLBACK_PATH, { code: "unexpected-code" })
  );
  assertSameOrigin(
    unexpectedResponse.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assertNoSensitiveLeak(unexpectedResponse, ["unexpected-code", "password=abc"]);
});

test("unknown provider error code is mapped without reflection", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      error_code: "some_future_provider_code",
      error_description: "RAW <script>alert(1)</script>",
    })
  );

  assertSameOrigin(
    response.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assertNoSensitiveLeak(response, [
    "some_future_provider_code",
    "script",
  ]);
});

test("unsafe next destinations fall back to /account and never redirect externally", async () => {
  const unsafeDestinations = [
    "https://evil.example",
    "http://evil.example/account",
    "//evil.example",
    "///evil.example",
    "\\\\evil.example",
    "/\\evil.example",
    "/%5cevil.example",
    "/%2f%2fevil.example",
    "/%E0%A4%A",
    "/account\r\nX-Injected: 1",
    "javascript:alert(1)",
    "account",
    "",
    `/${"a".repeat(2049)}`,
  ];

  for (const next of unsafeDestinations) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        code: "safe-code",
        next,
      })
    );

    const location = response.headers.get("location");
    assertSameOrigin(location, "/account");
    assert.equal(location.includes("evil.example"), false);
    assert.equal(location.includes("javascript:"), false);
    assert.equal(response.headers.get("x-injected"), null);
    assertNoSensitiveLeak(response, ["safe-code"]);
  }
});

test("waits for session exchange and cookie writes before issuing redirect", async () => {
  let releaseExchange;
  const exchangeGate = new Promise((resolve) => {
    releaseExchange = resolve;
  });
  const harness = createCallbackHarness({
    exchangeGate,
    simulateCookieWrite: true,
  });

  let settled = false;
  const pending = harness
    .invoke(
      createRequest(CALLBACK_PATH, {
        code: "delayed-code",
        next: "/account",
      })
    )
    .then((response) => {
      settled = true;
      return response;
    });

  await Promise.resolve();
  await Promise.resolve();

  assert.equal(settled, false, "redirect must wait for code exchange");
  assert.deepEqual(harness.calls.exchangeCodeForSession, ["delayed-code"]);
  assert.equal(harness.cookieJar.length, 0);

  releaseExchange();
  const response = await pending;

  assert.equal(settled, true);
  assert.equal(harness.cookieJar.length, 1);
  assert.equal(harness.cookieJar[0].name, "sb-project-auth-token");
  assertSameOrigin(response.headers.get("location"), "/account");
});

test("verifies token_hash email confirmation and redirects to the sanitized next path", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      token_hash: "token-hash-secret-email",
      type: "email",
      next: "/account/orders?page=2",
    })
  );

  assert.equal(response.status, 307);
  assertSameOrigin(response.headers.get("location"), "/account/orders?page=2");
  assert.deepEqual(harness.calls.verifyOtp, [
    { token_hash: "token-hash-secret-email", type: "email" },
  ]);
  assert.equal(harness.calls.exchangeCodeForSession.length, 0);
  assert.equal(harness.calls.createClient, 1);
  assert.equal(harness.calls.getSession, 0);
  assert.equal(harness.calls.getUser, 0);
  for (const [name, value] of Object.entries(CACHE_HEADERS)) {
    assert.equal(response.headers.get(name), value);
  }
  assertNoSensitiveLeak(response, ["token-hash-secret-email"]);
});

test("accepts every allowlisted Supabase EmailOtpType for token_hash verification", async () => {
  for (const type of ["signup", "invite", "magiclink", "email_change", "email"]) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        token_hash: `token-hash-${type}`,
        type,
        next: "/account",
      })
    );

    assert.equal(response.status, 307);
    assertSameOrigin(response.headers.get("location"), "/account");
    assert.deepEqual(harness.calls.verifyOtp, [
      { token_hash: `token-hash-${type}`, type },
    ]);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response, [`token-hash-${type}`]);
  }
});

test("successful token_hash recovery always redirects to the fixed local reset-password route", async () => {
  const attempts = [
    undefined,
    "/account",
    "/products/123?ref=email",
    "https://evil.example/reset",
    "//evil.example/reset",
    "/%5cevil.example",
    "/reset-password?source=email",
  ];

  for (const next of attempts) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        token_hash: "token-hash-recovery-secret",
        type: "recovery",
        next,
      })
    );

    assert.equal(response.status, 307);
    assertSameOrigin(response.headers.get("location"), "/reset-password");
    assert.equal(response.headers.get("location").includes("evil.example"), false);
    assert.deepEqual(harness.calls.verifyOtp, [
      { token_hash: "token-hash-recovery-secret", type: "recovery" },
    ]);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response, ["token-hash-recovery-secret"]);
  }
});

test("token_hash with missing or unsupported OTP type returns a fixed safe error", async () => {
  const attempts = [
    { token_hash: "token-hash-type-secret" },
    { token_hash: "token-hash-type-secret", type: "" },
    { token_hash: "token-hash-type-secret", type: "   " },
    { token_hash: "token-hash-type-secret", type: "sms" },
    { token_hash: "token-hash-type-secret", type: "phone_change" },
    { token_hash: "token-hash-type-secret", type: "totp" },
    { token_hash: "token-hash-type-secret", type: "magic_link" },
  ];

  for (const params of attempts) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(createRequest(CALLBACK_PATH, params));

    assert.equal(response.status, 307);
    assertSameOrigin(
      response.headers.get("location"),
      "/login?error=link_invalid_or_expired"
    );
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.verifyOtp.length, 0);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response, [
      "token-hash-type-secret",
      "phone_change",
      "totp",
      "magic_link",
    ]);
  }
});

test("missing or blank token_hash redirects safely without calling Supabase", async () => {
  const attempts = [
    { type: "email" },
    { token_hash: "", type: "email" },
    { token_hash: "   ", type: "recovery" },
  ];

  for (const params of attempts) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(createRequest(CALLBACK_PATH, params));

    assert.equal(response.status, 307);
    assertSameOrigin(
      response.headers.get("location"),
      "/login?error=link_invalid_or_expired"
    );
    assert.equal(harness.calls.createClient, 0);
    assert.equal(harness.calls.verifyOtp.length, 0);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response);
  }
});

test("expired or invalid token_hash OTP redirects safely without leaking provider details", async () => {
  for (const code of ["otp_expired", "invalid_token"]) {
    const harness = createCallbackHarness({
      verifyOtpError: {
        code,
        message:
          "RAW verification failed token_hash=token-hash-expired-secret user@example.com",
        status: 400,
      },
    });
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        token_hash: "token-hash-expired-secret",
        type: "email",
        next: "/account",
      })
    );

    assert.equal(response.status, 307);
    assertSameOrigin(
      response.headers.get("location"),
      "/login?error=link_invalid_or_expired"
    );
    assert.equal(harness.calls.verifyOtp.length, 1);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response, [
      "token-hash-expired-secret",
      "RAW verification failed",
      "user@example.com",
      code,
    ]);
  }
});

test("token_hash verification without a returned session never redirects as authenticated", async () => {
  const attempts = [
    {
      verifyOtpData: {
        user: { id: USER_ID },
        session: null,
      },
      verifyOtpError: null,
    },
    {
      verifyOtpData: null,
      verifyOtpError: null,
    },
  ];

  for (const options of attempts) {
    const harness = createCallbackHarness(options);
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        token_hash: "token-hash-no-session",
        type: "email",
        next: "/account",
      })
    );

    assert.equal(response.status, 307);
    assertSameOrigin(
      response.headers.get("location"),
      "/login?error=link_invalid_or_expired"
    );
    assert.equal(harness.calls.verifyOtp.length, 1);
    assert.equal(harness.calls.exchangeCodeForSession.length, 0);
    assertNoSensitiveLeak(response, ["token-hash-no-session"]);
  }
});

test("token_hash verification rejects unsafe next destinations and falls back to /account", async () => {
  const unsafeDestinations = [
    "https://evil.example",
    "http://evil.example/account",
    "//evil.example",
    "///evil.example",
    "\\\\evil.example",
    "/\\evil.example",
    "/%5cevil.example",
    "/%2f%2fevil.example",
    "/account\r\nX-Injected: 1",
    "javascript:alert(1)",
    "account",
    "",
    `/${"a".repeat(2049)}`,
  ];

  for (const next of unsafeDestinations) {
    const harness = createCallbackHarness();
    const response = await harness.invoke(
      createRequest(CALLBACK_PATH, {
        token_hash: "token-hash-unsafe-next",
        type: "email",
        next,
      })
    );

    const location = response.headers.get("location");
    assertSameOrigin(location, "/account");
    assert.equal(location.includes("evil.example"), false);
    assert.equal(location.includes("javascript:"), false);
    assert.equal(response.headers.get("x-injected"), null);
    assert.equal(harness.calls.verifyOtp.length, 1);
    assertNoSensitiveLeak(response, ["token-hash-unsafe-next"]);
  }
});

test("token_hash takes precedence when both code and token_hash are supplied", async () => {
  const harness = createCallbackHarness();
  const response = await harness.invoke(
    createRequest(CALLBACK_PATH, {
      code: "pkce-code-should-not-run",
      token_hash: "token-hash-both-secret",
      type: "email",
      next: "/checkout",
    })
  );

  assert.equal(response.status, 307);
  assertSameOrigin(response.headers.get("location"), "/checkout");
  assert.deepEqual(harness.calls.verifyOtp, [
    { token_hash: "token-hash-both-secret", type: "email" },
  ]);
  assert.equal(harness.calls.exchangeCodeForSession.length, 0);
  assertNoSensitiveLeak(response, [
    "pkce-code-should-not-run",
    "token-hash-both-secret",
  ]);

  // Invalid token_hash input must not silently fall back to the code flow.
  const invalidTypeHarness = createCallbackHarness();
  const invalidTypeResponse = await invalidTypeHarness.invoke(
    createRequest(CALLBACK_PATH, {
      code: "pkce-code-should-not-run",
      token_hash: "token-hash-both-secret",
      type: "sms",
    })
  );

  assertSameOrigin(
    invalidTypeResponse.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assert.equal(invalidTypeHarness.calls.createClient, 0);
  assert.equal(invalidTypeHarness.calls.verifyOtp.length, 0);
  assert.equal(invalidTypeHarness.calls.exchangeCodeForSession.length, 0);
  assertNoSensitiveLeak(invalidTypeResponse, [
    "pkce-code-should-not-run",
    "token-hash-both-secret",
  ]);
});

test("token_hash and PKCE flows never expose codes, tokens, or provider details", async () => {
  const tokenHarness = createCallbackHarness();
  const tokenResponse = await tokenHarness.invoke(
    createRequest(CALLBACK_PATH, {
      token_hash: "token-hash-no-leak",
      type: "email",
      next: "/account",
    })
  );
  assertNoSensitiveLeak(tokenResponse, ["token-hash-no-leak"]);

  const codeHarness = createCallbackHarness();
  const codeResponse = await codeHarness.invoke(
    createRequest(CALLBACK_PATH, {
      code: "pkce-code-no-leak",
      next: "/account",
    })
  );
  assertNoSensitiveLeak(codeResponse, ["pkce-code-no-leak"]);

  const errorHarness = createCallbackHarness({
    verifyOtpThrows: new Error(
      "RAW provider detail token_hash=token-hash-thrown-secret password=abc"
    ),
  });
  const errorResponse = await errorHarness.invoke(
    createRequest(CALLBACK_PATH, {
      token_hash: "token-hash-thrown-secret",
      type: "email",
    })
  );
  assertSameOrigin(
    errorResponse.headers.get("location"),
    "/login?error=link_invalid_or_expired"
  );
  assertNoSensitiveLeak(errorResponse, [
    "token-hash-thrown-secret",
    "RAW provider detail",
    "password=abc",
  ]);
});

test("callback route source uses existing server client, sanitizer, and safe error mapping", () => {
  const source = readFileSync(
    new URL("../app/auth/callback/route.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../../../lib/supabase/server"), true);
  assert.equal(source.includes("../../../lib/auth/validation"), true);
  assert.equal(source.includes("../../../lib/auth/errors"), true);
  assert.equal(source.includes("sanitizeRedirectDestination"), true);
  assert.equal(source.includes("mapAuthError"), true);
  assert.equal(source.includes("exchangeCodeForSession"), true);
  assert.equal(source.includes("verifyOtp"), true);
  assert.equal(source.includes("token_hash"), true);
  assert.equal(source.includes("SUPPORTED_EMAIL_OTP_TYPES"), true);
  assert.equal(source.includes("data?.session"), true);
  assert.equal(source.includes("NextResponse.redirect"), true);
  assert.equal(source.includes("export async function GET"), true);

  const forbidden = [
    "@supabase/",
    "SUPABASE_SERVICE_ROLE_KEY",
    "service_role",
    "getSession(",
    "localStorage",
    "sessionStorage",
    "createBrowserClient",
    "console.",
    "process.env",
    "error_description",
    "user_metadata",
  ];
  for (const token of forbidden) {
    assert.equal(
      source.includes(token),
      false,
      `callback source must not contain ${token}`
    );
  }
});
