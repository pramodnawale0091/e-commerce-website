import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Header from "../../components/header";
import Footer from "../../components/footer";
import { requireUser } from "../../../lib/auth/dal";
import {
  SELLER_APPROVAL_STATUSES,
  getCurrentSellerApplication,
  type SellerApplicationLookupResult,
  type SellerApprovalStatus,
} from "../../../lib/seller/dal";

export const metadata: Metadata = {
  title: "Seller Application Status | ShopSphere",
  description: "View the status of your ShopSphere seller application.",
};

interface SellerStatusCopy {
  readonly label: string;
  readonly heading: string;
  readonly message: string;
  readonly badgeClassName: string;
}

const STATUS_COPY: Readonly<Record<SellerApprovalStatus, SellerStatusCopy>> = {
  pending: {
    label: "Pending",
    heading: "Application submitted",
    message:
      "Your seller application has been submitted and is awaiting review.",
    badgeClassName:
      "border-amber-200 bg-amber-50 text-amber-800",
  },
  approved: {
    label: "Approved",
    heading: "Application approved",
    message:
      "Your seller application has been approved and seller access is available.",
    badgeClassName:
      "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  rejected: {
    label: "Rejected",
    heading: "Application rejected",
    message: "Your seller application was rejected.",
    badgeClassName:
      "border-rose-200 bg-rose-50 text-rose-700",
  },
  suspended: {
    label: "Suspended",
    heading: "Seller account suspended",
    message:
      "Your seller account is currently suspended. Please contact ShopSphere support for assistance.",
    badgeClassName:
      "border-slate-300 bg-slate-100 text-slate-700",
  },
};

export type SellerStatusResolution =
  | {
      readonly kind: "application";
      readonly approvalStatus: SellerApprovalStatus;
      readonly rejectionReason: string | null;
    }
  | { readonly kind: "not_found" }
  | { readonly kind: "error" };

const PRIMARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const SECONDARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

function isSellerApprovalStatus(
  value: unknown
): value is SellerApprovalStatus {
  return (
    typeof value === "string" &&
    (SELLER_APPROVAL_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Converts the seller DAL result into a display decision for the authenticated
 * owner. Missing, malformed, foreign, and error outcomes never expose
 * application details, and a rejection reason is only retained for a rejected
 * application owned by the verified user.
 */
export function resolveSellerStatusView(
  lookup: SellerApplicationLookupResult | unknown,
  userId: string
): SellerStatusResolution {
  if (
    !lookup ||
    typeof lookup !== "object" ||
    typeof userId !== "string" ||
    userId.trim() === ""
  ) {
    return { kind: "error" };
  }

  const record = lookup as Record<string, unknown>;
  if (record.status === "error") {
    return { kind: "error" };
  }
  if (record.status === "not_found") {
    return { kind: "not_found" };
  }
  if (record.status !== "found") {
    return { kind: "error" };
  }

  const application = record.application;
  if (
    !application ||
    typeof application !== "object" ||
    Array.isArray(application)
  ) {
    return { kind: "error" };
  }

  const app = application as Record<string, unknown>;
  if (
    app.id !== userId ||
    !isSellerApprovalStatus(app.approvalStatus)
  ) {
    return { kind: "error" };
  }

  const rejectionReason =
    app.approvalStatus === "rejected" &&
    typeof app.rejectionReason === "string" &&
    app.rejectionReason.trim() !== ""
      ? app.rejectionReason.trim()
      : null;

  return {
    kind: "application",
    approvalStatus: app.approvalStatus,
    rejectionReason,
  };
}

export interface SellerStatusPanelProps {
  readonly resolution: SellerStatusResolution;
}

/**
 * Renders only the application status and, for a rejected application, the
 * rejection reason. Private KYC fields are never accepted or displayed.
 */
export function SellerStatusPanel({ resolution }: SellerStatusPanelProps) {
  if (resolution.kind === "not_found") {
    return (
      <section className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application status
        </h1>
        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            No seller application found
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            You haven&apos;t submitted a seller application for this account
            yet. Apply when you&apos;re ready to start selling on ShopSphere.
          </p>
        </div>
        <div className="mt-6">
          <Link href="/seller/apply" className={PRIMARY_LINK_CLASS_NAME}>
            Apply to become a seller
          </Link>
        </div>
      </section>
    );
  }

  if (resolution.kind === "error") {
    return (
      <section className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application status
        </h1>
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4"
        >
          <h2 className="text-base font-semibold text-rose-900">
            Status temporarily unavailable
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-rose-800">
            We couldn&apos;t load your seller application status right now.
            Please try again later.
          </p>
        </div>
        <div className="mt-6">
          <Link href="/account" className={SECONDARY_LINK_CLASS_NAME}>
            Back to account
          </Link>
        </div>
      </section>
    );
  }

  const copy = STATUS_COPY[resolution.approvalStatus];

  return (
    <section className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application status
        </h1>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${copy.badgeClassName}`}
        >
          {copy.label}
        </span>
      </div>

      <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <h2 className="text-base font-semibold text-[#0F172A]">
          {copy.heading}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#475569]">
          {copy.message}
        </p>
      </div>

      {resolution.approvalStatus === "rejected" ? (
        <div
          aria-labelledby="seller-rejection-reason-heading"
          className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4"
        >
          <h2
            id="seller-rejection-reason-heading"
            className="text-sm font-semibold text-rose-900"
          >
            Reason for rejection
          </h2>
          <p className="mt-2 break-words text-sm leading-relaxed text-rose-800">
            {resolution.rejectionReason ??
              "No additional reason was provided."}
          </p>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/account" className={SECONDARY_LINK_CLASS_NAME}>
          Back to account
        </Link>
        <Link href="/products" className={SECONDARY_LINK_CLASS_NAME}>
          Continue shopping
        </Link>
      </div>
    </section>
  );
}

function SellerStatusFallback() {
  return (
    <div
      className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading seller application status"
    >
      <div className="h-8 w-2/3 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-5 space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <div className="h-4 w-1/3 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
        <div className="h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      </div>
      <div className="mt-6 h-10 w-40 rounded-full bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
    </div>
  );
}

async function SellerStatusContent() {
  const user = await requireUser("/seller/status");

  let lookup: SellerApplicationLookupResult;
  try {
    lookup = await getCurrentSellerApplication();
  } catch {
    return <SellerStatusPanel resolution={{ kind: "error" }} />;
  }

  const resolution = resolveSellerStatusView(lookup, user.id);
  return <SellerStatusPanel resolution={resolution} />;
}

export default function SellerStatusPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<SellerStatusFallback />}>
            <SellerStatusContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
