import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { config, proxy } from "../proxy.ts";
import {
  createSessionUpdater,
  updateSession,
} from "../lib/supabase/proxy.ts";

const SUPABASE_URL = "https://project.supabase.test";
const PUBLISHABLE_KEY = "sb_publishable_test_key";

const CACHE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
};

function createProxyHarness({
  configValue = { url: SUPABASE_URL, publishableKey: PUBLISHABLE_KEY },
  configThrows = null,
  createClientThrows = null,
  getUserResult = { data: { user: null }, error: null },
  getUserThrows = null,
  refresh = null,
} = {}) {
  const calls = {
    createServerClient: 0,
    getUser: 0,
    getSession: 0,
    getAll: 0,
    setAll: 0,
  };
  const captured = {
    url: null,
    publishableKey: null,
    cookiesHandler: null,
    readCookies: null,
  };

  const updater = createSessionUpdater({
    getSupabaseConfig() {
      if (configThrows) throw configThrows;
      return configValue;
    },
    createServerClient(url, publishableKey, options) {
      calls.createServerClient += 1;
      captured.url = url;
      captured.publishableKey = publishableKey;
      captured.cookiesHandler = options?.cookies ?? null;
      if (createClientThrows) throw createClientThrows;

      return {
        auth: {
          async getUser() {
            calls.getUser += 1;
            if (getUserThrows) throw getUserThrows;

            const handler = options.cookies;
            calls.getAll += 1;
            captured.readCookies = handler.getAll();

            if (refresh) {
              const refreshes = Array.isArray(refresh) ? refresh : [refresh];
              for (const entry of refreshes) {
                calls.setAll += 1;
                handler.setAll(entry.cookies ?? [], entry.headers ?? {});
              }
            }

            return getUserResult;
          },
          async getSession() {
            calls.getSession += 1;
            throw new Error("getSession must never be called");
          },
        },
      };
    },
  });

  return { updateSession: updater, calls, captured };
}

