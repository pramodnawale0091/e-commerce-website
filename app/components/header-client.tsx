"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CATEGORIES, type CategoryId } from "../data/marketplace";
import { publishProgrammaticCatalogIntent } from "../../lib/navigation/router-transition-bus";
import { useMarketplace } from "./marketplace-context";
import {
  BrandMark,
  ChevronDownIcon,
  CloseIcon,
  GridIcon,
  HeartIcon,
  MenuIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StoreIcon,
  TagIcon,
  UserIcon,
} from "./icons";

export interface HeaderAccountLinkProps {
  readonly isAuthenticated: boolean;
  readonly variant: "desktop" | "mobile";
  readonly isAdmin?: boolean;
}

function HeaderAdminLink({ variant }: { readonly variant: "desktop" | "mobile" }) {
  if (variant === "mobile") {
    return (
      <Link
        href="/admin/sellers"
        className="mb-2 flex items-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-left text-sm font-medium text-[#2563EB] hover:bg-[#DBEAFE] transition-colors"
      >
        <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />
        <span>Admin Dashboard</span>
      </Link>
    );
  }

  return (
    <Link
      href="/admin/sellers"
      className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-sm font-medium text-[#2563EB] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
    >
      <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />
      <span>Admin Dashboard</span>
    </Link>
  );
}

export function HeaderAccountLink({
  isAuthenticated,
  variant,
  isAdmin = false,
}: HeaderAccountLinkProps) {
  const href = isAuthenticated ? "/account" : "/login";
  const label = isAuthenticated ? "My Account" : "Sign In";
  const adminLink =
    isAuthenticated === true && isAdmin === true ? (
      <HeaderAdminLink variant={variant} />
    ) : null;

  if (variant === "mobile") {
    return (
      <>
        {adminLink}
        <Link
          href={href}
          className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-left text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#2563EB] transition-colors"
        >
          <UserIcon className="h-4.5 w-4.5 shrink-0 text-[#64748B]" />
          <span>{label}</span>
        </Link>
      </>
    );
  }

  return (
    <>
      {adminLink}
      <Link
        href={href}
        className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#2563EB] transition-colors whitespace-nowrap"
      >
        <UserIcon className="h-4.5 w-4.5 shrink-0 text-[#64748B]" />
        <span>{label}</span>
      </Link>
    </>
  );
}

export interface HeaderClientProps {
  readonly desktopAuthSlot: ReactNode;
  readonly mobileAuthSlot: ReactNode;
}

export default function HeaderClient({
  desktopAuthSlot,
  mobileAuthSlot,
}: HeaderClientProps) {
  const {
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    cartCount,
    wishlistIds,
    openWishlist,
    openNotice,
  } = useMarketplace();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) setMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileMenuOpen]);

  const scrollToProducts = () => {
    const el = document.getElementById("products");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMobileMenuOpen(false);
    const trimmed = searchQuery.trim();
    if (pathname !== "/") {
      const href = trimmed
        ? `/products?q=${encodeURIComponent(trimmed)}`
        : "/products";
      publishProgrammaticCatalogIntent(href, "push");
      router.push(href);
      return;
    }
    scrollToProducts();
  };

  const handleCategoryPick = (categoryId: CategoryId | "all") => {
    setActiveCategory(categoryId);
    setMobileMenuOpen(false);
    if (pathname !== "/") {
      const href =
        categoryId === "all" ? "/products" : `/products?category=${categoryId}`;
      publishProgrammaticCatalogIntent(href, "push");
      router.push(href);
      return;
    }
    scrollToProducts();
  };

  const handleHelpClick = () => {
    openNotice({
      tag: "Support Preview",
      title: "ShopSphere Help Center",
      message:
        "Self-service help docs and live chat are coming soon. For preview inquiries, reach out via support@shopsphere.in in the footer.",
    });
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
      {/* Subtle Light Announcement Strip */}
      <div className="bg-[#EFF6FF] border-b border-[#DBEAFE]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 h-9 text-[11px] sm:text-xs text-[#1E3A8A]">
          <p className="truncate font-medium">
            Free delivery on orders over ₹499 · Verified multi-vendor sellers across India
          </p>
          <div className="hidden sm:flex items-center gap-5 shrink-0 font-medium text-[#2563EB]">
            <Link href="/#deals" className="hover:text-[#1D4ED8] transition-colors">
              Top Deals
            </Link>
            <Link href="/seller/apply" className="hover:text-[#1D4ED8] transition-colors">
              Sell on ShopSphere
            </Link>
            <button
              type="button"
              onClick={handleHelpClick}
              className="hover:text-[#1D4ED8] transition-colors"
            >
              Help Center
            </button>
          </div>
        </div>
      </div>

      {/* Main Header Row */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-[72px] items-center justify-between gap-4">
          {/* Mobile Menu Toggle + Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <CloseIcon className="h-5 w-5" />
              ) : (
                <MenuIcon className="h-5 w-5" />
              )}
            </button>

            <Link
              href="/"
              onClick={() => {
                setActiveCategory("all");
                setSearchQuery("");
              }}
              className="flex items-center gap-2.5 group"
            >
              <BrandMark className="h-9 w-9 shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <div className="flex flex-col leading-none">
                <span className="text-[20px] font-bold tracking-tight text-[#0F172A]">
                  Shop<span className="text-[#2563EB]">Sphere</span>
                </span>
                <span className="hidden sm:block text-[10px] font-medium uppercase tracking-[0.14em] text-[#64748B] mt-0.5">
                  Marketplace
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex flex-1 max-w-2xl mx-4"
            role="search"
          >
            <div className="relative flex w-full items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] transition-all focus-within:border-[#2563EB] focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
              <SearchIcon className="pointer-events-none ml-4 h-4.5 w-4.5 shrink-0 text-[#64748B]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search electronics, fashion, home essentials, sellers..."
                aria-label="Search products"
                className="w-full bg-transparent px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mr-1 flex h-7 w-7 items-center justify-center rounded-full text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]"
                  aria-label="Clear search"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="m-1 inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-5 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] transition-colors shrink-0"
              >
                <SearchIcon className="h-4 w-4" />
                <span>Search</span>
              </button>
            </div>
          </form>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              href="/seller/apply"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors"
            >
              <StoreIcon className="h-4 w-4" />
              <span>Become a Seller</span>
            </Link>

            {desktopAuthSlot}

            <button
              type="button"
              onClick={openWishlist}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#2563EB] transition-colors"
              aria-label={`Wishlist (${wishlistIds.length} items)`}
              title="Wishlist"
            >
              <HeartIcon className="h-5 w-5" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#0F172A] px-1 text-[10px] font-semibold text-white">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <Link
              href="/cart"
              className="relative inline-flex h-10 items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 sm:px-3.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors"
              aria-label={`Shopping cart (${cartCount} ${cartCount === 1 ? "item" : "items"})`}
            >
              <ShoppingCartIcon className="h-4.5 w-4.5" />
              <span className="hidden sm:inline">Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-[11px] font-semibold text-white">
                {cartCount}
              </span>
            </Link>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <form onSubmit={handleSearchSubmit} className="pb-3 md:hidden" role="search">
          <div className="relative flex w-full items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] focus-within:border-[#2563EB] focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
            <SearchIcon className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, brands & sellers..."
              aria-label="Search products"
              className="w-full min-w-0 bg-transparent px-2.5 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]"
                aria-label="Clear search"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="m-1 rounded-full bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] transition-colors shrink-0"
            >
              Search
            </button>
          </div>
        </form>
      </div>

      {/* Desktop Categories Sub-navigation */}
      <nav
        aria-label="Product categories"
        className="hidden md:block border-t border-[#E2E8F0] bg-white"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 h-12">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <Link
              href="/products"
              className="mr-2 inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
            >
              <GridIcon className="h-3.5 w-3.5" />
              <span>All Products</span>
              <ChevronDownIcon className="h-3.5 w-3.5 opacity-90" />
            </Link>

            <Link
              href="/products"
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname === "/products"
                  ? "bg-[#EFF6FF] text-[#2563EB]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              Shop All
            </Link>

            {CATEGORIES.map((category) => {
              const isActive = activeCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => handleCategoryPick(category.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#EFF6FF] text-[#2563EB]"
                      : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>

          <Link
            href="/#deals"
            className="hidden lg:inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <TagIcon className="h-4 w-4" />
            <span>Today&apos;s Deals</span>
          </Link>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden max-h-[calc(100dvh-165px)] overflow-y-auto border-t border-[#E2E8F0] bg-white px-4 py-4 shadow-lg shadow-slate-900/5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Categories
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleCategoryPick("all")}
              className={`rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                activeCategory === "all"
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
              }`}
            >
              All Products
            </button>
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => handleCategoryPick(category.id)}
                className={`rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                  activeCategory === category.id
                    ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex flex-col gap-2">
            <Link
              href="/products"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 rounded-xl bg-[#2563EB] px-3.5 py-2.5 text-sm font-semibold text-white"
            >
              <GridIcon className="h-4.5 w-4.5" />
              <span>Browse All Products</span>
            </Link>
            <Link
              href="/#deals"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 rounded-xl border border-[#DBEAFE] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold text-[#2563EB]"
            >
              <TagIcon className="h-4.5 w-4.5" />
              <span>Today&apos;s Deals</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                openWishlist();
              }}
              className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-medium text-[#0F172A]"
            >
              <span className="flex items-center gap-2">
                <HeartIcon className="h-4.5 w-4.5 text-[#64748B]" />
                <span>Saved Wishlist</span>
              </span>
              <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#0F172A]">
                {wishlistIds.length}
              </span>
            </button>
            <Link
              href="/seller/apply"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 rounded-xl bg-[#EFF6FF] px-3.5 py-2.5 text-sm font-semibold text-[#2563EB]"
            >
              <StoreIcon className="h-4.5 w-4.5" />
              <span>Become a Seller</span>
            </Link>
            <div onClick={() => setMobileMenuOpen(false)}>
              {mobileAuthSlot}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
