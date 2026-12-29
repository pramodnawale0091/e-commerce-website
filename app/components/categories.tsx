"use client";

import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { CATEGORIES, type CategoryId } from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CpuIcon,
  DumbbellIcon,
  PuzzleIcon,
  ShirtIcon,
  SofaIcon,
  SparklesIcon,
  WatchIcon,
} from "./icons";

const CATEGORY_ICON_MAP: Record<CategoryId, ComponentType<SVGProps<SVGSVGElement>>> = {
  electronics: CpuIcon,
  fashion: ShirtIcon,
  "home-living": SofaIcon,
  beauty: SparklesIcon,
  sports: DumbbellIcon,
  books: BookOpenIcon,
  toys: PuzzleIcon,
  accessories: WatchIcon,
};

export default function Categories() {
  const { activeCategory, setActiveCategory } = useMarketplace();

  const handleSelect = (id: CategoryId) => {
    setActiveCategory(activeCategory === id ? "all" : id);
    const el = document.getElementById("products");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section
      id="categories"
      className="scroll-mt-44 md:scroll-mt-40 bg-[#F8FAFC] py-12 sm:py-16 border-y border-[#E2E8F0]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563EB] mb-2">
              Browse Marketplace
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Shop by Category
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#64748B]">
              Explore curated collections across eight popular departments.
            </p>
          </div>

          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 self-start sm:self-auto text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <span>View All Products</span>
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3 sm:gap-4">
          {CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICON_MAP[category.id];
            const isSelected = activeCategory === category.id;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => handleSelect(category.id)}
                className={`group flex flex-col items-center text-center rounded-2xl border p-3.5 sm:p-4 transition-all duration-200 ${
                  isSelected
                    ? "border-[#2563EB] bg-white shadow-md shadow-blue-600/10 ring-2 ring-blue-500/15 -translate-y-0.5"
                    : "border-[#E2E8F0] bg-white hover:border-[#93C5FD] hover:shadow-lg hover:shadow-blue-900/5 hover:-translate-y-1"
                }`}
              >
                <span
                  className={`flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-110 ${category.tintClass} ${category.iconColorClass}`}
                >
                  <Icon className="h-6 w-6 sm:h-6.5 sm:w-6.5" strokeWidth={1.75} />
                </span>
                <span className="mt-3 text-[13px] sm:text-sm font-semibold text-[#0F172A] group-hover:text-[#2563EB] transition-colors leading-snug">
                  {category.name}
                </span>
                <span className="mt-1 text-[11px] font-medium text-[#64748B]">
                  {category.itemCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
