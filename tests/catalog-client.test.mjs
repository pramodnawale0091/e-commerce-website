import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createCatalogClient } from "../lib/supabase/catalog.ts";

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("createCatalogClient uses public credentials with cookie-free auth options", () => {
  const envNames = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];
  const previous = Object.fromEntries(
    envNames.map((name) => [name, process.env[name]])
  );

  const publicUrl = "https://catalog-test.supabase.co";
  const publishableKey = "sb_publishable_catalog_test_key";
  const decoyServiceRoleKey = "sb_secret_decoy_service_role_key";

  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = publicUrl;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey;
    process.env.SUPABASE_SERVICE_ROLE_KEY = decoyServiceRoleKey;

    const client = createCatalogClient();

    assert.equal(client.supabaseUrl, publicUrl);
    assert.equal(client.supabaseKey, publishableKey);
    assert.notEqual(client.supabaseKey, decoyServiceRoleKey);
    assert.equal(client.auth.persistSession, false);
    assert.equal(client.auth.autoRefreshToken, false);
    assert.equal(client.auth.detectSessionInUrl, false);
  } finally {
    for (const name of envNames) {
      restoreEnv(name, previous[name]);
    }
  }
});

test("catalog client module does not import a cookie-bound Supabase client", () => {
  const source = readFileSync(
    new URL("../lib/supabase/catalog.ts", import.meta.url),
    "utf8"
  );

  assert.equal(source.includes('import "server-only"'), true);
  assert.equal(source.includes("@supabase/ssr"), false);
  assert.equal(source.includes("next/headers"), false);
  assert.equal(/\bcookies\s*\(/.test(source), false);
  assert.equal(source.includes("SERVICE_ROLE"), false);
  assert.equal(source.includes("service_role"), false);
});
