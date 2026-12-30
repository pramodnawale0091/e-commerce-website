import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Footer from "../../components/footer";
import Header from "../../components/header";
import { requireRole } from "../../../lib/auth/dal";
import type { AdminSellerListResult } from "../../../lib/admin/seller-review-dal";
import { listPendingSellerApplications } from "../../../lib/admin/seller-review-dal";
import { formatAdminSellerDate } from "../../../lib/admin/seller-review-format";
import { mapSellerError } from "../../../lib/seller/errors";

export const metadata: Metadata = {
  title: "Seller Applications | ShopSphere Admin",
  description: "Review pending ShopSphere seller applications.",
};

const SECONDARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

function AdminSellerListFallback() {
  return (
    <div
      className="mx-auto w-full max-w-5xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading pending seller applications"
    >
      <div className="h-8 w-1/2 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-8 space-y-3">
        {["one", "two", "three"].map((item) => (
          <div
            key={item}
            className="h-24 w-full rounded-2xl bg-[#F1F5F9] animate-pulse motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}

export interface AdminSellerListPanelProps {
  readonly result: AdminSellerListResult;
}

export function AdminSellerListPanel({ result }: AdminSellerListPanelProps) {
  if (result.status === "error") {
    return (
      <section className="mx-auto w-full max-w-5xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Seller application review
        </h1>
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4"
        >
          <h2 className="text-base font-semibold text-rose-900">
            Review queue temporarily unavailable
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-rose-800">
            We couldn&apos;t load pending seller applications right now. Please
            try again later.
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

  const applications = result.applications;

  if (applications.length === 0) {
    return (
      <section className="mx-auto w-full max-w-5xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
          Admin Review
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Pending seller applications
        </h1>
        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            No pending seller applications
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            New seller applications will appear here when they are submitted
            for review.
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

  return (
    <section className="mx-auto w-full max-w-5xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
        Admin Review
      </span>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Pending seller applications
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
            Review each application before approving or rejecting seller
            access.
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          {applications.length} pending
        </span>
      </div>

      <ul className="mt-8 space-y-3">
        {applications.map((application) => {
          const location = [
            application.city,
            application.state,
            application.country,
          ]
            .filter(
              (part): part is string =>
                typeof part === "string" && part.trim() !== ""
            )
            .join(", ");

          return (
            <li
              key={application.id}
              className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-base font-semibold text-[#0F172A]">
                      {application.businessName}
                    </h2>
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      Pending
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B]">
                        Business email
                      </dt>
                      <dd className="mt-0.5 break-words text-[#0F172A]">
                        {application.businessEmail ?? "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B]">
                        Location
                      </dt>
                      <dd className="mt-0.5 break-words text-[#0F172A]">
                        {location || "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B]">
                        Submitted
                      </dt>
                      <dd className="mt-0.5 text-[#0F172A]">
                        {formatAdminSellerDate(application.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
                <Link
                  href={`/admin/sellers/${application.id}`}
                  className={SECONDARY_LINK_CLASS_NAME}
                >
                  Review application
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function AdminSellersContent() {
  await requireRole("admin", "/admin/sellers");

  let result: AdminSellerListResult;
  try {
    result = await listPendingSellerApplications();
  } catch {
    result = { status: "error", error: mapSellerError(undefined) };
  }

  return <AdminSellerListPanel result={result} />;
}

export default function AdminSellersPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<AdminSellerListFallback />}>
            <AdminSellersContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
