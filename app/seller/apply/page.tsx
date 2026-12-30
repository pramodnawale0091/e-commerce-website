import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Header from "../../components/header";
import Footer from "../../components/footer";
import SellerApplicationForm from "../../components/seller/seller-application-form";
import { requireUser } from "../../../lib/auth/dal";
import { submitSellerApplicationAction } from "../../../lib/seller/actions";

export const metadata: Metadata = {
  title: "Become a Seller | ShopSphere",
  description:
    "Apply to become a ShopSphere seller and reach customers across India.",
};

function SellerApplyFallback() {
  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading seller application form"
    >
      <div className="h-8 w-1/2 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {["business", "email", "phone", "gstin"].map((field) => (
          <div key={field} className="space-y-1.5">
            <div className="h-4 w-1/3 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
            <div className="h-11 w-full rounded-xl bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div className="mt-8 h-11 w-full rounded-full bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
    </div>
  );
}

async function SellerApplyContent() {
  await requireUser("/seller/apply");

  return (
    <section className="mx-auto w-full max-w-3xl rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
          Seller Onboarding
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Apply to sell on ShopSphere
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
          Share your business and address details to submit a seller
          application for review.
        </p>
        <p className="mt-3 text-sm text-[#64748B]">
          Already applied?{" "}
          <Link
            href="/seller/status"
            className="rounded-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            Check your application status
          </Link>
        </p>
      </div>

      <div className="mt-8">
        <SellerApplicationForm
          submitAction={submitSellerApplicationAction}
        />
      </div>
    </section>
  );
}

export default function SellerApplyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<SellerApplyFallback />}>
            <SellerApplyContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
