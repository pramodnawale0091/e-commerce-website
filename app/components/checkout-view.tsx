"use client";

import Image from "next/image";
import Link from "next/link";
import {
  STANDARD_DELIVERY_FEE,
  formatINR,
} from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import { ProductVisual } from "./product-visual";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  InfoIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StoreIcon,
  TruckIcon,
} from "./icons";

function CheckoutSkeleton() {
  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
      aria-busy="true"
      aria-label="Loading checkout"
    >
      <div className="lg:col-span-8 space-y-5">
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="flex gap-4">
              <div className="h-20 w-20 shrink-0 rounded-2xl bg-[#F1F5F9] animate-pulse" />
              <div className="flex-1 space-y-3 py-1">
                <div className="h-4 w-2/3 rounded bg-[#E2E8F0] animate-pulse" />
                <div className="h-3 w-1/3 rounded bg-[#F1F5F9] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-32 rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse" />
      </div>
      <div className="lg:col-span-4 rounded-3xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-[#E2E8F0] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
      </div>
    </div>
  );
}

export default function CheckoutView() {
  const {
    cartReady,
    cartItems,
    cartCount,
    cartSavings,
    cartOriginalTotal,
    cartDeliveryFee,
    cartTotal,
  } = useMarketplace();

  return (
    <div className="bg-white">
      {/* Breadcrumb + Page Title Band */}
      <div className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[#64748B]"
          >
            <Link href="/" className="hover:text-[#2563EB] transition-colors">
              Home
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <Link
              href="/cart"
              className="hover:text-[#2563EB] transition-colors"
            >
              Cart
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span className="font-semibold text-[#0F172A]">Checkout</span>
          </nav>

          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563EB] mb-2">
              Secure Checkout
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0F172A]">
              Checkout
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-[#64748B]">
              Review your order before completing payment.
            </p>
          </div>
        </div>
      </div>

      {!cartReady ? (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <CheckoutSkeleton />
        </div>
      ) : cartItems.length === 0 ? (
        <section className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
          <div className="rounded-3xl border border-[#E2E8F0] bg-white px-6 py-12 sm:px-12 sm:py-16 text-center shadow-xs">
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#2563EB]">
              <ShoppingCartIcon className="h-9 w-9" />
            </span>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-[#0F172A]">
              Nothing to checkout yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm sm:text-base leading-relaxed text-[#64748B]">
              Your cart is empty. Add a few products to your cart and come back
              here to review your order.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/products"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-7 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8] transition-colors"
              >
                <span>Continue Shopping</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/cart"
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-7 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                View Cart
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left: Order Review */}
            <div className="lg:col-span-8 space-y-5">
              <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-xs">
                <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 sm:px-5 py-4">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                    <span>Order Items</span>
                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#2563EB]">
                      {cartCount}
                    </span>
                  </h2>
                  <Link
                    href="/cart"
                    className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    Edit Cart
                  </Link>
                </div>

                <ul className="divide-y divide-[#E2E8F0]">
                  {cartItems.map(({ product, quantity }) => (
                    <li
                      key={product.id}
                      className="flex items-center gap-3.5 sm:gap-4 p-4 sm:p-5"
                    >
                      <Link
                        href={`/products/${product.id}`}
                        aria-label={`View details for ${product.name}`}
                        className={`relative flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-gradient-to-br ${product.backdropClass}`}
                      >
                        {product.imageSrc ? (
                          <Image
                            src={product.imageSrc}
                            alt={product.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : (
                          <ProductVisual
                            visualKey={product.visualKey}
                            className="h-12 w-12 sm:h-14 sm:w-14"
                          />
                        )}
                      </Link>

                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/products/${product.id}`}
                          className="block text-sm font-semibold leading-snug text-[#0F172A] hover:text-[#2563EB] transition-colors line-clamp-2"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#64748B]">
                          <StoreIcon className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                          <span className="truncate">{product.seller}</span>
                        </p>
                        <p className="mt-1.5 text-xs font-medium text-[#64748B]">
                          Qty {quantity} × {formatINR(product.price)}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                          Item Total
                        </p>
                        <p className="mt-0.5 text-sm sm:text-base font-bold text-[#0F172A]">
                          {formatINR(product.price * quantity)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Payment Notice (intentionally not integrated yet) */}
              <div className="rounded-3xl border border-[#DBEAFE] bg-[#EFF6FF] p-5 sm:p-6">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#DBEAFE] bg-white text-[#2563EB]">
                    <InfoIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A]">
                      Payment Gateway Not Connected Yet
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                      Online payments are not enabled in this version. Razorpay
                      integration will be added in an upcoming step, so no
                      payment will be collected right now. Your cart is saved
                      on this device for when you return.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Order Summary */}
            <aside className="lg:col-span-4 lg:sticky lg:top-44">
              <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Order Summary
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  {cartCount} {cartCount === 1 ? "item" : "items"} in your order
                </p>

                <dl className="mt-5 space-y-3.5 text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[#64748B]">Subtotal</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatINR(cartOriginalTotal)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[#64748B]">Discount</dt>
                    <dd className="font-semibold text-emerald-700">
                      {cartSavings > 0
                        ? `-${formatINR(cartSavings)}`
                        : formatINR(0)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[#64748B]">Delivery Charges</dt>
                    <dd>
                      {cartDeliveryFee === 0 ? (
                        <span className="inline-flex items-baseline gap-1.5 font-semibold text-emerald-700">
                          <span className="text-xs font-normal text-[#94A3B8] line-through">
                            {formatINR(STANDARD_DELIVERY_FEE)}
                          </span>
                          <span>FREE</span>
                        </span>
                      ) : (
                        <span className="font-semibold text-[#0F172A]">
                          {formatINR(cartDeliveryFee)}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 border-t border-dashed border-[#CBD5E1] pt-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-base font-bold text-[#0F172A]">
                      Total
                    </span>
                    <span className="text-2xl font-bold tracking-tight text-[#0F172A]">
                      {formatINR(cartTotal)}
                    </span>
                  </div>
                  <p className="mt-1 text-right text-[11px] text-[#64748B]">
                    Inclusive of all taxes
                  </p>
                </div>

                <Link
                  href="/cart"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                >
                  <ArrowRightIcon className="h-4 w-4 rotate-180" />
                  <span>Back to Cart</span>
                </Link>

                <div className="mt-5 space-y-2.5 border-t border-[#E2E8F0] pt-5">
                  <div className="flex items-center gap-2.5 text-xs text-[#64748B]">
                    <ShieldCheckIcon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span>Secure checkout with verified sellers</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[#64748B]">
                    <TruckIcon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span>Free delivery on orders above ₹499</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[#64748B]">
                    <RotateCcwIcon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span>Easy 7-day returns on eligible items</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
