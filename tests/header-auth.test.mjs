import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Map Next.js extensionless client imports so Node ESM can import header-client.tsx
// under tests/ts-hooks.mjs without altering production import specifiers.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "next/link" ||
      specifier === "next/navigation" ||
      specifier === "next/image"
    ) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { HeaderAccountLink } = await import(
  "../app/components/header-client.tsx"
);

const HEADER_SERVER_PATH = path.resolve(
  process.cwd(),
  "app/components/header.tsx"
);
const HEADER_CLIENT_PATH = path.resolve(
  process.cwd(),
  "app/components/header-client.tsx"
);

test("HeaderAccountLink renders Sign In (/login) when logged out on desktop and mobile", () => {
  const desktopHtml = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "desktop",
      isAuthenticated: false,
    })
  );
  assert.match(desktopHtml, /href="\/login"/);
  assert.match(desktopHtml, />Sign In</);
  assert.doesNotMatch(desktopHtml, /My Account/);
  assert.doesNotMatch(desktopHtml, /href="\/account"/);

  const mobileHtml = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "mobile",
      isAuthenticated: false,
    })
  );
  assert.match(mobileHtml, /href="\/login"/);
  assert.match(mobileHtml, />Sign In</);
  assert.doesNotMatch(mobileHtml, /My Account/);
  assert.doesNotMatch(mobileHtml, /href="\/account"/);
});

test("HeaderAccountLink renders My Account (/account) when logged in on desktop and mobile", () => {
  const desktopHtml = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "desktop",
      isAuthenticated: true,
    })
  );
  assert.match(desktopHtml, /href="\/account"/);
  assert.match(desktopHtml, />My Account</);
  assert.doesNotMatch(desktopHtml, /Sign In/);
  assert.doesNotMatch(desktopHtml, /href="\/login"/);

  const mobileHtml = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "mobile",
      isAuthenticated: true,
    })
  );
  assert.match(mobileHtml, /href="\/account"/);
  assert.match(mobileHtml, />My Account</);
  assert.doesNotMatch(mobileHtml, /Sign In/);
  assert.doesNotMatch(mobileHtml, /href="\/login"/);
});

test("Header server wrapper uses getCurrentUser() inside Suspense without getSession or service_role", () => {
  const serverSource = fs.readFileSync(HEADER_SERVER_PATH, "utf8");
  const clientSource = fs.readFileSync(HEADER_CLIENT_PATH, "utf8");

  assert.match(
    serverSource,
    /import\s*\{[^}]*getCurrentUser[^}]*\}\s*from\s*["']\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(serverSource, /<Suspense\b/);
  assert.match(serverSource, /cache\(getCurrentUser\)/);
  assert.match(serverSource, /DesktopAuthSlot/);
  assert.match(serverSource, /MobileAuthSlot/);

  assert.equal(serverSource.includes("getSession"), false);
  assert.equal(serverSource.includes("service_role"), false);
  assert.equal(clientSource.includes("getSession"), false);
  assert.equal(clientSource.includes("service_role"), false);
  assert.equal(clientSource.includes("handleSignInClick"), false);
  assert.equal(clientSource.includes("Account Sign In"), false);
});

test("loginAction and logoutAction revalidate layout cache before redirecting so header updates", async () => {
  const { createAuthActions } = await import("../lib/auth/actions.ts");
  const events = [];

  class RedirectSignal extends Error {
    constructor(url) {
      super(url);
      this.url = url;
    }
  }

  const actions = createAuthActions({
    async createClient() {
      return {
        auth: {
          async signInWithPassword() {
            return {
              data: {
                user: { id: "user-1", email: "buyer@example.com" },
                session: { access_token: "tok" },
              },
              error: null,
            };
          },
          async signOut() {
            return { error: null };
          },
        },
      };
    },
    async getCurrentUser() {
      return null;
    },
    getSiteOrigin() {
      return "http://localhost:3000";
    },
    revalidatePath(targetPath, type) {
      events.push({ action: "revalidatePath", targetPath, type });
    },
    redirect(url) {
      events.push({ action: "redirect", url });
      throw new RedirectSignal(url);
    },
  });

  const loginForm = new FormData();
  loginForm.append("email", "buyer@example.com");
  loginForm.append("password", "StrongPass123!");

  await assert.rejects(
    () => actions.loginAction(null, loginForm),
    (err) => err instanceof RedirectSignal && err.url === "/account"
  );

  await assert.rejects(
    () => actions.logoutAction(),
    (err) => err instanceof RedirectSignal && err.url === "/login"
  );

  assert.deepEqual(events, [
    { action: "revalidatePath", targetPath: "/", type: "layout" },
    { action: "redirect", url: "/account" },
    { action: "revalidatePath", targetPath: "/", type: "layout" },
    { action: "redirect", url: "/login" },
  ]);
});
