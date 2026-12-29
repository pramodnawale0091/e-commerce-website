import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Suspense } from "react";
import Header from "../components/header";
import Footer from "../components/footer";
import ProductsCatalog from "../components/products-catalog";
import {
  parseCatalogListingParams,
  type CatalogFacets,
} from "../data/catalog-query";
import {
  getCatalogFacets,
  getCatalogListing,
} from "../../lib/catalog/repository";

export const metadata: Metadata = {
  title: "All Products — ShopSphere Marketplace",
  description:
    "Browse curated products across Electronics, Fashion, Home & Living, Beauty, Sports, Books, Toys, and Accessories from verified sellers.",
};

const CATALOG_FACETS_CACHE_TAG = "catalog-facets";

/**
 * Global facets are not request-specific, so they can be cached independently
 * of listing searches. The "minutes" profile keeps them fresh for at most
 * 60 seconds on the server (background revalidation), allows client reuse for
 * up to 5 minutes, and expires entries after 1 hour without traffic.
 */
async function getCachedCatalogFacets(): Promise<CatalogFacets> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_FACETS_CACHE_TAG);

  const result = await getCatalogFacets();
  if (!result.ok) {
    throw new Error("Catalog facets unavailable");
  }
  return result.data;
}

function CatalogFallback() {
  return (
    <div className="bg-[#F8FAFC] min-h-[60vh]">
      <div className="bg-white border-b border-[#E2E8F0]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
          <div className="h-4 w-40 rounded bg-[#E2E8F0] animate-pulse" />
          <div className="mt-4 h-9 w-56 rounded bg-[#E2E8F0] animate-pulse" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5"
            >
              <div className="aspect-square rounded-xl bg-[#F1F5F9] animate-pulse" />
              <div className="mt-4 h-4 w-3/4 rounded bg-[#E2E8F0] animate-pulse" />
              <div className="mt-2 h-4 w-1/2 rounded bg-[#F1F5F9] animate-pulse" />
              <div className="mt-5 h-10 w-full rounded-xl bg-[#E2E8F0] animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

async function ProductsCatalogData({
  searchParams,
}: Pick<PageProps<"/products">, "searchParams">) {
  const resolvedSearchParams = await searchParams;
  const params = parseCatalogListingParams(resolvedSearchParams);

  const [listingResult, facets] = await Promise.all([
    getCatalogListing(params).catch(() => null),
    getCachedCatalogFacets().catch(() => null),
  ]);

  const listing = listingResult?.ok ? listingResult.data : null;

  return (
    <ProductsCatalog
      initialParams={params}
      listing={listing}
      facets={facets}
    />
  );
}

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<CatalogFallback />}>
          <ProductsCatalogData searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
