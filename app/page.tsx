import { Suspense } from "react";
import { connection } from "next/server";
import Header from "./components/header";
import Hero from "./components/hero";
import Categories from "./components/categories";
import Products from "./components/products";
import Banner from "./components/banner";
import SellerPromo from "./components/seller-promo";
import Footer from "./components/footer";
import { CATEGORIES, type Product } from "./data/marketplace";
import { FEATURED_PRODUCTS_LIMIT } from "./data/product-mapper";
import { getFeaturedProducts } from "../lib/catalog/repository";

async function HomeFeaturedProducts() {
  await connection();

  let products: Product[] = [];
  let unavailable = true;

  try {
    const result = await getFeaturedProducts(FEATURED_PRODUCTS_LIMIT);
    if (result.ok) {
      products = result.data;
      unavailable = false;
    }
  } catch {
    unavailable = true;
  }

  if (unavailable) {
    return <Products products={[]} unavailable />;
  }

  return <Products products={products} />;
}

function FeaturedProductsFallback() {
  return (
    <section
      id="products"
      className="scroll-mt-44 md:scroll-mt-40 bg-white py-14 sm:py-20"
      aria-busy="true"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
            <span>Loading featured products…</span>
          </div>
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-6"
          aria-hidden="true"
        >
          <span className="shrink-0 rounded-full border border-[#2563EB] bg-[#2563EB] px-4 py-1.5 text-xs sm:text-sm font-medium text-white shadow-xs">
            All Picks
          </span>
          {CATEGORIES.map((category) => (
            <span
              key={category.id}
              className="shrink-0 rounded-full border border-[#E2E8F0] bg-white px-4 py-1.5 text-xs sm:text-sm font-medium text-[#475569]"
            >
              {category.name}
            </span>
          ))}
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 xl:gap-6"
          aria-hidden="true"
        >
          {Array.from({ length: FEATURED_PRODUCTS_LIMIT }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-3 xl:p-3.5"
            >
              <div className="aspect-square rounded-xl bg-[#F1F5F9] animate-pulse" />
              <div className="mt-3.5 h-3 w-1/2 rounded bg-[#E2E8F0] animate-pulse" />
              <div className="mt-2 h-4 w-4/5 rounded bg-[#E2E8F0] animate-pulse" />
              <div className="mt-3 h-3 w-1/3 rounded bg-[#F1F5F9] animate-pulse" />
              <div className="mt-4 h-10 w-full rounded-xl bg-[#E2E8F0] animate-pulse" />
            </div>
          ))}
        </div>
        <span className="sr-only">Loading featured products</span>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1">
        <Hero />
        <Categories />
        <Suspense fallback={<FeaturedProductsFallback />}>
          <HomeFeaturedProducts />
        </Suspense>
        <Banner />
        <SellerPromo />
      </main>
      <Footer />
    </div>
  );
}
