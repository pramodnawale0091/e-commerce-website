"use client";

import Image from "next/image";
import Link from "next/link";
import {
  FREE_DELIVERY_THRESHOLD,
  STANDARD_DELIVERY_FEE,
  formatINR,
} from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import { ProductVisual } from "./product-visual";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StoreIcon,
  TagIcon,
  TrashIcon,
  TruckIcon,
} from "./icons";

function CartSkeleton() {
  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
      aria-busy="true"
      aria-label="Loading your cart"
    >
      <div className="lg:col-span-8 space-y-4">
        <div className="h-16 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse" />
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 space-y-5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex gap-4">
              <div className="h-24 w-24 shrink-0 rounded-2xl bg-[#F1F5F9] animate-pulse" />
              <div className="flex-1 space-y-3 py-1">
                <div className="h-4 w-2/3 rounded bg-[#E2E8F0] animate-pulse" />
                <div className="h-3 w-1/3 rounded bg-[#F1F5F9] animate-pulse" />
                <div className="h-8 w-full max-w-xs rounded-xl bg-[#F1F5F9] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="lg:col-span-4 rounded-3xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-[#E2E8F0] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-4 w-full rounded bg-[#F1F5F9] animate-pulse" />
        <div className="h-12 w-full rounded-xl bg-[#E2E8F0] animate-pulse" />
      </div>
    </div>
  );
}

