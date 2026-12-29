"use client";

import Image from "next/image";
import Link from "next/link";
import {
  formatINR,
  getDiscountPercent,
  type Product,
} from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import { ProductVisual } from "./product-visual";
import {
  CheckIcon,
  HeartIcon,
  ShoppingCartIcon,
  StarIcon,
} from "./icons";

interface ProductCardProps {
  product: Product;
}

export interface ProductCardPricing {
  readonly hasDiscount: boolean;
  readonly discountPercent: number;
  readonly savings: number;
}

export function getProductCardPricing(
  product: Pick<Product, "price" | "originalPrice">
): ProductCardPricing {
  const hasDiscount =
    Number.isFinite(product.price) &&
    Number.isFinite(product.originalPrice) &&
    product.price >= 0 &&
    product.originalPrice > product.price;

  if (!hasDiscount) {
    return { hasDiscount: false, discountPercent: 0, savings: 0 };
  }

  return {
    hasDiscount: true,
    discountPercent: getDiscountPercent(product.price, product.originalPrice),
    savings: product.originalPrice - product.price,
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const { addToCart, recentlyAddedId, wishlistIds, toggleWishlist } =
    useMarketplace();

  const pricing = getProductCardPricing(product);
  const isWishlisted = wishlistIds.includes(product.id);
  const isJustAdded = recentlyAddedId === product.id;

  return (
    <article className="group flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-3 xl:p-3.5 transition-all duration-200 hover:border-[#93C5FD] hover:shadow-xl hover:shadow-blue-900/6 hover:-translate-y-0.5">
      {/* Visual Media Frame (Clickable to Details) */}
      <div
        className={`relative aspect-square overflow-hidden rounded-xl bg-gradient-to-br ${product.backdropClass}`}
      >
        <Link
          href={`/products/${product.id}`}
          aria-label={`View details for ${product.name}`}
          className="flex h-full w-full items-center justify-center"
        >
          {product.imageSrc ? (
            <Image
              src={product.imageSrc}
              alt={product.name}
              fill
              sizes="(max-width: 480px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className={`object-cover transition-transform duration-300 group-hover:scale-105 ${
                !product.inStock ? "opacity-75 grayscale-[20%]" : ""
              }`}
            />
          ) : (
            <ProductVisual
              visualKey={product.visualKey}
              className={`h-4/5 w-4/5 transition-transform duration-300 group-hover:scale-105 ${
                !product.inStock ? "opacity-75 grayscale-[20%]" : ""
              }`}
            />
          )}
        </Link>

        {/* Top-Left Badges */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 z-10">
          {!product.inStock ? (
            <span className="rounded-full bg-[#0F172A] px-2.5 py-1 text-[10px] font-semibold text-white shadow-xs">
              Out of Stock
            </span>
          ) : pricing.discountPercent > 0 ? (
            <span className="rounded-full bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
              {pricing.discountPercent}% OFF
            </span>
          ) : null}
          {product.badge && product.inStock && (
            <span className="rounded-full border border-[#E2E8F0] bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F172A] backdrop-blur-xs">
              {product.badge}
            </span>
          )}
        </div>

        {/* Top-Right Wishlist Toggle */}
        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.name)}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
          aria-pressed={isWishlisted}
          className={`absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border shadow-xs backdrop-blur-xs transition-all ${
            isWishlisted
              ? "border-rose-200 bg-rose-50 text-rose-500 scale-105"
              : "border-[#E2E8F0] bg-white/95 text-[#64748B] hover:border-rose-200 hover:text-rose-500"
          }`}
        >
          <HeartIcon className="h-4 w-4" filled={isWishlisted} />
        </button>
      </div>

      {/* Product Details */}
      <div className="flex flex-1 flex-col pt-3.5 px-0.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#64748B]">
          <span className="min-w-0 truncate">{product.seller}</span>
          <span className="shrink-0 text-[#2563EB]">
            {product.categoryLabel}
          </span>
        </div>

        <Link
          href={`/products/${product.id}`}
          className="mt-1.5 text-[14px] xl:text-[15px] font-semibold leading-snug text-[#0F172A] hover:text-[#2563EB] line-clamp-2 min-h-[2.6em] transition-colors"
        >
          {product.name}
        </Link>

        {/* Rating Row */}
        <div className="mt-2 flex items-center gap-1.5">
          <div
            className="flex items-center text-amber-400"
            aria-label={`Rated ${product.rating} out of 5`}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <StarIcon
                key={star}
                className="h-3.5 w-3.5"
                filled={star <= Math.round(product.rating)}
              />
            ))}
          </div>
          <span className="text-xs font-semibold text-[#0F172A]">
            {product.rating.toFixed(1)}
          </span>
          <span className="text-xs text-[#64748B]">({product.reviews})</span>
        </div>

        {/* Locked Bottom Price + CTA */}
        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-base xl:text-lg font-bold tracking-tight text-[#0F172A]">
              {formatINR(product.price)}
            </span>
            {pricing.hasDiscount && (
              <span className="text-xs xl:text-sm text-[#64748B] line-through">
                {formatINR(product.originalPrice)}
              </span>
            )}
            {pricing.hasDiscount && pricing.savings > 0 && (
              <span className="text-[11px] xl:text-xs font-semibold text-emerald-700">
                Save {formatINR(pricing.savings)}
              </span>
            )}
          </div>

          {product.inStock ? (
            <button
              type="button"
              onClick={() => addToCart(product.id, product.name)}
              className={`mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                isJustAdded
                  ? "bg-[#0F172A] text-white"
                  : "bg-[#2563EB] text-white hover:bg-[#1D4ED8] shadow-xs shadow-blue-600/15"
              }`}
            >
              {isJustAdded ? (
                <>
                  <CheckIcon className="h-4 w-4" strokeWidth={2.2} />
                  <span>Added to Cart</span>
                </>
              ) : (
                <>
                  <ShoppingCartIcon className="h-4 w-4" />
                  <span>Add to Cart</span>
                </>
              )}
            </button>
          ) : (
            <Link
              href={`/products/${product.id}`}
              className="mt-3.5 inline-flex w-full items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-semibold text-[#64748B] hover:border-[#93C5FD] hover:text-[#2563EB] transition-colors"
            >
              View Details
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
