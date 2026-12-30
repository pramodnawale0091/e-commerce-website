import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Map Next.js extensionless imports so Node ESM can import the admin UI
// components and pages under tests/ts-hooks.mjs.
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

const { HeaderAccountLink } = await import(
  "../app/components/header-client.tsx"
);
const {
  default: SellerReviewActions,
  SellerReviewActionsView,
} = await import("../app/components/admin/seller-review-actions.tsx");
const {
  AdminSellerListPanel,
  default: AdminSellersPage,
} = await import("../app/admin/sellers/page.tsx");
const {
  AdminSellerDetailPanel,
  default: AdminSellerDetailPage,
} = await import("../app/admin/sellers/[id]/page.tsx");
const { createAdminSellerReviewDal } = await import(
  "../lib/admin/seller-review-dal.ts"
);

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SELLER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const ADMIN_PAGE_PATH = path.resolve(process.cwd(), "app/admin/sellers/page.tsx");
const DETAIL_PAGE_PATH = path.resolve(
  process.cwd(),
  "app/admin/sellers/[id]/page.tsx"
);
const ACTIONS_COMPONENT_PATH = path.resolve(
  process.cwd(),
  "app/components/admin/seller-review-actions.tsx"
);
const HEADER_CLIENT_PATH = path.resolve(
  process.cwd(),
  "app/components/header-client.tsx"
);
const HEADER_SERVER_PATH = path.resolve(process.cwd(), "app/components/header.tsx");

const SENSITIVE_MARKERS = [
  "RAW_INTERNAL_ERROR",
  "secret-token",
  "sb_secret_",
  "service_role",
  "SUPABASE_SERVICE_ROLE_KEY",
  "password_hash",
  "auth.users",
  "row-level security",
];

function assertNoLeak(markup) {
  for (const marker of SENSITIVE_MARKERS) {
    assert.equal(
      markup.toLowerCase().includes(marker.toLowerCase()),
      false,
      `markup must not contain ${marker}`
    );
  }
}

function pendingListItem(overrides = {}) {
  return {
    id: SELLER_ID,
    businessName: "Sharma Traders",
    businessEmail: "sales@sharmatraders.in",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    approvalStatus: "pending",
    createdAt: "2026-01-02T03:04:05.000Z",
    ...overrides,
  };
}

function sellerApplication(overrides = {}) {
  return {
    id: SELLER_ID,
    businessName: "Sharma Traders",
    businessDescription: "Quality goods\nSince 2010",
    businessEmail: "sales@sharmatraders.in",
    businessPhone: "+91 98765 43210",
    gstin: "27AAPFU0939F1ZV",
    panNumber: "AAPFU0939F",
    addressLine1: "12 MG Road",
    addressLine2: "Suite 4",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
    country: "India",
    approvalStatus: "pending",
    rejectionReason: null,
    approvedAt: null,
    createdAt: "2026-01-02T03:04:05.000Z",
    ...overrides,
  };
}

function renderActions(overrides = {}) {
  return renderToStaticMarkup(
    React.createElement(SellerReviewActionsView, {
      approveFormAction: () => {},
      rejectFormAction: () => {},
      approveState: null,
      rejectState: null,
      approvePending: false,
      rejectPending: false,
      reason: "",
      onReasonChange: () => {},
      ...overrides,
    })
  );
}

