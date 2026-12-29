"use client";

import { useMarketplace } from "./marketplace-context";
import {
  ArrowRightIcon,
  PackageIcon,
  StoreIcon,
  TrendingUpIcon,
  UsersIcon,
} from "./icons";

const SELLER_BENEFITS = [
  {
    icon: UsersIcon,
    title: "Reach more customers",
    description:
      "Put your storefront in front of high-intent shoppers discovering new brands across India every day.",
  },
  {
    icon: PackageIcon,
    title: "Manage your products",
    description:
      "List items, organize categories, update inventory, and set seasonal discounts from one clean workspace.",
  },
  {
    icon: TrendingUpIcon,
    title: "Track your sales",
    description:
      "Monitor orders, bestsellers, and revenue growth with clear visual summaries at a glance.",
  },
];

const SALES_BARS = [
  { label: "Mon", height: "42%" },
  { label: "Tue", height: "58%" },
  { label: "Wed", height: "50%" },
  { label: "Thu", height: "74%" },
  { label: "Fri", height: "66%" },
  { label: "Sat", height: "90%" },
  { label: "Sun", height: "78%" },
];

export default function SellerPromo() {
  const { openNotice } = useMarketplace();

  return (
    <section
      id="seller"
      className="scroll-mt-44 md:scroll-mt-40 bg-[#F8FAFC] py-14 sm:py-20 border-t border-[#E2E8F0]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
          {/* Left Content */}
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
              <StoreIcon className="h-3.5 w-3.5" />
              <span>For Brands &amp; Independent Sellers</span>
            </span>

            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.12] text-[#0F172A]">
              Grow Your Business With ShopSphere
            </h2>

            <p className="text-sm sm:text-base leading-relaxed text-[#64748B]">
              Launch your storefront alongside thousands of thriving merchants.
              Whether you&apos;re a local craft brand or a scaling retail business,
              ShopSphere gives you simple tools to reach buyers nationwide.
            </p>

            <div className="space-y-4 pt-1">
              {SELLER_BENEFITS.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="flex items-start gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 transition-all hover:border-[#93C5FD] hover:shadow-sm"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-[15px] font-semibold text-[#0F172A]">
                      {title}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#64748B]">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  openNotice({
                    tag: "Seller Onboarding",
                    title: "Seller Registration Coming Soon",
                    message:
                      "Seller storefront signup and onboarding forms are not connected yet. Once backend services are ready, merchants will be able to apply directly from this section.",
                  })
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#2563EB] px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8] transition-all"
              >
                <span>Become a Seller</span>
                <ArrowRightIcon className="h-4 w-4" />
              </button>
              <span className="text-xs sm:text-sm text-[#64748B]">
                Zero upfront listing fees
              </span>
            </div>
          </div>

          {/* Right Light Seller Dashboard Preview Card (Static UI Illustration) */}
          <div className="lg:col-span-6 min-w-0">
            <div className="overflow-hidden rounded-[28px] border border-[#E2E8F0] bg-white p-4 sm:p-7 shadow-xl shadow-slate-900/5">
              {/* Top Window Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                    <StoreIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Seller Overview
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Weekly performance snapshot
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                  +24.8% growth
                </span>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 my-5">
                <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 sm:p-3.5">
                  <p className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate">
                    Weekly Sales
                  </p>
                  <p className="mt-1 text-base sm:text-xl font-bold text-[#0F172A] truncate">
                    ₹1.48L
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 sm:p-3.5">
                  <p className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate">
                    Orders
                  </p>
                  <p className="mt-1 text-base sm:text-xl font-bold text-[#0F172A]">
                    312
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 sm:p-3.5">
                  <p className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate">
                    Store Rating
                  </p>
                  <p className="mt-1 text-base sm:text-xl font-bold text-[#2563EB]">
                    4.9 ★
                  </p>
                </div>
              </div>

              {/* Clean Light Bar Chart Preview */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
                <div className="flex items-center justify-between mb-4">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Revenue Trend
                  </p>
                  <span className="text-[11px] font-medium text-[#64748B]">
                    Last 7 days
                  </span>
                </div>
                <div className="flex items-end justify-between gap-2.5 h-36 pt-2">
                  {SALES_BARS.map((bar, index) => (
                    <div
                      key={bar.label}
                      className="flex flex-1 flex-col items-center gap-2 h-full justify-end"
                    >
                      <div
                        className={`w-full max-w-[36px] rounded-t-lg transition-all ${
                          index === 5
                            ? "bg-[#2563EB]"
                            : "bg-blue-200 hover:bg-blue-300"
                        }`}
                        style={{ height: bar.height }}
                      />
                      <span className="text-[11px] font-medium text-[#64748B]">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Mini Store Status Rows */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                  <span className="text-xs font-medium text-[#475569]">
                    Active Products
                  </span>
                  <span className="text-xs font-bold text-[#0F172A]">
                    128 listed
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                  <span className="text-xs font-medium text-[#475569]">
                    On-time Dispatch
                  </span>
                  <span className="text-xs font-bold text-[#2563EB]">
                    99.2%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
