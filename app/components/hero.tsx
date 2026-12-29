import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  HeadphonesIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
  StoreIcon,
  TruckIcon,
} from "./icons";

const TRUST_ITEMS = [
  {
    icon: TruckIcon,
    title: "Free Shipping",
    subtitle: "On orders above ₹499",
  },
  {
    icon: ShieldCheckIcon,
    title: "Secure Payments",
    subtitle: "100% protected checkout",
  },
  {
    icon: RotateCcwIcon,
    title: "Easy Returns",
    subtitle: "7-day hassle-free policy",
  },
  {
    icon: HeadphonesIcon,
    title: "24/7 Support",
    subtitle: "Dedicated buyer assistance",
  },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#F4F8FF] via-white to-white pt-6 pb-8 sm:pt-10 sm:pb-12">
      {/* Subtle decorative light-blue atmospheric washes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-blue-100/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-28 -left-24 h-72 w-72 rounded-full bg-sky-100/50 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Main Hero Card */}
        <div className="relative overflow-hidden rounded-[28px] border border-[#E2E8F0] bg-gradient-to-br from-white via-[#F8FAFC] to-[#EFF6FF] shadow-sm shadow-blue-900/5">
          {/* Fine geometric grid overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                "radial-gradient(#CBD5E1 0.9px, transparent 0.9px)",
              backgroundSize: "24px 24px",
              maskImage:
                "linear-gradient(to left, rgba(0,0,0,0.65), transparent 62%)",
            }}
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-6 p-5 sm:p-10 lg:p-14">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 space-y-5 sm:space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-white/90 px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-[#2563EB] shadow-xs">
                <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>India&apos;s Curated Multi-Vendor Marketplace</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] leading-[1.08] text-[#0F172A]">
                Discover Everything You{" "}
                <span className="relative inline-block text-[#2563EB]">
                  Love.
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-1 h-1.5 rounded-full bg-blue-200/80"
                  />
                </span>
              </h1>

              <p className="max-w-lg text-sm sm:text-lg leading-relaxed text-[#64748B]">
                Explore thousands of quality products from independent brands and
                verified sellers across India. Everyday essentials, curated design,
                and fast doorstep delivery — all in one marketplace.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <Link
                  href="/products"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2563EB] px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8] hover:shadow-lg hover:shadow-blue-600/25 transition-all"
                >
                  <span>Explore Products</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <a
                  href="#seller"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-7 py-3.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-all"
                >
                  <StoreIcon className="h-4 w-4" />
                  <span>Become a Seller</span>
                </a>
              </div>

              {/* Compact Marketplace Metrics */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-md pt-5 border-t border-[#E2E8F0]/90">
                <div className="min-w-0">
                  <p className="text-lg sm:text-2xl font-bold tracking-tight text-[#0F172A]">
                    50K+
                  </p>
                  <p className="text-[11px] sm:text-[13px] text-[#64748B] mt-0.5 leading-snug">
                    Curated products
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-2xl font-bold tracking-tight text-[#0F172A]">
                    2,500+
                  </p>
                  <p className="text-[11px] sm:text-[13px] text-[#64748B] mt-0.5 leading-snug">
                    Verified sellers
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-lg sm:text-2xl font-bold tracking-tight text-[#0F172A]">
                    4.8
                    <StarIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
                  </p>
                  <p className="text-[11px] sm:text-[13px] text-[#64748B] mt-0.5 leading-snug">
                    Shopper rating
                  </p>
                </div>
              </div>
            </div>

            {/* Right Curated Product Visual Showcase */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-[500px] sm:aspect-[5/4] flex flex-col sm:flex-row items-center justify-center gap-3.5">
                {/* Soft circular studio plinth */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 sm:inset-6 rounded-full bg-gradient-to-br from-blue-100/75 via-white to-sky-100/70 blur-xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden sm:block absolute h-[82%] w-[82%] rounded-full border border-blue-200/60 bg-white/60 backdrop-blur-xs"
                />

                {/* Primary Center Spotlight Card */}
                <div className="relative z-10 w-full max-w-[290px] sm:max-w-none sm:w-[54%] rounded-3xl border border-[#E2E8F0] bg-white p-3.5 shadow-xl shadow-blue-900/8">
                  <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#F1F5F9]">
                    <Image
                      src="/images/product-headphones.jpg"
                      alt="Matte white and silver wireless over-ear headphones"
                      fill
                      preload
                      sizes="(max-width: 640px) 290px, (max-width: 1024px) 54vw, 270px"
                      className="object-cover"
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 px-0.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0F172A]">
                        Studio Wireless Audio
                      </p>
                      <p className="text-[11px] text-[#64748B]">By SoundLab India</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#2563EB]">
                      ₹3,499
                    </span>
                  </div>
                </div>

                {/* Mobile-only clean non-overlapping proof pills row */}
                <div className="relative z-10 grid sm:hidden grid-cols-2 gap-2.5 w-full max-w-[340px]">
                  <div className="flex items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2.5 shadow-xs">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                      <ShieldCheckIcon className="h-4 w-4" />
                    </span>
                    <div className="leading-tight min-w-0">
                      <p className="text-[11px] font-bold text-[#0F172A] truncate">100% Verified</p>
                      <p className="text-[10px] text-[#64748B] truncate">Quality sellers</p>
                    </div>
                  </div>
                  <div className="flex flex-col justify-center rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2.5 shadow-xs">
                    <div className="flex items-center text-amber-400">
                      <StarIcon className="h-3 w-3" />
                      <StarIcon className="h-3 w-3" />
                      <StarIcon className="h-3 w-3" />
                      <StarIcon className="h-3 w-3" />
                      <StarIcon className="h-3 w-3" />
                    </div>
                    <span className="text-[11px] font-semibold text-[#0F172A] mt-0.5">
                      12k+ reviews
                    </span>
                  </div>
                </div>

                {/* Floating Top-Left Mini Product Card */}
                <div className="hidden sm:flex flex-col absolute left-0 top-6 z-20 w-[30%] rounded-2xl border border-[#E2E8F0] bg-white/95 p-2.5 shadow-lg shadow-slate-900/8 backdrop-blur-xs -rotate-3 transition-transform duration-300 hover:rotate-0">
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-[#F1F5F9]">
                    <Image
                      src="/images/product-smartwatch.jpg"
                      alt="Minimalist smart fitness watch with royal blue strap"
                      fill
                      sizes="150px"
                      className="object-cover"
                    />
                  </div>
                  <p className="mt-2 truncate text-[11px] font-semibold text-[#0F172A]">
                    Smart Watch Pro
                  </p>
                  <p className="text-[10px] font-semibold text-[#2563EB]">38% off today</p>
                </div>

                {/* Floating Top-Right Verified Sellers Pill (sm+ only) */}
                <div className="hidden sm:flex absolute right-0 top-4 z-20 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white/95 px-3 py-2 shadow-lg shadow-slate-900/8 backdrop-blur-xs">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <ShieldCheckIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-bold text-[#0F172A]">100% Verified</p>
                    <p className="text-[10px] text-[#64748B]">Quality sellers</p>
                  </div>
                </div>

                {/* Floating Bottom-Right Mini Product Card */}
                <div className="hidden sm:flex flex-col absolute right-0 bottom-5 z-20 w-[30%] rounded-2xl border border-[#E2E8F0] bg-white/95 p-2.5 shadow-lg shadow-slate-900/8 backdrop-blur-xs rotate-3 transition-transform duration-300 hover:rotate-0">
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-[#F1F5F9]">
                    <Image
                      src="/images/product-handbag.jpg"
                      alt="Structured slate blue leather crossbody handbag"
                      fill
                      sizes="150px"
                      className="object-cover"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <p className="truncate text-[11px] font-semibold text-[#0F172A]">
                      Crossbody Bag
                    </p>
                    <span className="flex items-center gap-0.5 text-[10px] font-semibold text-[#0F172A]">
                      4.9
                      <StarIcon className="h-2.5 w-2.5 text-amber-400" />
                    </span>
                  </div>
                </div>

                {/* Floating Bottom-Left Mini Rating Pill (sm+ only) */}
                <div className="hidden sm:flex absolute left-2 bottom-4 z-20 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white/95 px-3 py-2 shadow-lg shadow-slate-900/8 backdrop-blur-xs">
                  <div className="flex items-center text-amber-400">
                    <StarIcon className="h-3.5 w-3.5" />
                    <StarIcon className="h-3.5 w-3.5" />
                    <StarIcon className="h-3.5 w-3.5" />
                    <StarIcon className="h-3.5 w-3.5" />
                    <StarIcon className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-[11px] font-semibold text-[#0F172A]">
                    12k+ reviews
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Trust Highlights Bar */}
        <div className="mt-5 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:p-5">
          {TRUST_ITEMS.map(({ icon: Icon, title, subtitle }) => (
            <div key={title} className="flex items-center gap-3 sm:justify-center">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E2E8F0] text-[#2563EB] shadow-xs">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A] truncate">
                  {title}
                </p>
                <p className="text-xs text-[#64748B] truncate">{subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