function createRequest(path = "/products", cookie = "theme=dark") {
  return new NextRequest(`https://shopsphere.test${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

function responseCookies(response) {
  return new Map(
    response.cookies.getAll().map((cookie) => [cookie.name, cookie])
  );
}

function matchesMatcher(pathname) {
  const matchers = Array.isArray(config.matcher)
    ? config.matcher
    : [config.matcher];

  return matchers.some((matcher) =>
    new RegExp(`^${matcher}$`).test(pathname)
  );
}

test("updateSession uses public config, reads request cookies, and calls auth.getUser", async () => {
  const harness = createProxyHarness();
  const request = createRequest(
    "/products",
    "sb-access-token=old-access; sb-refresh-token=old-refresh; theme=dark"
  );

  const response = await harness.updateSession(request);

  assert.equal(harness.calls.createServerClient, 1);
  assert.equal(harness.calls.getUser, 1);
  assert.equal(harness.calls.getSession, 0);
  assert.equal(harness.calls.getAll, 1);
  assert.equal(harness.captured.url, SUPABASE_URL);
  assert.equal(harness.captured.publishableKey, PUBLISHABLE_KEY);
  assert.equal(typeof harness.captured.cookiesHandler.getAll, "function");
  assert.equal(typeof harness.captured.cookiesHandler.setAll, "function");
  assert.deepEqual(harness.captured.readCookies, [
    { name: "sb-access-token", value: "old-access" },
    { name: "sb-refresh-token", value: "old-refresh" },
    { name: "theme", value: "dark" },
  ]);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("set-cookie"), null);
});

test("setAll updates request cookies and writes refreshed cookies with options to the outgoing response", async () => {
  const accessOptions = {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 3600,
  };
  const refreshOptions = {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 2592000,
  };
  const clearOptions = {
    path: "/",
    maxAge: 0,
  };

  const harness = createProxyHarness({
    refresh: {
      cookies: [
        { name: "sb-access-token", value: "new-access", options: accessOptions },
        { name: "sb-refresh-token", value: "new-refresh", options: refreshOptions },
        { name: "sb-stale", value: "", options: clearOptions },
      ],
      headers: CACHE_HEADERS,
    },
  });
  const request = createRequest(
    "/products",
    "sb-access-token=old-access; sb-refresh-token=old-refresh; theme=dark"
  );

  const response = await harness.updateSession(request);

  assert.equal(harness.calls.setAll, 1);
  assert.equal(request.cookies.get("sb-access-token")?.value, "new-access");
  assert.equal(request.cookies.get("sb-refresh-token")?.value, "new-refresh");
  assert.equal(request.cookies.get("sb-stale")?.value, "");
  assert.equal(request.cookies.get("theme")?.value, "dark");

  const cookies = responseCookies(response);
  assert.equal(cookies.size, 3);

  const access = cookies.get("sb-access-token");
  assert.equal(access.value, "new-access");
  assert.equal(access.path, "/");
  assert.equal(access.httpOnly, true);
  assert.equal(access.secure, true);
  assert.equal(access.sameSite, "lax");
  assert.equal(access.maxAge, 3600);

  const refresh = cookies.get("sb-refresh-token");
  assert.equal(refresh.value, "new-refresh");
  assert.equal(refresh.path, "/");
  assert.equal(refresh.httpOnly, true);
  assert.equal(refresh.secure, true);
  assert.equal(refresh.sameSite, "lax");
  assert.equal(refresh.maxAge, 2592000);

  const stale = cookies.get("sb-stale");
  assert.equal(stale.value, "");
  assert.equal(stale.path, "/");
  assert.equal(stale.maxAge, 0);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("cache-control"), CACHE_HEADERS["Cache-Control"]);
  assert.equal(response.headers.get("expires"), CACHE_HEADERS.Expires);
  assert.equal(response.headers.get("pragma"), CACHE_HEADERS.Pragma);
});

test("multiple setAll calls preserve earlier refreshed cookies and headers", async () => {
  const harness = createProxyHarness({
    refresh: [
      {
        cookies: [
          {
            name: "sb-access-token",
            value: "first-access",
            options: { path: "/", httpOnly: true, sameSite: "lax" },
          },
        ],
        headers: CACHE_HEADERS,
      },
      {
        cookies: [
          {
            name: "sb-refresh-token",
            value: "second-refresh",
            options: { path: "/", httpOnly: true, sameSite: "strict", maxAge: 120 },
          },
        ],
        headers: {},
      },
    ],
  });
  const request = createRequest("/account", "sb-access-token=old");

  const response = await harness.updateSession(request);

  assert.equal(harness.calls.setAll, 2);
  assert.equal(request.cookies.get("sb-access-token")?.value, "first-access");
  assert.equal(request.cookies.get("sb-refresh-token")?.value, "second-refresh");

  const cookies = responseCookies(response);
  assert.equal(cookies.size, 2);
  assert.equal(cookies.get("sb-access-token").value, "first-access");
  assert.equal(cookies.get("sb-refresh-token").value, "second-refresh");
  assert.equal(cookies.get("sb-refresh-token").sameSite, "strict");
  assert.equal(cookies.get("sb-refresh-token").maxAge, 120);
  assert.equal(response.headers.get("cache-control"), CACHE_HEADERS["Cache-Control"]);
});

test("swallows raw auth errors and configuration failures without exposing details or redirecting", async () => {
  const scenarios = [
    {
      label: "getUser error result",
      options: {
        getUserResult: {
          data: { user: null },
          error: { code: "bad_jwt", message: "RAW sb_secret_token user@example.com" },
        },
      },
    },
    {
      label: "getUser rejection",
      options: {
        getUserThrows: new Error("RAW sb_secret_token password=abc"),
      },
    },
    {
      label: "createServerClient failure",
      options: {
        createClientThrows: new Error("RAW token=secret"),
      },
    },
    {
      label: "configuration failure",
      options: {
        configThrows: new Error("Missing Supabase environment variables. NEXT_PUBLIC_SUPABASE_URL"),
      },
    },
  ];

  for (const scenario of scenarios) {
    const harness = createProxyHarness(scenario.options);
    const request = createRequest("/products", "sb-access-token=old");
    const response = await harness.updateSession(request);

    assert.equal(response.status, 200, scenario.label);
    assert.equal(response.headers.get("location"), null, scenario.label);
    assert.equal(response.headers.get("set-cookie"), null, scenario.label);

    const setCookieHeader = response.headers.get("set-cookie") ?? "";
    const body = await response.text();
    for (const marker of [
      "sb_secret_token",
      "password=abc",
      "user@example.com",
      "RAW",
      "NEXT_PUBLIC_SUPABASE_URL",
      "token=secret",
    ]) {
      assert.equal(setCookieHeader.includes(marker), false, `${scenario.label}: ${marker}`);
      assert.equal(body.includes(marker), false, `${scenario.label}: ${marker}`);
    }
  }

  const noConfig = createProxyHarness({
    configThrows: new Error("Missing Supabase environment variables"),
  });
  await noConfig.updateSession(createRequest("/login"));
  assert.equal(noConfig.calls.createServerClient, 0);
});

test("default updateSession is exported and does not require live Supabase access to construct", () => {
  assert.equal(typeof updateSession, "function");
  assert.equal(typeof createSessionUpdater, "function");
  assert.equal(typeof proxy, "function");
});

test("root proxy delegates session refresh to updateSession and never redirects application routes", async () => {
  const envNames = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ];
  const previous = Object.fromEntries(
    envNames.map((name) => [name, process.env[name]])
  );

  // Ensure the default updater stops at configuration validation and never
  // performs a live Supabase request during this delegation test.
  for (const name of envNames) {
    delete process.env[name];
  }

  try {
    for (const pathname of [
      "/",
      "/products",
      "/products/123",
      "/login",
      "/signup",
      "/forgot-password",
      "/reset-password",
      "/auth/callback",
      "/account",
      "/cart",
      "/checkout",
    ]) {
      const request = new NextRequest(
        `https://shopsphere.test${pathname}`,
        { headers: { cookie: "sb-access-token=old" } }
      );
      const response = await proxy(request);

      assert.equal(response.status, 200, pathname);
      assert.equal(response.headers.get("location"), null, pathname);
      assert.equal(response.headers.get("set-cookie"), null, pathname);
    }
  } finally {
    for (const name of envNames) {
      if (previous[name] === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = previous[name];
      }
    }
  }
});

