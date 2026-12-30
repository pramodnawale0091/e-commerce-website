import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import Footer from "../../../components/footer";
import Header from "../../../components/header";
import SellerReviewActions from "../../../components/admin/seller-review-actions";
import {
  approveSellerApplicationAction,
  rejectSellerApplicationAction,
} from "../../../../lib/admin/seller-review-actions";
import type { AdminSellerLookupResult } from "../../../../lib/admin/seller-review-dal";
import { getSellerApplicationForAdmin } from "../../../../lib/admin/seller-review-dal";
import { formatAdminSellerDate } from "../../../../lib/admin/seller-review-format";
import { requireRole } from "../../../../lib/auth/dal";
import type { SellerApprovalStatus } from "../../../../lib/seller/dal";
import { mapSellerError } from "../../../../lib/seller/errors";

// The route has no static params and renders an auth-aware admin shell. Allow
// the dynamic segment to block instead of prerendering the client header's
// usePathname() outside a Suspense boundary.
export const instant = false;

export const metadata: Metadata = {
  title: "Review Seller Application | ShopSphere Admin",
  description: "Review a ShopSphere seller application.",
};

const SECONDARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const STATUS_BADGE_CLASS_NAMES: Readonly<Record<SellerApprovalStatus, string>> =
  {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
    rejected: "border-rose-200 bg-rose-50 text-rose-700",
    suspended: "border-slate-300 bg-slate-100 text-slate-700",
  };

const STATUS_LABELS: Readonly<Record<SellerApprovalStatus, string>> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

function AdminSellerDetailFallback() {
  return (
    <div
      className="mx-auto w-full max-w-4xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading seller application"
    >
      <div className="h-8 w-2/3 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-1/2 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {["name", "email", "phone", "gstin"].map((field) => (
          <div key={field} className="space-y-1.5">
            <div className="h-3 w-1/3 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-2/3 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div className="mt-8 h-11 w-full rounded-full bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
    </div>
  );
}

interface DetailItemProps {
  readonly label: string;
  readonly children: ReactNode;
}

function DetailItem({ label, children }: DetailItemProps) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B]">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-[#0F172A]">{children}</dd>
    </div>
  );
}

export interface AdminSellerDetailPanelProps {
  readonly result: AdminSellerLookupResult;
  readonly reviewActions?: ReactNode;
}

