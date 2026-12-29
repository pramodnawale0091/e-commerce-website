import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  USER_ROLES,
  createAuthDal,
  getCurrentProfile,
  getCurrentUser,
  requireRole,
  requireUser,
} from "../lib/auth/dal.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

class RedirectSignal extends Error {
  constructor(url) {
    super(`redirect:${url}`);
    this.name = "RedirectSignal";
    this.url = url;
  }
}

class NotFoundSignal extends Error {
  constructor() {
    super("not-found");
    this.name = "NotFoundSignal";
  }
}

function createMockClient({
  user = null,
  userError = null,
  userThrows = null,
  profile = null,
  profileError = null,
  profileThrows = null,
  fromThrows = null,
} = {}) {
  const calls = {
    getUser: 0,
    getSession: 0,
    from: [],
    select: [],
    eq: [],
    maybeSingle: 0,
  };

  const client = {
    auth: {
      async getUser() {
        calls.getUser += 1;
        if (userThrows) throw userThrows;
        return { data: { user }, error: userError };
      },
      async getSession() {
        calls.getSession += 1;
        throw new Error("getSession must never be called");
      },
    },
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
                  if (profileThrows) throw profileThrows;
                  return { data: profile, error: profileError };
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
  const mock = createMockClient(options);
  const nav = { redirects: [], notFoundCount: 0 };

  const dal = createAuthDal({
    async createClient() {
      if (options.clientThrows) {
        throw options.clientThrows;
      }
      return mock.client;
    },
    redirect(url) {
      nav.redirects.push(url);
      throw new RedirectSignal(url);
    },
    notFound() {
      nav.notFoundCount += 1;
      throw new NotFoundSignal();
    },
  });

  return { dal, calls: mock.calls, nav };
}

function validUser(overrides = {}) {
  return {
    id: USER_ID,
    email: "buyer@example.com",
    ...overrides,
  };
}

function validProfile(role = "customer", overrides = {}) {
  return {
    id: USER_ID,
    full_name: "Ada Lovelace",
    role,
    ...overrides,
  };
}

test("exports the required DAL functions and distinct roles", () => {
  assert.deepEqual(USER_ROLES, ["customer", "seller", "admin"]);
  assert.equal(typeof getCurrentUser, "function");
  assert.equal(typeof getCurrentProfile, "function");
  assert.equal(typeof requireUser, "function");
  assert.equal(typeof requireRole, "function");
  assert.equal(typeof createAuthDal, "function");
});

test("getCurrentUser verifies with auth.getUser and returns only id and email", async () => {
  const { dal, calls } = createHarness({
    user: {
      id: USER_ID,
      email: "  buyer@example.com  ",
      user_metadata: { role: "admin", full_name: "Fake Admin" },
      app_metadata: { provider: "email" },
      access_token: "secret-access-token",
      refresh_token: "secret-refresh-token",
    },
  });

  const user = await dal.getCurrentUser();

  assert.deepEqual(user, { id: USER_ID, email: "buyer@example.com" });
  assert.deepEqual(Object.keys(user), ["id", "email"]);
  assert.equal("role" in user, false);
  assert.equal(calls.getUser, 1);
  assert.equal(calls.getSession, 0);
  assert.equal(calls.from.length, 0);
});

test("getCurrentUser returns null when unauthenticated or email is absent", async () => {
  const unauthenticated = createHarness();
  assert.equal(await unauthenticated.dal.getCurrentUser(), null);
  assert.equal(unauthenticated.calls.getUser, 1);
  assert.equal(unauthenticated.calls.getSession, 0);

  const noEmail = createHarness({ user: { id: USER_ID, email: "   " } });
  assert.deepEqual(await noEmail.dal.getCurrentUser(), {
    id: USER_ID,
    email: null,
  });

  const missingEmail = createHarness({ user: { id: USER_ID } });
  assert.deepEqual(await missingEmail.dal.getCurrentUser(), {
    id: USER_ID,
    email: null,
  });
});

test("getCurrentUser rejects invalid user ids", async () => {
  for (const user of [
    { id: "" },
    { id: "   " },
    { id: 123 },
    { id: null },
    {},
    "not-an-object",
    [],
  ]) {
    const { dal } = createHarness({ user });
    assert.equal(await dal.getCurrentUser(), null, JSON.stringify(user));
  }
});

test("getCurrentUser fails closed on auth errors, thrown calls, and client creation failures", async () => {
  const authError = createHarness({
    user: validUser(),
    userError: { code: "bad_jwt", message: "invalid token" },
  });
  assert.equal(await authError.dal.getCurrentUser(), null);

  const thrownUser = createHarness({
    user: validUser(),
    userThrows: new Error("Raw upstream error token=secret"),
  });
  assert.equal(await thrownUser.dal.getCurrentUser(), null);

  const thrownClient = createHarness({
    clientThrows: new Error("Missing Supabase environment variables"),
  });
  assert.equal(await thrownClient.dal.getCurrentUser(), null);
});

test("getCurrentProfile verifies the user, selects only safe columns, and returns a typed profile", async () => {
  const { dal, calls } = createHarness({
    user: validUser(),
    profile: {
      ...validProfile("seller"),
      extra_column: "ignored",
      email: "must-not-be-selected@example.com",
    },
  });

  const profile = await dal.getCurrentProfile();

  assert.deepEqual(profile, {
    id: USER_ID,
    fullName: "Ada Lovelace",
    role: "seller",
  });
  assert.deepEqual(Object.keys(profile), ["id", "fullName", "role"]);
  assert.deepEqual(calls.from, ["profiles"]);
  assert.deepEqual(calls.select, ["id, full_name, role"]);
  assert.deepEqual(calls.eq, [["id", USER_ID]]);
  assert.equal(calls.maybeSingle, 1);
  assert.equal(calls.getUser, 1);
  assert.equal(calls.getSession, 0);
});

test("getCurrentProfile preserves customer, seller, and admin roles distinctly", async () => {
  for (const role of USER_ROLES) {
    const { dal } = createHarness({
      user: validUser(),
      profile: validProfile(role),
    });
    const profile = await dal.getCurrentProfile();
    assert.deepEqual(profile, {
      id: USER_ID,
      fullName: "Ada Lovelace",
      role,
    });
  }
});

test("getCurrentProfile returns null without querying when unauthenticated", async () => {
  const { dal, calls } = createHarness();

  assert.equal(await dal.getCurrentProfile(), null);
  assert.equal(calls.getUser, 1);
  assert.equal(calls.from.length, 0);
  assert.equal(calls.maybeSingle, 0);
});

test("getCurrentProfile handles missing profiles and query failures safely", async () => {
  const missing = createHarness({ user: validUser(), profile: null });
  assert.equal(await missing.dal.getCurrentProfile(), null);

  const queryError = createHarness({
    user: validUser(),
    profile: validProfile(),
    profileError: { code: "permission_denied", message: "raw db detail" },
  });
  assert.equal(await queryError.dal.getCurrentProfile(), null);

  const thrownBeforeSingle = createHarness({
    user: validUser(),
    profile: validProfile(),
    fromThrows: new Error("raw database failure"),
  });
  assert.equal(await thrownBeforeSingle.dal.getCurrentProfile(), null);

  const thrownDuringSingle = createHarness({
    user: validUser(),
    profile: validProfile(),
    profileThrows: new Error("raw interrupted query"),
  });
  assert.equal(await thrownDuringSingle.dal.getCurrentProfile(), null);

  const thrownClient = createHarness({
    clientThrows: new Error("Missing Supabase environment variables"),
  });
  assert.equal(await thrownClient.dal.getCurrentProfile(), null);
});

test("getCurrentProfile rejects malformed profile rows", async () => {
  const malformedRows = [
    null,
    "not-an-object",
    [],
    42,
    {},
    { id: OTHER_ID, full_name: "Ada", role: "customer" },
    { id: USER_ID, full_name: null, role: "customer" },
    { id: USER_ID, full_name: 42, role: "customer" },
    { id: USER_ID, full_name: "Ada", role: "superadmin" },
    { id: USER_ID, full_name: "Ada", role: null },
    { id: USER_ID, full_name: "Ada" },
    { id: USER_ID, full_name: "Ada", role: "admin " },
  ];

  for (const row of malformedRows) {
    const { dal } = createHarness({ user: validUser(), profile: row });
    assert.equal(await dal.getCurrentProfile(), null, JSON.stringify(row));
  }

  const emptyName = createHarness({
    user: validUser(),
    profile: validProfile("customer", { full_name: "" }),
  });
  assert.deepEqual(await emptyName.dal.getCurrentProfile(), {
    id: USER_ID,
    fullName: "",
    role: "customer",
  });
});

test("getCurrentProfile uses only the database profile role, never auth metadata", async () => {
  const { dal } = createHarness({
    user: {
      ...validUser(),
      user_metadata: { role: "admin" },
      app_metadata: { role: "admin" },
    },
    profile: validProfile("customer"),
  });

  assert.deepEqual(await dal.getCurrentProfile(), {
    id: USER_ID,
    fullName: "Ada Lovelace",
    role: "customer",
  });
});

test("requireUser returns the verified user without redirecting", async () => {
  const { dal, nav, calls } = createHarness({
    user: validUser(),
    profile: validProfile("customer"),
  });

  assert.deepEqual(await dal.requireUser(), validUser());
  assert.deepEqual(await dal.requireUser("/account"), validUser());
  assert.deepEqual(nav.redirects, []);
  assert.equal(nav.notFoundCount, 0);
  assert.equal(calls.from.length, 0);
});

test("requireUser redirects unauthenticated callers to login with a sanitized next path", async () => {
  const noNext = createHarness();
  await assert.rejects(
    () => noNext.dal.requireUser(),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );
  assert.deepEqual(noNext.nav.redirects, ["/login"]);

  const emptyNext = createHarness();
  await assert.rejects(
    () => emptyNext.dal.requireUser("   "),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );

  const withNext = createHarness();
  const next = "/products?category=electronics&page=2";
  const expected = `/login?next=${encodeURIComponent(next)}`;
  await assert.rejects(
    () => withNext.dal.requireUser(next),
    (error) => error instanceof RedirectSignal && error.url === expected
  );
  assert.deepEqual(withNext.nav.redirects, [expected]);
});

test("requireUser drops unsafe or loop-inducing next paths", async () => {
  const unsafeValues = [
    "https://evil.example/steal",
    "http://evil.example",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "/%2f%2fevil.example",
    "/%5cevil.example",
    "/account\r\nX-Injected: 1",
    "/login",
    "/login?next=/account",
    "/login#section",
    "/login/",
    "/%6cogin",
  ];

  for (const next of unsafeValues) {
    const { dal, nav } = createHarness();
    await assert.rejects(
      () => dal.requireUser(next),
      (error) => error instanceof RedirectSignal && error.url === "/login",
      JSON.stringify(next)
    );
    assert.deepEqual(nav.redirects, ["/login"], JSON.stringify(next));
  }
});

test("requireUser ignores next path once authenticated", async () => {
  const { dal, nav } = createHarness({ user: validUser() });
  assert.deepEqual(await dal.requireUser("https://evil.example"), validUser());
  assert.deepEqual(nav.redirects, []);
});

test("requireRole authorizes only the exact database role", async () => {
  for (const role of USER_ROLES) {
    const { dal, nav, calls } = createHarness({
      user: validUser(),
      profile: validProfile(role),
    });

    const profile = await dal.requireRole(role, "/protected");
    assert.deepEqual(profile, {
      id: USER_ID,
      fullName: "Ada Lovelace",
      role,
    });
    assert.deepEqual(nav.redirects, []);
    assert.equal(nav.notFoundCount, 0);
    assert.equal(calls.getUser, 1);
    assert.deepEqual(calls.from, ["profiles"]);
  }
});

test("requireRole keeps customer, seller, and admin roles distinct", async () => {
  for (const profileRole of USER_ROLES) {
    for (const requestedRole of USER_ROLES) {
      if (profileRole === requestedRole) continue;

      const { dal, nav, calls } = createHarness({
        user: validUser(),
        profile: validProfile(profileRole),
      });

      await assert.rejects(
        () => dal.requireRole(requestedRole, "/protected"),
        (error) => error instanceof NotFoundSignal,
        `${profileRole} must not satisfy ${requestedRole}`
      );
      assert.equal(nav.notFoundCount, 1);
      assert.deepEqual(nav.redirects, []);
      assert.equal(calls.getUser, 1);
      assert.deepEqual(calls.from, ["profiles"]);
    }
  }
});

test("requireRole redirects unauthenticated callers to login with a sanitized next path", async () => {
  const withNext = createHarness();
  const next = "/admin?tab=users";
  const expected = `/login?next=${encodeURIComponent(next)}`;
  await assert.rejects(
    () => withNext.dal.requireRole("admin", next),
    (error) => error instanceof RedirectSignal && error.url === expected
  );
  assert.equal(withNext.nav.notFoundCount, 0);
  assert.deepEqual(withNext.nav.redirects, [expected]);
  assert.equal(withNext.calls.from.length, 0);

  const unsafeNext = createHarness();
  await assert.rejects(
    () => unsafeNext.dal.requireRole("seller", "https://evil.example"),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );
  assert.deepEqual(unsafeNext.nav.redirects, ["/login"]);

  const noNext = createHarness();
  await assert.rejects(
    () => noNext.dal.requireRole("seller"),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );
});

test("requireRole fails closed with not-found for missing or unsafe profile data", async () => {
  const cases = [
    { profile: null },
    { profile: validProfile("customer"), profileError: { code: "db_error" } },
    { profile: validProfile("customer"), fromThrows: new Error("raw db error") },
    { profile: validProfile("customer"), profileThrows: new Error("raw db error") },
    { profile: { ...validProfile("admin"), id: OTHER_ID } },
    { profile: { ...validProfile("admin"), role: "superadmin" } },
    { profile: { ...validProfile("admin"), full_name: null } },
  ];

  for (const options of cases) {
    const { dal, nav, calls } = createHarness({
      user: validUser(),
      ...options,
    });

    await assert.rejects(
      () => dal.requireRole("admin"),
      (error) => error instanceof NotFoundSignal
    );
    assert.equal(nav.notFoundCount, 1);
    assert.deepEqual(nav.redirects, []);
    assert.equal(calls.getUser, 1);
  }
});

test("requireRole fails closed when client creation fails or the requested role is unknown", async () => {
  const clientFailure = createHarness({
    clientThrows: new Error("Missing Supabase environment variables"),
  });
  await assert.rejects(
    () => clientFailure.dal.requireRole("admin"),
    (error) => error instanceof RedirectSignal && error.url === "/login"
  );
  assert.equal(clientFailure.nav.notFoundCount, 0);

  const unknownRole = createHarness({
    user: validUser(),
    profile: validProfile("admin"),
  });
  await assert.rejects(
    () => unknownRole.dal.requireRole("superadmin"),
    (error) => error instanceof NotFoundSignal
  );
  assert.equal(unknownRole.nav.notFoundCount, 1);
  assert.deepEqual(unknownRole.nav.redirects, []);
  assert.equal(unknownRole.calls.getUser, 0);
  assert.deepEqual(unknownRole.calls.from, []);
});

test("requireRole never authorizes from auth or app metadata", async () => {
  const metadataAdmin = createHarness({
    user: {
      ...validUser(),
      user_metadata: { role: "admin", is_admin: true },
      app_metadata: { role: "admin", is_admin: true },
      role: "admin",
    },
    profile: validProfile("customer"),
  });

  await assert.rejects(
    () => metadataAdmin.dal.requireRole("admin"),
    (error) => error instanceof NotFoundSignal
  );
  assert.equal(metadataAdmin.nav.notFoundCount, 1);

  const seller = createHarness({
    user: {
      ...validUser(),
      user_metadata: { role: "admin" },
    },
    profile: validProfile("seller"),
  });
  assert.deepEqual(await seller.dal.requireRole("seller"), {
    id: USER_ID,
    fullName: "Ada Lovelace",
    role: "seller",
  });
});

test("DAL source uses server-only client access and no service-role or client-side shortcuts", () => {
  const source = readFileSync(
    new URL("../lib/auth/dal.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("../supabase/server"), true);
  assert.equal(source.includes("../supabase/catalog"), false);
  assert.equal(source.includes("../supabase/client"), false);
  assert.equal(source.includes("getUser()"), true);
  assert.equal(source.includes('.from("profiles")'), true);
  assert.equal(source.includes('select("id, full_name, role")'), true);
  assert.equal(source.includes("sanitizeRedirectDestination"), true);

  const forbidden = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "service_role",
    "getSession(",
    "localStorage",
    "sessionStorage",
    "createBrowserClient",
    "user_metadata",
    "console.",
  ];
  for (const token of forbidden) {
    assert.equal(
      source.includes(token),
      false,
      `DAL source must not contain ${token}`
    );
  }
});
