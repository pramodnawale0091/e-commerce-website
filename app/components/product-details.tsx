"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  formatINR,
  getDiscountPercent,
  type Product,
} from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import ProductCard from "./product-card";
import { ProductVisual } from "./product-visual";
import {
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  HeartIcon,
  MapPinIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StarIcon,
  StoreIcon,
  TruckIcon,
} from "./icons";

interface ProductDetailsProps {
  product: Product;
  relatedProducts: Product[];
}

export default function ProductDetails({
  product,
  relatedProducts,
}: ProductDetailsProps) {
  const { addToCart, wishlistIds, toggleWishlist, openNotice } =
    useMarketplace();

  const [selectedViewIndex, setSelectedViewIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const activeView =
    product.galleryViews[selectedViewIndex] ?? product.galleryViews[0];
  const discount = getDiscountPercent(product.price, product.originalPrice);
  const isWishlisted = wishlistIds.includes(product.id);

  const handleAddToCart = () => {
    if (!product.inStock) return;
    addToCart(product.id, product.name, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  return (
    <div className="bg-white">
      {/* Breadcrumb Strip */}
      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[#64748B]"
          >
            <Link href="/" className="hover:text-[#2563EB] transition-colors">
              Home
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <Link
              href="/products"
              className="hover:text-[#2563EB] transition-colors"
            >
              All Products
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <Link
              href={`/products?category=${product.category}`}
              className="hover:text-[#2563EB] transition-colors"
            >
              {product.categoryLabel}
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span className="font-semibold text-[#0F172A] truncate max-w-[200px] sm:max-w-xs">
              {product.name}
            </span>
          </nav>
        </div>
      </div>

      {/* Main Product Showcase */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Product Image Gallery */}
          <div className="lg:col-span-6 space-y-4">
            <div
              className={`relative aspect-square overflow-hidden rounded-3xl border border-[#E2E8F0] bg-gradient-to-br ${activeView.frameClass} flex items-center justify-center`}
            >
              {product.imageSrc ? (
                <Image
                  src={product.imageSrc}
                  alt={`${product.name} — ${activeView.label}`}
                  fill
                  preload
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className={`transition-transform duration-500 ${activeView.imageClass}`}
                />
              ) : (
                <ProductVisual
                  visualKey={product.visualKey}
                  className={`h-4/5 w-4/5 transition-transform duration-500 ${
                    selectedViewIndex === 1
                      ? "scale-125"
                      : selectedViewIndex === 2
                      ? "-rotate-6 scale-110"
                      : selectedViewIndex === 3
                      ? "rotate-6 scale-105 brightness-105"
                      : "scale-100"
                  }`}
                />
              )}

              {/* Badges */}
              <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap gap-2 z-10">
                {!product.inStock ? (
                  <span className="rounded-full bg-[#0F172A] px-3 py-1 text-xs font-semibold text-white">
                    Out of Stock
                  </span>
                ) : (
                  <span className="rounded-full bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white">
                    {discount}% OFF
                  </span>
                )}
                {product.badge && product.inStock && (
                  <span className="rounded-full border border-[#E2E8F0] bg-white/95 px-3 py-1 text-xs font-semibold text-[#0F172A]">
                    {product.badge}
                  </span>
                )}
              </div>

              <span className="pointer-events-none absolute bottom-4 right-4 rounded-full border border-[#E2E8F0] bg-white/90 px-3 py-1 text-[11px] font-medium text-[#475569] backdrop-blur-xs">
                {activeView.label}
              </span>
            </div>

            {/* Thumbnail Strip */}
            <div className="grid grid-cols-4 gap-3">
              {product.galleryViews.map((view, index) => {
                const isActive = index === selectedViewIndex;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => setSelectedViewIndex(index)}
                    aria-label={`View ${view.label}`}
                    aria-pressed={isActive}
                    className={`relative aspect-square overflow-hidden rounded-2xl border bg-gradient-to-br ${view.frameClass} transition-all ${
                      isActive
                        ? "border-[#2563EB] ring-2 ring-blue-500/20 shadow-sm"
                        : "border-[#E2E8F0] hover:border-[#93C5FD]"
                    }`}
                  >
                    {product.imageSrc ? (
                      <Image
                        src={product.imageSrc}
                        alt={`${product.name} thumbnail ${view.label}`}
                        fill
                        sizes="120px"
                        className={view.imageClass}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-2">
                        <ProductVisual
                          visualKey={product.visualKey}
                          className={`h-full w-full transition-transform ${
                            index === 1
                              ? "scale-125"
                              : index === 2
                              ? "-rotate-6 scale-105"
                              : index === 3
                              ? "rotate-6"
                              : ""
                          }`}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Product Info & Actions */}
          <div className="lg:col-span-6 space-y-6">
            {/* Meta Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/products?category=${product.category}`}
                className="rounded-full bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 transition-colors"
              >
                {product.categoryLabel}
              </Link>
              <span className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1 text-xs font-medium text-[#475569]">
                Brand: {product.brand}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  product.inStock
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                    : "bg-slate-100 border border-slate-200 text-[#475569]"
                }`}
              >
                {product.inStock ? "In Stock" : "Currently Out of Stock"}
              </span>
            </div>

            {/* Title */}
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-[#0F172A]">
                {product.name}
              </h1>

              {/* Rating + Reviews */}
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1">
                  <div className="flex items-center text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <StarIcon
                        key={star}
                        className="h-3.5 w-3.5"
                        filled={star <= Math.round(product.rating)}
                      />
                    ))}
                  </div>
                  <span className="font-bold text-[#0F172A]">
                    {product.rating.toFixed(1)}
                  </span>
                </div>
                <a
                  href="#reviews"
                  className="text-[#64748B] hover:text-[#2563EB] transition-colors"
                >
                  {product.reviews} customer reviews
                </a>
                <span className="text-[#CBD5E1]">•</span>
                <span className="text-[#64748B]">
                  Sold by{" "}
                  <a
                    href="#seller-info"
                    className="font-semibold text-[#0F172A] hover:text-[#2563EB]"
                  >
                    {product.seller}
                  </a>
                </span>
              </div>
            </div>

            {/* Price Card */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
                  {formatINR(product.price)}
                </span>
                <span className="text-lg text-[#64748B] line-through">
                  {formatINR(product.originalPrice)}
                </span>
                {discount > 0 && (
                  <span className="rounded-full bg-[#2563EB] px-2.5 py-1 text-xs font-semibold text-white">
                    {discount}% OFF
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-emerald-700">
                You save {formatINR(product.originalPrice - product.price)} ·
                Inclusive of all taxes
              </p>
            </div>

            {/* Description */}
            <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
              {product.description}
            </p>

            {/* Key Highlights */}
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] mb-2.5">
                Key Highlights
              </h2>
              <ul className="space-y-2">
                {product.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-[#475569]"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                      <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Quantity Selector + Actions */}
            <div className="pt-2 space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Quantity Control */}
                <div className="inline-flex items-center justify-between sm:justify-start rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
                  <button
                    type="button"
                    disabled={!product.inStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#0F172A] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <MinusIcon className="h-4 w-4" />
                  </button>
                  <span
                    className="min-w-12 text-center text-sm font-bold text-[#0F172A]"
                    aria-live="polite"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={!product.inStock || quantity >= 10}
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#0F172A] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <PlusIcon className="h-4 w-4" />
                  </button>
                </div>

                {/* Add to Cart Button */}
                {product.inStock ? (
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all ${
                      justAdded
                        ? "bg-[#0F172A] text-white"
                        : "bg-[#2563EB] text-white shadow-md shadow-blue-600/20 hover:bg-[#1D4ED8]"
                    }`}
                  >
                    {justAdded ? (
                      <>
                        <CheckIcon className="h-4.5 w-4.5" strokeWidth={2.5} />
                        <span>Added to Cart</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCartIcon className="h-4.5 w-4.5" />
                        <span>
                          Add to Cart · {formatINR(product.price * quantity)}
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openNotice({
                        tag: "Restock Alert",
                        title: "Notify When Back in Stock",
                        message:
                          "Stock notification emails require backend integration, which is not enabled yet. Check back soon or explore similar items below.",
                      })
                    }
                    className="flex-1 inline-flex items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-6 py-3.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                  >
                    Notify Me When Available
                  </button>
                )}

                {/* Wishlist Button */}
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id, product.name)}
                  aria-pressed={isWishlisted}
                  aria-label={
                    isWishlisted ? "Remove from wishlist" : "Add to wishlist"
                  }
                  className={`inline-flex h-12 sm:w-12 items-center justify-center gap-2 rounded-xl border px-4 sm:px-0 text-sm font-semibold transition-colors ${
                    isWishlisted
                      ? "border-rose-200 bg-rose-50 text-rose-500"
                      : "border-[#E2E8F0] bg-white text-[#475569] hover:border-rose-200 hover:text-rose-500"
                  }`}
                >
                  <HeartIcon className="h-5 w-5" filled={isWishlisted} />
                  <span className="sm:hidden">
                    {isWishlisted ? "Saved" : "Save to Wishlist"}
                  </span>
                </button>
              </div>
            </div>

            {/* Service Promises */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <TruckIcon className="h-4.5 w-4.5 shrink-0 text-[#2563EB]" />
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Free Delivery
                  </p>
                  <p className="text-[11px] text-[#64748B]">Above ₹499</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <RotateCcwIcon className="h-4.5 w-4.5 shrink-0 text-[#2563EB]" />
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    7-Day Returns
                  </p>
                  <p className="text-[11px] text-[#64748B]">Easy policy</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0 text-[#2563EB]" />
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Authentic Item
                  </p>
                  <p className="text-[11px] text-[#64748B]">Verified seller</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Seller Information Card */}
        <div
          id="seller-info"
          className="scroll-mt-44 md:scroll-mt-40 mt-12 rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 sm:p-7"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-sm">
                <StoreIcon className="h-7 w-7" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    {product.sellerInfo.name}
                  </h2>
                  {product.sellerInfo.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                      <ShieldCheckIcon className="h-3 w-3" />
                      <span>Verified Seller</span>
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-[#64748B]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                    <StarIcon className="h-4 w-4 text-amber-400" />
                    {product.sellerInfo.rating.toFixed(1)}
                    <span className="font-normal text-[#64748B]">
                      ({product.sellerInfo.totalReviews.toLocaleString("en-IN")}{" "}
                      store reviews)
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon className="h-4 w-4 text-[#2563EB]" />
                    {product.sellerInfo.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ClockIcon className="h-4 w-4 text-[#2563EB]" />
                    {product.sellerInfo.responseTime}
                  </span>
                </div>
              </div>
            </div>

            <Link
              href={`/products?q=${encodeURIComponent(product.brand)}`}
              className="inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors shrink-0"
            >
              More from {product.brand}
            </Link>
          </div>
        </div>

        {/* Specifications & Customer Reviews */}
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Specifications */}
          <div className="lg:col-span-5 rounded-3xl border border-[#E2E8F0] bg-white p-6">
            <h2 className="text-lg font-bold text-[#0F172A] mb-4">
              Specifications
            </h2>
            <dl className="divide-y divide-[#E2E8F0]">
              {product.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="flex items-start justify-between gap-4 py-3 text-sm"
                >
                  <dt className="text-[#64748B] shrink-0">{spec.label}</dt>
                  <dd className="font-medium text-[#0F172A] text-right">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Reviews */}
          <div
            id="reviews"
            className="scroll-mt-44 md:scroll-mt-40 lg:col-span-7 rounded-3xl border border-[#E2E8F0] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Customer Reviews
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                  Rated {product.rating.toFixed(1)} out of 5 based on{" "}
                  {product.reviews} reviews
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openNotice({
                    tag: "Coming Soon",
                    title: "Write a Review",
                    message:
                      "Submitting new customer reviews requires user accounts and backend storage, which are not enabled in this preview.",
                  })
                }
                className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                Write a Review
              </button>
            </div>

            <div className="space-y-4">
              {product.sampleReviews.map((review) => (
                <div
                  key={review.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB]">
                        {review.author.charAt(0)}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {review.author}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {review.date}
                          {review.verified ? " · Verified Purchase" : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center text-amber-400">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <StarIcon
                          key={star}
                          className="h-3.5 w-3.5"
                          filled={star <= review.rating}
                        />
                      ))}
                    </div>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">
                    {review.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                    {review.comment}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Related Products */}
      <section className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563EB] mb-1.5">
                You May Also Like
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
                Related Products
              </h2>
            </div>
            <Link
              href="/products"
              className="text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
            >
              View All Products →
            </Link>
          </div>

          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 xl:gap-6">
            {relatedProducts.map((related) => (
              <ProductCard key={related.id} product={related} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
