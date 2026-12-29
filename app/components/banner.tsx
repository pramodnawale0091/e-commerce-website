import Link from "next/link";
import { ArrowRightIcon, ShieldCheckIcon, TagIcon, TruckIcon } from "./icons";

export default function Banner() {
  return (
    <section id="deals" className="scroll-mt-44 md:scroll-mt-40 bg-white py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[28px] border border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF] via-[#EBF3FF] to-[#F8FAFC] p-6 sm:p-10 lg:p-14">
          {/* Decorative soft blue rings */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full border-[40px] border-blue-200/40"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -bottom-24 h-64 w-64 rounded-full bg-blue-200/35 blur-3xl"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] shadow-xs">
                <TagIcon className="h-3.5 w-3.5" />
                <span>Seasonal Marketplace Savings</span>
              </span>

              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-[-0.025em] leading-[1.1] text-[#0F172A]">
                Big Deals. Better Shopping.
              </h2>

              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#475569]">
                Save up to 42% on curated picks across Electronics, Fashion, Home
                &amp; Living, Beauty, and more. Every offer is sourced directly from
                trusted ShopSphere sellers with transparent pricing and easy returns.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 rounded-full bg-[#2563EB] px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8] transition-all"
                >
                  <span>Shop Now</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <span className="text-xs sm:text-sm font-medium text-[#64748B]">
                  New seller deals refreshed weekly
                </span>
              </div>
            </div>

            {/* Right Clean Light Deal Cards */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              <div className="col-span-2 rounded-2xl border border-[#DBEAFE] bg-white p-5 shadow-sm shadow-blue-900/5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                    Audio &amp; Wearables
                  </p>
                  <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#0F172A]">
                    Up to 42% Off
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Verified electronics sellers
                  </p>
                </div>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                  <TagIcon className="h-6 w-6" />
                </span>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 shadow-sm shadow-blue-900/5 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  <TruckIcon className="h-4.5 w-4.5" />
                </span>
                <p className="mt-3 text-sm font-bold text-[#0F172A]">
                  Free Delivery
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  On orders above ₹499
                </p>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 shadow-sm shadow-blue-900/5 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  <ShieldCheckIcon className="h-4.5 w-4.5" />
                </span>
                <p className="mt-3 text-sm font-bold text-[#0F172A]">
                  Buyer Protection
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  7-day easy returns
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
