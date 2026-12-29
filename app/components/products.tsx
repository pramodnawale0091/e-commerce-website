"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  CATEGORIES,
  type CategoryId,
  type Product,
} from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import ProductCard from "./product-card";
import { ArrowRightIcon, CloseIcon } from "./icons";

interface ProductsProps {
  products?: readonly Product[];
  unavailable?: boolean;
}

export function filterFeaturedProducts(
  products: readonly Product[],
  searchQuery: string,
  activeCategory: CategoryId | "all"
): Product[] {
  const query = searchQuery.trim().toLowerCase();
  return products.filter((product) => {
    const matchesCategory =
      activeCategory === "all" || product.category === activeCategory;
    const matchesQuery =
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.seller.toLowerCase().includes(query) ||
      product.categoryLabel.toLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });
}

export default function Products({
  products = [],
  unavailable = false,
}: ProductsProps) {
  const {
    searchQuery,
    activeCategory,
    setActiveCategory,
    resetFilters,
  } = useMarketplace();

  const filteredProducts = useMemo(
    () => filterFeaturedProducts(products, searchQuery, activeCategory),
    [products, searchQuery, activeCategory]
  );

  const hasActiveFilters = activeCategory !== "all" || searchQuery.trim() !== "";

  return (
    <section id="products" className="scroll-mt-44 md:scroll-mt-40 bg-white py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563EB] mb-2">
              Handpicked For You
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Featured Products
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#64748B]">
              Top-rated picks from verified sellers, priced in Indian Rupees.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-[#64748B]">
            {unavailable ? (
              <span>Featured products are unavailable</span>
            ) : (
              <span>
                Showing{" "}
                <strong className="font-semibold text-[#0F172A]">
                  {filteredProducts.length}
                </strong>{" "}
                of {products.length} featured
              </span>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                <CloseIcon className="h-3 w-3" />
                <span>Clear filters</span>
              </button>
            )}
            <Link
              href="/products"
              className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 transition-colors"
            >
              <span>View All Products</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-6">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-medium transition-all ${
              activeCategory === "all"
                ? "border-[#2563EB] bg-[#2563EB] text-white shadow-xs"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#93C5FD] hover:text-[#2563EB]"
            }`}
          >
            All Picks
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-medium transition-all ${
                activeCategory === category.id
                  ? "border-[#2563EB] bg-[#2563EB] text-white shadow-xs"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#93C5FD] hover:text-[#2563EB]"
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        {unavailable ? (
          <div
            role="status"
            className="rounded-3xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-16 text-center"
          >
            <p className="text-lg font-semibold text-[#0F172A]">
              Featured products are temporarily unavailable
            </p>
            <p className="mt-1.5 text-sm text-[#64748B]">
              We couldn&apos;t load live catalog products right now. Please try
              again later or browse the full catalog.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/products"
                className="inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                Browse All Products
              </Link>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-16 text-center">
            <p className="text-lg font-semibold text-[#0F172A]">
              No matching featured products
            </p>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Try clearing your filters or browse the full catalog.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                Show Featured
              </button>
              <Link
                href="/products"
                className="inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                Browse All Products
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 xl:gap-6">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
