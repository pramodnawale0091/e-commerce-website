import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Map Next.js extensionless client imports so Node ESM can import the seller
// UI components and pages under tests/ts-hooks.mjs.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "next/link" ||
      specifier === "next/navigation" ||
      specifier === "next/image" ||
      specifier === "next/cache" ||
      specifier === "next/server"
    ) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  default: SellerApplicationForm,
  SellerApplicationFormView,
  INITIAL_SELLER_APPLICATION_VALUES,
} = await import("../app/components/seller/seller-application-form.tsx");
const { default: SellerPromo } = await import(
  "../app/components/seller-promo.tsx"
);
const { resolveSellerStatusView, SellerStatusPanel } = await import(
  "../app/seller/status/page.tsx"
);
const { default: SellerApplyPage } = await import("../app/seller/apply/page.tsx");
const { default: SellerStatusPage } = await import("../app/seller/status/page.tsx");
const { createAuthDal } = await import("../lib/auth/dal.ts");

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

const APPLY_PAGE_PATH = path.resolve(
  process.cwd(),
  "app/seller/apply/page.tsx"
);
const STATUS_PAGE_PATH = path.resolve(
  process.cwd(),
  "app/seller/status/page.tsx"
);
const FORM_PATH = path.resolve(
  process.cwd(),
  "app/components/seller/seller-application-form.tsx"
);
const HEADER_CLIENT_PATH = path.resolve(
  process.cwd(),
  "app/components/header-client.tsx"
);
const FOOTER_PATH = path.resolve(process.cwd(), "app/components/footer.tsx");
const PROMO_PATH = path.resolve(
  process.cwd(),
  "app/components/seller-promo.tsx"
);

const EXPECTED_FIELD_NAMES = [
  "businessName",
  "businessDescription",
  "businessEmail",
  "businessPhone",
  "gstin",
  "panNumber",
  "addressLine1",
  "addressLine2",
  "city",
  "state",
  "postalCode",
  "country",
];

function renderForm(overrides = {}) {
  return renderToStaticMarkup(
    React.createElement(SellerApplicationFormView, {
      formAction: () => {},
      state: null,
      isPending: false,
      values: INITIAL_SELLER_APPLICATION_VALUES,
      onFieldChange: () => {},
      ...overrides,
    })
  );
}

function renderPromo() {
  return renderToStaticMarkup(React.createElement(SellerPromo));
}

function renderStatusPanel(resolution) {
  return renderToStaticMarkup(
    React.createElement(SellerStatusPanel, { resolution })
  );
}

function getFormValues(overrides = {}) {
  return { ...INITIAL_SELLER_APPLICATION_VALUES, ...overrides };
}