test("admin seller pages keep the existing auth requireRole admin guard inside Suspense", () => {
  assert.equal(typeof AdminSellersPage, "function");
  assert.equal(typeof AdminSellerDetailPage, "function");
  assert.equal(typeof SellerReviewActions, "function");

  const listSource = fs.readFileSync(ADMIN_PAGE_PATH, "utf8");
  assert.match(
    listSource,
    /import\s*\{[^}]*requireRole[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(listSource, /await\s+requireRole\(["']admin["'],\s*["']\/admin\/sellers["']\)/);
  assert.match(listSource, /<Suspense\b/);
  assert.ok(listSource.indexOf("<Suspense") < listSource.indexOf("<AdminSellersContent"));
  assert.match(
    listSource,
    /import\s*\{[^}]*listPendingSellerApplications[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/lib\/admin\/seller-review-dal["']/
  );
  assert.equal(listSource.includes("searchParams"), false);
  assert.equal(listSource.includes("service_role"), false);
  assert.equal(listSource.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(listSource.includes("@supabase/"), false);
  assert.equal(listSource.includes("getSession"), false);

  const detailSource = fs.readFileSync(DETAIL_PAGE_PATH, "utf8");
  assert.match(
    detailSource,
    /import\s*\{[^}]*requireRole[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(detailSource, /await\s+requireRole\(["']admin["'],\s*nextPath\)/);
  assert.match(detailSource, /await\s+params/);
  assert.match(detailSource, /<Suspense\b/);
  assert.ok(
    detailSource.indexOf("<Suspense") <
      detailSource.indexOf("<AdminSellerDetailContent")
  );
  assert.match(
    detailSource,
    /import\s*\{[^}]*getSellerApplicationForAdmin[^}]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/\.\.\/lib\/admin\/seller-review-dal["']/
  );
  assert.match(
    detailSource,
    /import\s*\{[\s\S]*approveSellerApplicationAction[\s\S]*rejectSellerApplicationAction[\s\S]*\}\s*from\s*["']\.\.\/\.\.\/\.\.\/\.\.\/lib\/admin\/seller-review-actions["']/
  );
  assert.match(
    detailSource,
    /approveSellerApplicationAction\.bind\(\s*null,\s*result\.application\.id\s*\)/
  );
  assert.match(
    detailSource,
    /rejectSellerApplicationAction\.bind\(\s*null,\s*result\.application\.id\s*\)/
  );
  assert.equal(detailSource.includes("searchParams"), false);
  assert.equal(detailSource.includes("service_role"), false);
  assert.equal(detailSource.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(detailSource.includes("@supabase/"), false);
  assert.equal(detailSource.includes("getSession"), false);
});

test("admin list panel shows empty and unavailable states without leaking details", () => {
  const empty = renderToStaticMarkup(
    React.createElement(AdminSellerListPanel, {
      result: { status: "ok", applications: [] },
    })
  );
  assert.match(empty, /Pending seller applications/);
  assert.match(empty, /No pending seller applications/);
  assert.match(empty, /New seller applications will appear here/);
  assert.match(empty, /href="\/account"/);
  assert.equal(empty.includes("Review application"), false);
  assert.equal(empty.includes('role="alert"'), false);

  const error = renderToStaticMarkup(
    React.createElement(AdminSellerListPanel, {
      result: {
        status: "error",
        error: {
          code: "generic",
          message: "RAW_INTERNAL_ERROR secret-token seller_profiles",
        },
      },
    })
  );
  assert.match(error, /role="alert"/);
  assert.match(error, /Review queue temporarily unavailable/);
  assert.match(
    error,
    /We couldn&#x27;t load pending seller applications right now\. Please try again later\./
  );
  assert.match(error, /Back to account/);
  assert.equal(error.includes("No pending seller applications"), false);
  assert.equal(error.includes("RAW_INTERNAL_ERROR"), false);
  assert.equal(error.includes("secret-token"), false);
  assert.equal(error.includes("href=\"/admin/sellers/"), false);
  assertNoLeak(error);
});

test("admin list panel renders pending applications with safe review details and detail links", () => {
  const markup = renderToStaticMarkup(
    React.createElement(AdminSellerListPanel, {
      result: {
        status: "ok",
        applications: [
          pendingListItem(),
          pendingListItem({
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            businessName: "Second Shop",
            businessEmail: null,
            city: null,
            state: null,
            country: "India",
          }),
        ],
      },
    })
  );

  assert.match(markup, /2 pending/);
  assert.match(markup, /Sharma Traders/);
  assert.match(markup, /sales@sharmatraders\.in/);
  assert.match(markup, /Pune, Maharashtra, India/);
  assert.match(markup, /2 Jan 2026/);
  assert.match(markup, /href="\/admin\/sellers\/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"/);
  assert.match(markup, /Review application/);
  assert.match(markup, /Second Shop/);
  assert.match(markup, /Not provided/);
  assert.equal((markup.match(/>Pending</g) ?? []).length, 2);
  assert.equal((markup.match(/Review application/g) ?? []).length, 2);
  assert.equal(markup.includes("Approve"), false);
  assert.equal(markup.includes("Reject"), false);
  assertNoLeak(markup);
});

test("admin detail panel shows not_found and unavailable states distinctly and safely", () => {
  const notFound = renderToStaticMarkup(
    React.createElement(AdminSellerDetailPanel, {
      result: { status: "not_found" },
    })
  );
  assert.match(notFound, /Seller application not found/);
  assert.match(
    notFound,
    /We couldn&#x27;t find a seller application with that identifier\./
  );
  assert.match(notFound, /href="\/admin\/sellers"/);
  assert.equal(notFound.includes("Application temporarily unavailable"), false);
  assert.equal(notFound.includes('role="alert"'), false);

  const error = renderToStaticMarkup(
    React.createElement(AdminSellerDetailPanel, {
      result: {
        status: "error",
        error: {
          code: "network",
          message: "RAW_INTERNAL_ERROR secret-token fetch failed",
        },
      },
    })
  );
  assert.match(error, /role="alert"/);
  assert.match(error, /Application temporarily unavailable/);
  assert.match(
    error,
    /We couldn&#x27;t load this seller application right now\. Please try again later\./
  );
  assert.match(error, /Back to pending applications/);
  assert.equal(error.includes("Seller application not found"), false);
  assert.equal(error.includes("Approval application"), false);
  assertNoLeak(error);
});

test("admin detail panel renders all required business review details for a pending application", () => {
  const reviewActions = React.createElement(
    "div",
    { "data-testid": "review-actions" },
    "Decision controls",
  );
  const markup = renderToStaticMarkup(
    React.createElement(AdminSellerDetailPanel, {
      result: { status: "found", application: sellerApplication() },
      reviewActions,
    })
  );

  assert.match(markup, /Sharma Traders/);
  assert.match(markup, /Submitted 2 Jan 2026/);
  assert.match(markup, />Pending</);
  assert.match(markup, /Business details/);
  for (const label of [
    "Business name",
    "Business email",
    "Business phone",
    "GSTIN",
    "PAN",
    "Business description",
    "Address line 1",
    "Address line 2",
    "City",
    "State",
    "PIN code",
    "Country",
  ]) {
    assert.match(markup, new RegExp(label), label);
  }
  for (const value of [
    "sales@sharmatraders.in",
    "+91 98765 43210",
    "27AAPFU0939F1ZV",
    "AAPFU0939F",
    "12 MG Road",
    "Suite 4",
    "Pune",
    "Maharashtra",
    "411001",
    "India",
  ]) {
    assert.match(markup, new RegExp(value.replace(/[+]/g, "\\+")), value);
  }
  assert.match(markup, /Quality goods/);
  assert.match(markup, /Since 2010/);
  assert.match(markup, /Review decision/);
  assert.match(markup, /Decision controls/);
  assert.match(markup, /data-testid="review-actions"/);
  assert.match(markup, /href="\/admin\/sellers"/);
  assert.equal(markup.includes("Application already processed"), false);
  assert.equal(markup.includes("Review actions are temporarily unavailable"), false);
  assertNoLeak(markup);
});

test("admin detail panel renders fallback when pending actions are not supplied", () => {
  const markup = renderToStaticMarkup(
    React.createElement(AdminSellerDetailPanel, {
      result: { status: "found", application: sellerApplication() },
    })
  );
  assert.match(markup, /Review actions are temporarily unavailable/);
  assert.match(markup, /role="alert"/);
});

test("processed applications are read-only and never show review controls", () => {
  const statuses = ["approved", "rejected", "suspended"];
  for (const approvalStatus of statuses) {
    const markup = renderToStaticMarkup(
      React.createElement(AdminSellerDetailPanel, {
        result: {
          status: "found",
          application: sellerApplication({
            approvalStatus,
            rejectionReason:
              approvalStatus === "rejected" ? "Missing PAN details" : null,
            approvedAt:
              approvalStatus === "approved"
                ? "2026-01-03T00:00:00.000Z"
                : null,
          }),
        },
        reviewActions: React.createElement(
          "button",
          { type: "submit" },
          "MUST_NOT_RENDER_ACTION"
        ),
      })
    );

    assert.match(markup, /Application already processed/, approvalStatus);
    assert.match(
      markup,
      new RegExp(`This application is ${approvalStatus} and can no longer`),
      approvalStatus
    );
    assert.equal(markup.includes("MUST_NOT_RENDER_ACTION"), false, approvalStatus);
    assert.equal(markup.includes("Review decision"), true, approvalStatus);
    assert.equal(markup.includes(">Approve application<"), false, approvalStatus);
    assert.equal(markup.includes(">Reject application<"), false, approvalStatus);

    if (approvalStatus === "rejected") {
      assert.match(markup, /Rejection reason/);
      assert.match(markup, /Missing PAN details/);
    } else {
      assert.equal(markup.includes("Rejection reason"), false, approvalStatus);
    }
    if (approvalStatus === "approved") {
      assert.match(markup, /3 Jan 2026/);
    }
    assertNoLeak(markup);
  }
});

test("pending detail handles missing optional fields with safe placeholders", () => {
  const markup = renderToStaticMarkup(
    React.createElement(AdminSellerDetailPanel, {
      result: {
        status: "found",
        application: sellerApplication({
          businessDescription: null,
          businessEmail: null,
          businessPhone: null,
          gstin: null,
          panNumber: null,
          addressLine1: null,
          addressLine2: null,
          city: null,
          state: null,
          postalCode: null,
        }),
      },
    })
  );
  assert.equal((markup.match(/Not provided/g) ?? []).length, 10);
  assert.match(markup, /Not approved/);
});

test("review actions form exposes approve and reject controls with validated reason field", () => {
  const markup = renderActions();
  assert.match(markup, /Approve application/);
  assert.match(markup, /Reject application/);
  assert.match(markup, /name="rejectionReason"/);
  assert.match(markup, /required=""/);
  assert.match(markup, /minLength="3"/i);
  assert.match(markup, /maxLength="500"/i);
  assert.match(markup, /Rejection reason/);
  assert.match(markup, /Enter 3 to/);
  assert.match(markup, /500 characters/);
  assert.match(markup, /aria-describedby="[^"]+"/);
  assert.equal(markup.includes("Approving application"), false);
  assert.equal(markup.includes("Rejecting application"), false);
  assert.equal(markup.includes('role="alert"'), false);
  assert.equal(markup.includes("saved"), false);

  const filled = renderActions({ reason: "Missing PAN details" });
  assert.match(filled, /Missing PAN details/);

  const source = fs.readFileSync(ACTIONS_COMPONENT_PATH, "utf8");
  assert.match(source, /^"use client";/);
  assert.match(source, /useActionState/);
  assert.match(source, /useState/);
  assert.match(source, /FormMessage/);
  assert.match(source, /AuthSubmitButton/);
  assert.equal(source.includes("service_role"), false);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(source.includes("@supabase/"), false);
  assert.equal(source.includes("getSession"), false);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("sessionStorage"), false);
  assert.equal(source.includes("dangerouslySetInnerHTML"), false);
});

test("review actions display pending state and disable both decisions", () => {
  for (const pending of [
    { approvePending: true, rejectPending: false, label: "Approving application" },
    { approvePending: false, rejectPending: true, label: "Rejecting application" },
    { approvePending: true, rejectPending: true, label: "Approving application" },
  ]) {
    const markup = renderActions(pending);
    assert.match(markup, new RegExp(`aria-busy="true"`), pending.label);
    assert.match(markup, new RegExp(pending.label), pending.label);
    assert.match(markup, /disabled=""/, pending.label);
    assert.equal((markup.match(/disabled=""/g) ?? []).length >= 2, true, pending.label);
  }
});

test("review actions show safe success state without further action forms", () => {
  const approved = renderActions({
    approveState: {
      status: "success",
      code: "application_approved",
      message: "The seller application has been approved.",
      approvalStatus: "approved",
    },
  });
  assert.match(approved, /role="status"/);
  assert.match(approved, /The seller application has been approved\./);
  assert.match(approved, /href="\/admin\/sellers"/);
  assert.match(approved, /can no longer be changed from this page/);
  assert.equal(approved.includes("name=\"rejectionReason\""), false);
  assert.equal(approved.includes(">Approve application<"), false);
  assert.equal(approved.includes(">Reject application<"), false);

  const rejected = renderActions({
    rejectState: {
      status: "success",
      code: "application_rejected",
      message: "The seller application has been rejected.",
      approvalStatus: "rejected",
    },
  });
  assert.match(rejected, /The seller application has been rejected\./);
  assert.equal(rejected.includes("name=\"rejectionReason\""), false);
});

test("review actions render safe approve and reject errors with field-level reason validation", () => {
  const approveError = renderActions({
    approveState: {
      status: "error",
      code: "not_pending",
      message: "Only pending seller applications can be reviewed.",
    },
  });
  assert.match(approveError, /role="alert"/);
  assert.match(approveError, /Only pending seller applications can be reviewed\./);
  assert.match(approveError, /name="rejectionReason"/);

  const rejectError = renderActions({
    rejectState: {
      status: "error",
      code: "validation",
      message: "Enter a reason for rejecting this application.",
      errors: {
        rejectionReason: "Enter a reason for rejecting this application.",
      },
    },
  });
  assert.match(rejectError, /role="alert"/);
  assert.match(rejectError, /Enter a reason for rejecting this application\./);
  assert.match(rejectError, /aria-invalid="true"/);
  assert.match(rejectError, /aria-describedby="[^"]*error/);
  assert.match(rejectError, />Reject application</);

  const unknown = renderActions({
    approveState: {
      status: "error",
      code: "generic",
      message: "Something went wrong. Please try again.",
    },
    rejectState: {
      status: "error",
      code: "network",
      message: "We couldn't reach the server. Please try again.",
    },
  });
  assert.match(unknown, /Something went wrong\. Please try again\./);
  assert.match(
    unknown,
    /We couldn&#x27;t reach the server\. Please try again\./
  );
  assertNoLeak(unknown);
});

test("header shows Admin Dashboard only to authenticated administrators at both breakpoints", () => {
  const adminDesktop = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "desktop",
      isAuthenticated: true,
      isAdmin: true,
    })
  );
  assert.match(adminDesktop, /href="\/admin\/sellers"/);
  assert.match(adminDesktop, /Admin Dashboard/);
  assert.match(adminDesktop, /href="\/account"/);
  assert.match(adminDesktop, /My Account/);
  assert.equal(adminDesktop.includes("Sign In"), false);

  const adminMobile = renderToStaticMarkup(
    React.createElement(HeaderAccountLink, {
      variant: "mobile",
      isAuthenticated: true,
      isAdmin: true,
    })
  );
  assert.match(adminMobile, /href="\/admin\/sellers"/);
  assert.match(adminMobile, /Admin Dashboard/);
  assert.match(adminMobile, /href="\/account"/);
  assert.match(adminMobile, /My Account/);

  for (const props of [
    { variant: "desktop", isAuthenticated: true, isAdmin: false },
    { variant: "mobile", isAuthenticated: true, isAdmin: false },
    { variant: "desktop", isAuthenticated: true },
    { variant: "mobile", isAuthenticated: true },
    { variant: "desktop", isAuthenticated: true, isAdmin: "admin" },
    { variant: "desktop", isAuthenticated: false, isAdmin: true },
    { variant: "mobile", isAuthenticated: false, isAdmin: true },
    { variant: "desktop", isAuthenticated: false, isAdmin: false },
  ]) {
    const markup = renderToStaticMarkup(
      React.createElement(HeaderAccountLink, props)
    );
    assert.equal(
      markup.includes("/admin"),
      false,
      JSON.stringify(props)
    );
    assert.equal(markup.includes("Admin Dashboard"), false, JSON.stringify(props));
    const expectedHref = props.isAuthenticated ? "/account" : "/login";
    assert.match(markup, new RegExp(`href="${expectedHref}"`));
  }
});

test("header server slots verify profile role and keep session reads behind Suspense", () => {
  const serverSource = fs.readFileSync(HEADER_SERVER_PATH, "utf8");
  assert.match(
    serverSource,
    /import\s*\{[^}]*getCurrentProfile[^}]*getCurrentUser[^}]*\}\s*from\s*["']\.\.\/\.\.\/lib\/auth\/dal["']/
  );
  assert.match(serverSource, /cache\(getCurrentProfile\)/);
  assert.match(serverSource, /profile\?\.role === "admin"/);
  assert.equal((serverSource.match(/<Suspense\b/g) ?? []).length, 2);
  assert.match(serverSource, /getCurrentProfile/);
  assert.equal(serverSource.includes("service_role"), false);
  assert.equal(serverSource.includes("@supabase/"), false);

  // Existing customer/seller header navigation is preserved alongside the
  // conditionally rendered admin link.
  const clientSource = fs.readFileSync(HEADER_CLIENT_PATH, "utf8");
  assert.match(clientSource, /const adminLink =[\s\S]*isAuthenticated === true && isAdmin === true/);
  assert.equal((clientSource.match(/href="\/seller\/apply"/g) ?? []).length, 3);
  assert.equal((clientSource.match(/href="\/admin\/sellers"/g) ?? []).length, 2);
  assert.match(clientSource, /isAuthenticated\s*\?\s*["']\/account["']\s*:\s*["']\/login["']/);
  assert.equal(clientSource.includes("service_role"), false);
  assert.equal(clientSource.includes("@supabase/"), false);
});

test("admin DAL default dependencies use the existing admin DAL and server client", async () => {
  // A malformed injected profile must not trigger any client or database work.
  let clientCalls = 0;
  const dal = createAdminSellerReviewDal({
    async requireAdmin() {
      return { id: ADMIN_ID, fullName: "Regular", role: "customer" };
    },
    async createClient() {
      clientCalls += 1;
      throw new Error("must not be called");
    },
  });

  const listResult = await dal.listPendingSellerApplications();
  assert.equal(listResult.status, "error");
  assert.equal(listResult.error.code, "forbidden");
  const detailResult = await dal.getSellerApplicationForAdmin(SELLER_ID);
  assert.equal(detailResult.status, "error");
  assert.equal(detailResult.error.code, "forbidden");
  assert.equal(clientCalls, 0);
});