test("proxy matcher excludes internal, static, and metadata assets", () => {
  const excluded = [
    "/_next/static/chunks/app.js",
    "/_next/static/css/app.css",
    "/_next/static/media/font.woff2",
    "/_next/static/asset-without-extension",
    "/_next/image",
    "/_next/image/optimized.png",
    "/favicon.ico",
    "/images/hero.png",
    "/images/product.webp",
    "/images/logo.svg",
    "/images/banner.jpg",
    "/images/banner.jpeg",
    "/images/anim.gif",
    "/images/icon.ico",
    "/images/photo.avif",
    "/styles.css",
    "/script.js",
    "/script.js.map",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/fonts/inter.woff2",
    "/fonts/inter.woff",
    "/fonts/inter.ttf",
    "/fonts/inter.otf",
    "/fonts/inter.eot",
  ];

  for (const pathname of excluded) {
    assert.equal(matchesMatcher(pathname), false, pathname);
  }
});

test("proxy matcher includes application, auth, account, and API routes", () => {
  const included = [
    "/",
    "/products",
    "/products/123",
    "/cart",
    "/checkout",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth/callback",
    "/account",
    "/seller",
    "/seller/dashboard",
    "/admin",
    "/admin/sellers",
    "/api/auth/callback",
  ];

  for (const pathname of included) {
    assert.equal(matchesMatcher(pathname), true, pathname);
  }
});

test("proxy sources use only public client configuration and contain no service-role or redirect shortcuts", () => {
  const libSource = readFileSync(
    new URL("../lib/supabase/proxy.ts", import.meta.url),
    "utf8"
  );
  const rootSource = readFileSync(
    new URL("../proxy.ts", import.meta.url),
    "utf8"
  );

  for (const source of [libSource, rootSource]) {
    const forbidden = [
      "SUPABASE_SERVICE_ROLE_KEY",
      "service_role",
      "getSession(",
      "localStorage",
      "sessionStorage",
      "NextResponse.redirect",
      "console.",
    ];
    for (const token of forbidden) {
      assert.equal(
        source.includes(token),
        false,
        `proxy source must not contain ${token}`
      );
    }
  }

  assert.equal(libSource.includes("createServerClient"), true);
  assert.equal(libSource.includes("getSupabaseConfig"), true);
  assert.equal(libSource.includes("request.cookies.getAll()"), true);
  assert.equal(libSource.includes("request.cookies.set("), true);
  assert.equal(libSource.includes("NextResponse.next({ request })"), true);
  assert.equal(libSource.includes("response.cookies.set("), true);
  assert.equal(libSource.includes("supabase.auth.getUser()"), true);
  assert.equal(libSource.includes("process.env"), false);

  assert.equal(rootSource.includes("export async function proxy"), true);
  assert.equal(rootSource.includes("updateSession(request)"), true);
  assert.equal(rootSource.includes("matcher"), true);
  assert.equal(rootSource.includes("redirect("), false);
});