test("seller application page is protected with the existing requireUser redirect flow", async () => {
  const source = fs.readFileSync(APPLY_PAGE_PATH, "utf8");
  assert.equal(typeof SellerApplyPage, "function");

  assert.match(
    source,
    /import\s*\{[^}]*requireUser[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(source, /await\s+requireUser\(["']\/seller\/apply["']\)/);
  assert.match(source, /<Suspense\b/);
  assert.match(
    source,
    /import\s*\{[^}]*submitSellerApplicationAction[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/seller\/actions["']/
  );
  assert.match(
    source,
    /<SellerApplicationForm\s+submitAction=\{submitSellerApplicationAction\}/
  );
  assert.ok(source.indexOf("<Suspense") < source.indexOf("<SellerApplyContent"));

  // No private values are read from or written to query parameters/URLs.
  assert.equal(source.includes("searchParams"), false);
  assert.equal(source.includes("useSearchParams"), false);
  assert.equal(source.includes("URLSearchParams"), false);
  assert.equal(source.includes("window.location"), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("@supabase/"), false);

  const redirects = [];
  class RedirectSignal extends Error {
    constructor(url) {
      super(url);
      this.url = url;
    }
  }
  const authDal = createAuthDal({
    async createClient() {
      throw new Error("session unavailable");
    },
    redirect(url) {
      redirects.push(url);
      throw new RedirectSignal(url);
    },
    notFound() {
      throw new Error("notFound should not be called");
    },
  });

  await assert.rejects(
    () => authDal.requireUser("/seller/apply"),
    (error) => error instanceof RedirectSignal
  );
  assert.deepEqual(redirects, ["/login?next=%2Fseller%2Fapply"]);

  redirects.length = 0;
  await assert.rejects(
    () => authDal.requireUser("/seller/status"),
    (error) => error instanceof RedirectSignal
  );
  assert.deepEqual(redirects, ["/login?next=%2Fseller%2Fstatus"]);
});

test("seller application form renders all business and address fields with safe defaults and no privileged fields", () => {
  const source = fs.readFileSync(FORM_PATH, "utf8");
  assert.equal(typeof SellerApplicationForm, "function");

  const markup = renderForm(initialFormProps());

  assert.match(markup, /<form\b/);
  assert.match(markup, /novalidate=""/i);
  assert.match(markup, /Business details/);
  assert.match(markup, /Business address/);

  const names = [...markup.matchAll(/<input[^>]*\bname="([^"]+)"/g)].map(
    (match) => match[1]
  );
  names.push(
    ...[...markup.matchAll(/<textarea[^>]*\bname="([^"]+)"/g)].map(
      (match) => match[1]
    )
  );
  assert.deepEqual(names.sort(), [...EXPECTED_FIELD_NAMES].sort());

  for (const label of [
    "Business name",
    "Business description",
    "Business email",
    "Business phone",
    "GSTIN",
    "PAN",
    "Address line 1",
    "Address line 2",
    "City",
    "State",
    "PIN code",
    "Country",
  ]) {
    assert.match(markup, new RegExp(`>${label}(?:<|\\s)`));
  }

  assert.match(markup, /name="country"[^>]*value="India"/);
  assert.match(markup, /name="businessDescription"/);
  assert.match(markup, /<textarea[^>]*name="businessDescription"/);
  assert.match(markup, /Submit seller application/);

  for (const forbidden of [
    "userId",
    "sellerId",
    "role",
    "approvalStatus",
    "approvedAt",
    "rejectionReason",
  ]) {
    assert.equal(
      markup.includes(`name="${forbidden}"`),
      false,
      `form must not render ${forbidden}`
    );
    assert.equal(
      source.includes(forbidden),
      false,
      `form source must not reference ${forbidden}`
    );
  }

  // Existing seller validation constants and Server Action state types are
  // reused rather than duplicated, and no browser Supabase client is imported.
  assert.match(source, /from\s*["']\.\.\/\.\.\/\.\.\/lib\/seller\/validation["']/);
  assert.match(source, /from\s*["']\.\.\/\.\.\/\.\.\/lib\/seller\/actions["']/);
  assert.match(source, /useActionState/);
  assert.match(source, /disabled=\{isPending\}/);
  assert.equal(source.includes("@supabase/"), false);
  assert.equal(source.includes("createClient"), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("useSearchParams"), false);
  assert.equal(source.includes("URLSearchParams"), false);
  assert.equal(source.includes("window.location"), false);
});

function initialFormProps() {
  return {};
}

test("seller application form renders accessible field-level validation errors", () => {
  const markup = renderForm({
    values: getFormValues({
      businessName: "A",
      businessEmail: "not-an-email",
      businessDescription: "x".repeat(2001),
      gstin: "bad",
    }),
    state: {
      status: "error",
      code: "validation",
      message: "Enter a valid business name between 2 and 150 characters.",
      errors: {
        businessName: "Enter a valid business name between 2 and 150 characters.",
        businessEmail: "Enter a valid business email address.",
        businessDescription:
          "Business description must be 2000 characters or fewer.",
        gstin: "Enter a valid 15-character GSTIN.",
      },
    },
  });

  assert.match(markup, /role="alert"/);
  assert.match(
    markup,
    /Enter a valid business name between 2 and 150 characters\./
  );
  assert.match(markup, /Enter a valid business email address\./);
  assert.match(
    markup,
    /Business description must be 2000 characters or fewer\./
  );
  assert.match(markup, /Enter a valid 15-character GSTIN\./);

  const businessNameInput =
    markup.match(/<input[^>]*name="businessName"[^>]*>/)?.[0] ?? "";
  const businessNameId = businessNameInput.match(/\bid="([^"]+)"/)?.[1];
  assert.ok(businessNameId, "business name input must have an id");
  assert.match(businessNameInput, /aria-invalid="true"/);
  assert.match(
    businessNameInput,
    new RegExp(`aria-describedby="[^"]*${businessNameId}-error`)
  );
  assert.match(
    markup,
    new RegExp(`<p id="${businessNameId}-error"[^>]*>Enter a valid business name`)
  );
  assert.match(
    markup,
    new RegExp(`<label[^>]*for="${businessNameId}"`)
  );

  const emailInput =
    markup.match(/<input[^>]*name="businessEmail"[^>]*>/)?.[0] ?? "";
  const emailId = emailInput.match(/\bid="([^"]+)"/)?.[1];
  assert.ok(emailId, "email input must have an id");
  assert.match(emailInput, /aria-invalid="true"/);
  assert.match(emailInput, new RegExp(`aria-describedby="${emailId}-error`));
  assert.match(
    markup,
    new RegExp(`<p id="${emailId}-error"[^>]*>Enter a valid business email address\\.`)
  );

  const descriptionTag =
    markup.match(/<textarea[^>]*name="businessDescription"[^>]*>/)?.[0] ?? "";
  const descriptionId = descriptionTag.match(/\bid="([^"]+)"/)?.[1];
  assert.ok(descriptionId, "description textarea must have an id");
  assert.match(descriptionTag, /aria-invalid="true"/);
  assert.match(
    descriptionTag,
    new RegExp(`aria-describedby="${descriptionId}-error ${descriptionId}-hint"`)
  );
  assert.match(
    markup,
    new RegExp(
      `<p id="${descriptionId}-error"[^>]*>Business description must be 2000 characters or fewer\\.`
    )
  );
  assert.match(
    markup,
    new RegExp(`<label[^>]*for="${descriptionId}"[^>]*>Business description`)
  );

  const gstinInput =
    markup.match(/<input[^>]*name="gstin"[^>]*>/)?.[0] ?? "";
  assert.match(gstinInput, /aria-invalid="true"/);
});

test("seller application form pending state disables every control and prevents duplicate submissions", () => {
  const markup = renderForm({ isPending: true });

  const formTag = markup.match(/<form[^>]*>/)?.[0] ?? "";
  assert.match(formTag, /aria-busy="true"/);

  const inputTags = markup.match(/<input\b[^>]*>/g) ?? [];
  assert.ok(inputTags.length >= 11);
  for (const inputTag of inputTags) {
    assert.match(inputTag, /disabled=""/, `input should be disabled: ${inputTag}`);
  }

  const textareaTag = markup.match(/<textarea\b[^>]*>/)?.[0] ?? "";
  assert.match(textareaTag, /disabled=""/);

  const buttonTag = markup.match(/<button[^>]*>/)?.[0] ?? "";
  assert.match(buttonTag, /type="submit"/);
  assert.match(buttonTag, /disabled=""/);
  assert.match(buttonTag, /aria-busy="true"/);
  assert.match(markup, /Submitting application…/);
  assert.equal(markup.includes(">Submit seller application<"), false);
  assert.match(markup, /animate-spin/);

  const source = fs.readFileSync(FORM_PATH, "utf8");
  assert.match(source, /pending=\{isPending\}/);
  assert.match(source, /disabled=\{isPending\}/);
});

test("seller application form shows a safe success state with a status link and no remaining form", () => {
  const markup = renderForm({
    state: {
      status: "success",
      code: "application_submitted",
      message: "Your seller application has been submitted for review.",
      approvalStatus: "pending",
    },
  });

  assert.match(markup, /role="status"/);
  assert.match(
    markup,
    /Your seller application has been submitted for review\./
  );
  assert.match(markup, /href="\/seller\/status"/);
  assert.match(markup, /View application status/);
  assert.match(markup, /href="\/account"/);
  assert.equal(markup.includes("<form"), false);
  assert.equal(markup.includes("<input"), false);
});

test("seller application form shows safe server error messages including already applied", () => {
  const markup = renderForm({
    state: {
      status: "error",
      code: "already_applied",
      message: "You already have a seller application for this account.",
    },
  });

  assert.match(markup, /role="alert"/);
  assert.match(
    markup,
    /You already have a seller application for this account\./
  );
  assert.match(markup, /href="\/seller\/status"/);
  assert.match(markup, /<form/);
});

test("seller status page protects access, uses the seller DAL, and never performs mutations", async () => {
  const source = fs.readFileSync(STATUS_PAGE_PATH, "utf8");
  assert.equal(typeof SellerStatusPage, "function");

  assert.match(
    source,
    /import\s*\{[^}]*requireUser[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(source, /await\s+requireUser\(["']\/seller\/status["']\)/);
  assert.match(
    source,
    /import\s*\{[\s\S]*?getCurrentSellerApplication[\s\S]*?\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/seller\/dal["']/
  );
  assert.match(source, /await\s+getCurrentSellerApplication\(\)/);
  assert.match(source, /resolveSellerStatusView\(lookup,\s*user\.id\)/);
  assert.match(source, /<Suspense\b/);
  assert.match(source, /resolution=\{\{\s*kind:\s*["']error["']\s*\}\}/);

  assert.equal(source.includes("searchParams"), false);
  assert.equal(source.includes("useSearchParams"), false);
  assert.equal(source.includes("URLSearchParams"), false);
  assert.equal(source.includes("window.location"), false);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("@supabase/"), false);

  // No approval/admin controls or persistence calls exist on the status page.
  assert.equal(source.includes("<form"), false);
  assert.equal(source.includes("<button"), false);
  assert.equal(source.includes("useActionState"), false);
  assert.equal(source.includes("createSellerApplication"), false);
  assert.equal(source.includes(".insert("), false);
  assert.equal(source.includes(".update("), false);
  assert.equal(source.includes(".upsert("), false);
  assert.equal(source.includes('"use server"'), false);
  assert.equal(source.includes("approveSeller"), false);
  assert.equal(source.includes("rejectSeller"), false);

  // Private KYC/business details are not selected or rendered by the page.
  for (const privateField of [
    "gstin",
    "panNumber",
    "pan_number",
    "addressLine1",
    "addressLine2",
    "address_line1",
    "address_line2",
    "businessPhone",
    "business_phone",
    "businessEmail",
    "business_email",
    "postalCode",
    "postal_code",
    "businessName",
    "business_name",
  ]) {
    assert.equal(
      source.includes(privateField),
      false,
      `status page must not reference ${privateField}`
    );
  }
});

test("resolveSellerStatusView handles found, not_found, and error outcomes", () => {
  assert.deepEqual(
    resolveSellerStatusView(
      {
        status: "found",
        application: {
          id: USER_ID,
          businessName: "Secret Business",
          approvalStatus: "pending",
          rejectionReason: null,
          approvedAt: null,
        },
      },
      USER_ID
    ),
    {
      kind: "application",
      approvalStatus: "pending",
      rejectionReason: null,
    }
  );

  assert.deepEqual(
    resolveSellerStatusView({ status: "not_found" }, USER_ID),
    { kind: "not_found" }
  );

  assert.deepEqual(
    resolveSellerStatusView(
      { status: "error", error: { code: "network", message: "Unavailable" } },
      USER_ID
    ),
    { kind: "error" }
  );

  for (const malformed of [
    null,
    undefined,
    "found",
    {},
    { status: "unknown" },
    { status: "found" },
    { status: "found", application: null },
    { status: "found", application: [] },
    {
      status: "found",
      application: {
        id: USER_ID,
        approvalStatus: "not-a-status",
        rejectionReason: null,
      },
    },
  ]) {
    assert.deepEqual(
      resolveSellerStatusView(malformed, USER_ID),
      { kind: "error" },
      JSON.stringify(malformed)
    );
  }

  // Wrong or missing user identity never exposes application data or a reason.
  assert.deepEqual(
    resolveSellerStatusView(
      {
        status: "found",
        application: {
          id: USER_ID,
          approvalStatus: "rejected",
          rejectionReason: "PRIVATE OWNER REASON",
        },
      },
      OTHER_ID
    ),
    { kind: "error" }
  );
  assert.deepEqual(
    resolveSellerStatusView(
      {
        status: "found",
        application: {
          id: USER_ID,
          approvalStatus: "rejected",
          rejectionReason: "PRIVATE OWNER REASON",
        },
      },
      ""
    ),
    { kind: "error" }
  );
});

test("status panel renders pending, approved, rejected, and suspended statuses correctly", () => {
  const pending = renderStatusPanel({
    kind: "application",
    approvalStatus: "pending",
    rejectionReason: null,
  });
  assert.match(pending, />Pending</);
  assert.match(pending, /Application submitted/);
  assert.match(
    pending,
    /Your seller application has been submitted and is awaiting review\./
  );
  assert.equal(pending.includes("Reason for rejection"), false);

  const approved = renderStatusPanel({
    kind: "application",
    approvalStatus: "approved",
    rejectionReason: null,
  });
  assert.match(approved, />Approved</);
  assert.match(approved, /Application approved/);
  assert.match(
    approved,
    /Your seller application has been approved and seller access is available\./
  );
  assert.equal(approved.includes("Reason for rejection"), false);

  const rejected = renderStatusPanel({
    kind: "application",
    approvalStatus: "rejected",
    rejectionReason: "  Incomplete business address details.  ",
  });
  assert.match(rejected, />Rejected</);
  assert.match(rejected, /Application rejected/);
  assert.match(rejected, /Your seller application was rejected\./);
  assert.match(rejected, /Reason for rejection/);
  assert.match(rejected, /Incomplete business address details\./);

  const rejectedWithoutReason = renderStatusPanel({
    kind: "application",
    approvalStatus: "rejected",
    rejectionReason: null,
  });
  assert.match(rejectedWithoutReason, /Reason for rejection/);
  assert.match(rejectedWithoutReason, /No additional reason was provided\./);

  const suspended = renderStatusPanel({
    kind: "application",
    approvalStatus: "suspended",
    rejectionReason: null,
  });
  assert.match(suspended, />Suspended</);
  assert.match(suspended, /Seller account suspended/);
  assert.match(
    suspended,
    /Your seller account is currently suspended\. Please contact ShopSphere support for assistance\./
  );
  assert.equal(suspended.includes("Reason for rejection"), false);
});

test("rejection reason is rendered only for rejected applications", () => {
  for (const status of ["pending", "approved", "suspended"]) {
    const markup = renderStatusPanel({
      kind: "application",
      approvalStatus: status,
      rejectionReason: "MUST NOT BE SHOWN",
    });
    assert.equal(markup.includes("MUST NOT BE SHOWN"), false, status);
    assert.equal(markup.includes("Reason for rejection"), false, status);
  }

  const rejected = renderStatusPanel({
    kind: "application",
    approvalStatus: "rejected",
    rejectionReason: "MUST BE SHOWN",
  });
  assert.match(rejected, /MUST BE SHOWN/);

  const foreignLookup = resolveSellerStatusView(
    {
      status: "found",
      application: {
        id: USER_ID,
        approvalStatus: "rejected",
        rejectionReason: "MUST NOT LEAK TO OTHER USERS",
      },
    },
    OTHER_ID
  );
  const foreignMarkup = renderStatusPanel(foreignLookup);
  assert.equal(foreignMarkup.includes("MUST NOT LEAK TO OTHER USERS"), false);
  assert.match(foreignMarkup, /Status temporarily unavailable/);
});

test("status panel renders not_found and error outcomes distinctly", () => {
  const notFound = renderStatusPanel({ kind: "not_found" });
  assert.match(notFound, /No seller application found/);
  assert.match(notFound, /href="\/seller\/apply"/);
  assert.match(notFound, /Apply to become a seller/);
  assert.equal(notFound.includes("Status temporarily unavailable"), false);
  assert.equal(notFound.includes('role="alert"'), false);

  const error = renderStatusPanel({ kind: "error" });
  assert.match(error, /role="alert"/);
  assert.match(error, /Status temporarily unavailable/);
  assert.match(
    error,
    /load your seller application status right now\. Please try again later\./
  );
  assert.equal(error.includes("No seller application found"), false);
  assert.equal(error.includes('href="/seller/apply"'), false);
});

test("status panel displays no private KYC or contact details", () => {
  const statuses = ["pending", "approved", "rejected", "suspended"];
  const privateValues = [
    "22AAAAA0000A1Z5",
    "AAAAA0000A",
    "seller@example.com",
    "+91 98765 43210",
    "12 Private Street",
    "560001",
    "Secret Business Name",
  ];

  for (const approvalStatus of statuses) {
    const markup = renderStatusPanel({
      kind: "application",
      approvalStatus,
      rejectionReason: approvalStatus === "rejected" ? "Policy reason" : null,
    });
    for (const value of privateValues) {
      assert.equal(
        markup.includes(value),
        false,
        `${approvalStatus} status must not render ${value}`
      );
    }
    for (const label of [
      "GSTIN",
      "PAN",
      "Address line",
      "Business phone",
      "PIN code",
      "Business email",
    ]) {
      assert.equal(
        markup.includes(label),
        false,
        `${approvalStatus} status must not render ${label}`
      );
    }
  }
});

test("homepage SellerPromo CTA links to the seller application page", () => {
  const markup = renderPromo();
  const linkMatch = markup.match(
    /<a[^>]*href="\/seller\/apply"[^>]*>[\s\S]*?<\/a>/
  );
  assert.ok(linkMatch, "SellerPromo must render a link to /seller/apply");
  assert.match(linkMatch[0], /Become a Seller/);
  assert.match(linkMatch[0], /svg/);
  assert.equal(markup.includes("Seller Registration Coming Soon"), false);
  assert.equal(markup.includes("openNotice"), false);

  const source = fs.readFileSync(PROMO_PATH, "utf8");
  assert.match(source, /import Link from ["']next\/link["']/);
  assert.match(source, /href="\/seller\/apply"/);
  assert.equal(source.includes("/#seller"), false);
  assert.equal(source.includes("useMarketplace"), false);
  assert.match(source, /id="seller"/);
});

test("header seller CTAs use the application route without changing account links", () => {
  const source = fs.readFileSync(HEADER_CLIENT_PATH, "utf8");
  const applyHrefCount = (source.match(/href="\/seller\/apply"/g) ?? []).length;
  assert.equal(applyHrefCount, 3);
  assert.equal(source.includes('href="/#seller"'), false);

  assert.equal((source.match(/Sell on ShopSphere/g) ?? []).length, 1);
  assert.equal((source.match(/Become a Seller/g) ?? []).length, 2);

  // Account/auth-aware links keep their existing routes.
  assert.match(source, /isAuthenticated\s*\?\s*["']\/account["']\s*:\s*["']\/login["']/);
  assert.match(
    source,
    /href="\/seller\/apply"[\s\S]{0,120}onClick=\{\(\) => setMobileMenuOpen\(false\)\}/
  );
});

test("footer seller links use the application route and preserve placeholder notices", () => {
  const source = fs.readFileSync(FOOTER_PATH, "utf8");
  assert.match(
    source,
    /\{\s*label:\s*"Become a Seller",\s*href:\s*"\/seller\/apply"\s*\}/
  );
  assert.match(
    source,
    /\{\s*label:\s*"Grow With ShopSphere",\s*href:\s*"\/seller\/apply"\s*\}/
  );
  assert.equal(source.includes("/#seller"), false);
  assert.equal((source.match(/href:\s*"\/seller\/apply"/g) ?? []).length, 2);

  // Unrelated placeholder actions remain notice buttons.
  assert.match(source, /label:\s*"Seller Dashboard"/);
  assert.match(source, /label:\s*"Seller Guidelines"/);
  assert.match(source, /noticeTitle:\s*"Seller Dashboard"/);
});

test("seller UI sources avoid privileged credentials and client-side data access", () => {
  for (const filePath of [FORM_PATH, APPLY_PAGE_PATH, STATUS_PAGE_PATH]) {
    const source = fs.readFileSync(filePath, "utf8");
    for (const forbidden of [
      "service_role",
      "SUPABASE_SERVICE_ROLE_KEY",
      "@supabase/",
      "getSession",
      "localStorage",
      "sessionStorage",
    ]) {
      assert.equal(
        source.includes(forbidden),
        false,
        `${path.basename(filePath)} must not contain ${forbidden}`
      );
    }
  }

  const formSource = fs.readFileSync(FORM_PATH, "utf8");
  assert.match(formSource, /^"use client";/);
  assert.match(formSource, /useActionState/);
  assert.match(formSource, /FormMessage/);
  assert.match(formSource, /FormField/);
});