export default function CartView() {
  const {
    cartReady,
    cartItems,
    cartCount,
    cartSubtotal,
    cartSavings,
    cartOriginalTotal,
    cartDeliveryFee,
    cartTotal,
    updateCartQuantity,
    removeFromCart,
  } = useMarketplace();

  const hasFreeDelivery = cartItems.length > 0 && cartDeliveryFee === 0;
  const amountForFreeDelivery = Math.max(
    0,
    FREE_DELIVERY_THRESHOLD + 1 - cartSubtotal
  );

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
            <span className="font-semibold text-[#0F172A]">Cart</span>
          </nav>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563EB] mb-2">
                Your Bag
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0F172A]">
                Shopping Cart
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-[#64748B]">
                {!cartReady
                  ? "Loading your saved cart..."
                  : cartItems.length === 0
                  ? "Your cart is waiting for something great."
                  : `${cartCount} ${
                      cartCount === 1 ? "item" : "items"
                    } ready for checkout.`}
              </p>
            </div>

            <Link
              href="/products"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
            >
              <ArrowRightIcon className="h-4 w-4 rotate-180" />
              <span>Continue Shopping</span>
            </Link>
          </div>
        </div>
      </div>

      {!cartReady ? (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <CartSkeleton />
        </div>
      ) : cartItems.length === 0 ? (
        /* Empty Cart Screen */
        <section className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
          <div className="rounded-3xl border border-[#E2E8F0] bg-white px-6 py-12 sm:px-12 sm:py-16 text-center shadow-xs">
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#2563EB]">
              <ShoppingCartIcon className="h-9 w-9" />
            </span>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-[#0F172A]">
              Your cart is empty
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm sm:text-base leading-relaxed text-[#64748B]">
              Looks like you haven&apos;t added anything yet. Explore top-rated
              products from verified sellers and find something you&apos;ll
              love.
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
                href="/"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-7 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                <span>Back to Home</span>
              </Link>
            </div>

            <div className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-6 text-center">
              <div className="flex flex-col items-center gap-1.5">
                <TruckIcon className="h-5 w-5 text-[#2563EB]" />
                <span className="text-[11px] sm:text-xs font-medium text-[#64748B]">
                  Free Delivery above ₹499
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <RotateCcwIcon className="h-5 w-5 text-[#2563EB]" />
                <span className="text-[11px] sm:text-xs font-medium text-[#64748B]">
                  Easy 7-Day Returns
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <ShieldCheckIcon className="h-5 w-5 text-[#2563EB]" />
                <span className="text-[11px] sm:text-xs font-medium text-[#64748B]">
                  Verified Sellers
                </span>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left: Cart Items */}
            <div className="lg:col-span-8 space-y-4">
              {/* Free Delivery Progress Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] px-4 sm:px-5 py-3.5">
                <div className="flex items-start sm:items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DBEAFE] bg-white text-[#2563EB]">
                    <TruckIcon className="h-4.5 w-4.5" />
                  </span>
                  {hasFreeDelivery ? (
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1E3A8A]">
                      <CheckIcon
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        strokeWidth={2.4}
                      />
                      <span>
                        You&apos;ve unlocked FREE delivery on this order!
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-[#1E3A8A]">
                      Add{" "}
                      <strong className="font-semibold">
                        {formatINR(amountForFreeDelivery)}
                      </strong>{" "}
                      more to unlock FREE delivery on orders above{" "}
                      {formatINR(FREE_DELIVERY_THRESHOLD)}.
                    </p>
                  )}
                </div>
                <span className="shrink-0 self-start sm:self-center rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-[11px] font-semibold text-[#2563EB]">
                  {hasFreeDelivery
                    ? "Free Delivery Applied"
                    : `${formatINR(STANDARD_DELIVERY_FEE)} delivery`}
                </span>
              </div>

              {/* Cart Items Card */}
              <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-xs">
                <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 sm:px-5 py-4">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                    <span>Cart Items</span>
                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#2563EB]">
                      {cartCount}
                    </span>
                  </h2>
                  <span className="hidden sm:inline text-xs text-[#64748B]">
                    Prices include all applicable taxes
                  </span>
                </div>

                <ul className="divide-y divide-[#E2E8F0]">
                  {cartItems.map(({ product, quantity }) => (
                    <li key={product.id} className="p-4 sm:p-5">
                      <div className="flex gap-3.5 sm:gap-4">
                        <Link
                          href={`/products/${product.id}`}
                          aria-label={`View details for ${product.name}`}
                          className={`relative flex h-20 w-20 sm:h-28 sm:w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-br ${product.backdropClass}`}
                        >
                          {product.imageSrc ? (
                            <Image
                              src={product.imageSrc}
                              alt={product.name}
                              fill
                              sizes="112px"
                              className="object-cover transition-transform duration-300 hover:scale-105"
                            />
                          ) : (
                            <ProductVisual
                              visualKey={product.visualKey}
                              className="h-16 w-16 sm:h-20 sm:w-20"
                            />
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                                {product.categoryLabel}
                              </span>
                              <Link
                                href={`/products/${product.id}`}
                                className="mt-1.5 block text-sm sm:text-base font-semibold leading-snug text-[#0F172A] hover:text-[#2563EB] transition-colors line-clamp-2"
                              >
                                {product.name}
                              </Link>
                              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                                <StoreIcon className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                                <span className="truncate">
                                  Sold by{" "}
                                  <span className="font-medium text-[#475569]">
                                    {product.seller}
                                  </span>
                                </span>
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              aria-label={`Remove ${product.name} from cart`}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Remove</span>
                            </button>
                          </div>

                          <div className="mt-3.5 sm:mt-4 flex flex-wrap items-end justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span className="text-sm sm:text-base font-bold text-[#0F172A]">
                                  {formatINR(product.price)}
                                </span>
                                {product.originalPrice > product.price && (
                                  <span className="text-xs text-[#64748B] line-through">
                                    {formatINR(product.originalPrice)}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#64748B]">
                                Price per item
                              </p>
                            </div>

                            <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQuantity(product.id, -1)
                                }
                                aria-label={`Decrease quantity of ${product.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#0F172A] hover:bg-white hover:shadow-xs transition-colors"
                              >
                                <MinusIcon className="h-3.5 w-3.5" />
                              </button>
                              <span
                                className="min-w-9 text-center text-sm font-bold text-[#0F172A]"
                                aria-live="polite"
                                aria-label={`Quantity of ${product.name}`}
                              >
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQuantity(product.id, 1)
                                }
                                aria-label={`Increase quantity of ${product.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#0F172A] hover:bg-white hover:shadow-xs transition-colors"
                              >
                                <PlusIcon className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="ml-auto text-right">
                              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                                Item Total
                              </p>
                              <p className="text-base sm:text-lg font-bold tracking-tight text-[#0F172A]">
                                {formatINR(product.price * quantity)}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Service Promise Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <TruckIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Free Delivery
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      On orders above ₹499
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <RotateCcwIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      7-Day Returns
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Simple and hassle-free
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <ShieldCheckIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Verified Sellers
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      100% authentic products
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
                  Transparent pricing, no hidden charges
                </p>

                <dl className="mt-5 space-y-3.5 text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-[#64748B]">
                      Subtotal ({cartCount} {cartCount === 1 ? "item" : "items"})
                    </dt>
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

                {cartSavings > 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
                    <TagIcon className="h-4 w-4 shrink-0" />
                    <span>
                      You&apos;re saving {formatINR(cartSavings)} on this order
                    </span>
                  </div>
                )}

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
                  href="/checkout"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8] transition-colors"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>

                <Link
                  href="/products"
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                >
                  <ArrowRightIcon className="h-4 w-4 rotate-180" />
                  <span>Continue Shopping</span>
                </Link>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-5 text-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <ShieldCheckIcon className="h-4.5 w-4.5 text-[#2563EB]" />
                    <span className="text-[10px] sm:text-[11px] font-medium leading-tight text-[#64748B]">
                      Secure Checkout
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <RotateCcwIcon className="h-4.5 w-4.5 text-[#2563EB]" />
                    <span className="text-[10px] sm:text-[11px] font-medium leading-tight text-[#64748B]">
                      7-Day Returns
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <TruckIcon className="h-4.5 w-4.5 text-[#2563EB]" />
                    <span className="text-[10px] sm:text-[11px] font-medium leading-tight text-[#64748B]">
                      Fast Delivery
                    </span>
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