export function AdminSellerDetailPanel({
  result,
  reviewActions,
}: AdminSellerDetailPanelProps) {
  if (result.status === "not_found") {
    return (
      <section className="mx-auto w-full max-w-4xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application review
        </h1>
        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Seller application not found
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            We couldn&apos;t find a seller application with that identifier.
          </p>
        </div>
        <div className="mt-6">
          <Link href="/admin/sellers" className={SECONDARY_LINK_CLASS_NAME}>
            Back to pending applications
          </Link>
        </div>
      </section>
    );
  }

  if (result.status === "error") {
    return (
      <section className="mx-auto w-full max-w-4xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application review
        </h1>
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4"
        >
          <h2 className="text-base font-semibold text-rose-900">
            Application temporarily unavailable
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-rose-800">
            We couldn&apos;t load this seller application right now. Please try
            again later.
          </p>
        </div>
        <div className="mt-6">
          <Link href="/admin/sellers" className={SECONDARY_LINK_CLASS_NAME}>
            Back to pending applications
          </Link>
        </div>
      </section>
    );
  }

  const application = result.application;
  const isPending = application.approvalStatus === "pending";
  const statusLabel = STATUS_LABELS[application.approvalStatus];

  return (
    <section className="mx-auto w-full max-w-4xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/sellers"
          className="text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          ← Back to pending applications
        </Link>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_BADGE_CLASS_NAMES[application.approvalStatus]}`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="mt-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
          Admin Review
        </span>
        <h1 className="mt-4 break-words text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          {application.businessName}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
          Submitted {formatAdminSellerDate(application.createdAt)}
        </p>
      </div>

      <section
        aria-labelledby="admin-business-details-heading"
        className="mt-8 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <h2
          id="admin-business-details-heading"
          className="text-base font-semibold text-[#0F172A]"
        >
          Business details
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <DetailItem label="Business name">
            {application.businessName}
          </DetailItem>
          <DetailItem label="Business email">
            {application.businessEmail ?? "Not provided"}
          </DetailItem>
          <DetailItem label="Business phone">
            {application.businessPhone ?? "Not provided"}
          </DetailItem>
          <DetailItem label="GSTIN">
            {application.gstin ?? "Not provided"}
          </DetailItem>
          <DetailItem label="PAN">
            {application.panNumber ?? "Not provided"}
          </DetailItem>
          <div className="sm:col-span-2">
            <DetailItem label="Business description">
              {application.businessDescription ? (
                <span className="whitespace-pre-line">
                  {application.businessDescription}
                </span>
              ) : (
                "Not provided"
              )}
            </DetailItem>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="admin-business-address-heading"
        className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <h2
          id="admin-business-address-heading"
          className="text-base font-semibold text-[#0F172A]"
        >
          Business address
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <DetailItem label="Address line 1">
            {application.addressLine1 ?? "Not provided"}
          </DetailItem>
          <DetailItem label="Address line 2">
            {application.addressLine2 ?? "Not provided"}
          </DetailItem>
          <DetailItem label="City">
            {application.city ?? "Not provided"}
          </DetailItem>
          <DetailItem label="State">
            {application.state ?? "Not provided"}
          </DetailItem>
          <DetailItem label="PIN code">
            {application.postalCode ?? "Not provided"}
          </DetailItem>
          <DetailItem label="Country">{application.country}</DetailItem>
        </dl>
      </section>

      <section
        aria-labelledby="admin-application-status-heading"
        className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <h2
          id="admin-application-status-heading"
          className="text-base font-semibold text-[#0F172A]"
        >
          Application status
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <DetailItem label="Current status">{statusLabel}</DetailItem>
          <DetailItem label="Submitted">
            {formatAdminSellerDate(application.createdAt)}
          </DetailItem>
          <DetailItem label="Approved on">
            {application.approvedAt
              ? formatAdminSellerDate(application.approvedAt)
              : "Not approved"}
          </DetailItem>
        </dl>
        {application.approvalStatus === "rejected" ? (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3">
            <h3 className="text-sm font-semibold text-rose-900">
              Rejection reason
            </h3>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-rose-800">
              {application.rejectionReason?.trim() ||
                "No additional reason was provided."}
            </p>
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="admin-decision-heading"
        className="mt-8 border-t border-[#E2E8F0] pt-6"
      >
        <h2
          id="admin-decision-heading"
          className="text-base font-semibold text-[#0F172A]"
        >
          Review decision
        </h2>
        {isPending ? (
          <>
            <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
              Approve or reject this pending seller application. Decisions
              cannot be changed once saved.
            </p>
            <div className="mt-4">
              {reviewActions ?? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
                >
                  Review actions are temporarily unavailable. Please refresh the
                  page.
                </div>
              )}
            </div>
          </>
        ) : (
          <div
            role="status"
            className="mt-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
          >
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Application already processed
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-[#475569]">
              This application is {statusLabel.toLowerCase()} and can no longer
              be modified.
            </p>
          </div>
        )}
      </section>
    </section>
  );
}

interface AdminSellerDetailPageProps {
  readonly params: Promise<{ id: string }>;
}

async function AdminSellerDetailContent({
  params,
}: AdminSellerDetailPageProps) {
  const resolved = await params;
  const requestedId =
    typeof resolved?.id === "string" ? resolved.id.trim() : "";
  const nextPath = requestedId
    ? `/admin/sellers/${encodeURIComponent(requestedId)}`
    : "/admin/sellers";

  await requireRole("admin", nextPath);

  let result: AdminSellerLookupResult;
  try {
    result = await getSellerApplicationForAdmin(requestedId);
  } catch {
    result = { status: "error", error: mapSellerError(undefined) };
  }

  let reviewActions: ReactNode = null;
  if (
    result.status === "found" &&
    result.application.approvalStatus === "pending"
  ) {
    const approveAction = approveSellerApplicationAction.bind(
      null,
      result.application.id
    );
    const rejectAction = rejectSellerApplicationAction.bind(
      null,
      result.application.id
    );
    reviewActions = (
      <SellerReviewActions
        approveAction={approveAction}
        rejectAction={rejectAction}
      />
    );
  }

  return (
    <AdminSellerDetailPanel result={result} reviewActions={reviewActions} />
  );
}

export default function AdminSellerDetailPage({
  params,
}: AdminSellerDetailPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<AdminSellerDetailFallback />}>
            <AdminSellerDetailContent params={params} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
