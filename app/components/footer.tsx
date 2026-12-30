"use client";

import Link from "next/link";
import type { CategoryId } from "../data/marketplace";
import { useMarketplace } from "./marketplace-context";
import { BrandMark } from "./icons";

interface FooterActionLink {
  label: string;
  category?: CategoryId | "all";
  href?: string;
  noticeTitle?: string;
  noticeMessage?: string;
}

const SHOP_LINKS: FooterActionLink[] = [
  { label: "All Products", href: "/products" },
  { label: "Electronics", href: "/products?category=electronics" },
  { label: "Fashion", href: "/products?category=fashion" },
  { label: "Home & Living", href: "/products?category=home-living" },
  { label: "Today's Deals", href: "/#deals" },
];

const SUPPORT_LINKS: FooterActionLink[] = [
  {
    label: "Help Center",
    noticeTitle: "Help Center",
    noticeMessage:
      "The Help Center page is not implemented yet. You can reach our preview contact email at support@shopsphere.in.",
  },
  {
    label: "Shipping & Delivery",
    noticeTitle: "Shipping & Delivery",
    noticeMessage:
      "Detailed delivery timelines and pincode serviceability checks will be available once backend services are connected.",
  },
  {
    label: "Returns & Refunds",
    noticeTitle: "Returns & Refunds",
    noticeMessage:
      "Our full 7-day return portal is a planned feature and is not connected in this frontend preview.",
  },
  {
    label: "Order Tracking",
    noticeTitle: "Order Tracking",
    noticeMessage:
      "Live order tracking requires backend order storage, which is not enabled yet.",
  },
  {
    label: "Contact",
    noticeTitle: "Contact ShopSphere",
    noticeMessage:
      "For preview questions, email support@shopsphere.in or call +91 800-120-4500 (Mon – Sat, 9:00 AM – 8:00 PM IST).",
  },
];

const SELLER_LINKS: FooterActionLink[] = [
  { label: "Become a Seller", href: "/seller/apply" },
  {
    label: "Seller Dashboard",
    noticeTitle: "Seller Dashboard",
    noticeMessage:
      "The interactive seller portal is coming soon. The overview card above is a static layout preview.",
  },
  {
    label: "Seller Guidelines",
    noticeTitle: "Seller Guidelines",
    noticeMessage:
      "Seller onboarding policies and listing guidelines will be published here when seller registration opens.",
  },
  { label: "Grow With ShopSphere", href: "/seller/apply" },
];

const COMPANY_LINKS: FooterActionLink[] = [
  {
    label: "About Us",
    noticeTitle: "About ShopSphere",
    noticeMessage:
      "ShopSphere is a multi-vendor marketplace homepage preview built with Next.js, TypeScript, and Tailwind CSS.",
  },
  {
    label: "Privacy Policy",
    noticeTitle: "Privacy Policy",
    noticeMessage:
      "A dedicated Privacy Policy page has not been created yet. No personal data is collected or transmitted by this preview.",
  },
  {
    label: "Terms of Service",
    noticeTitle: "Terms of Service",
    noticeMessage:
      "The full Terms of Service page will be added before production launch.",
  },
  {
    label: "Contact",
    noticeTitle: "Contact ShopSphere",
    noticeMessage:
      "Email support@shopsphere.in or call +91 800-120-4500 (Mon – Sat, 9:00 AM – 8:00 PM IST).",
  },
];

export default function Footer() {
  const { setActiveCategory, openNotice } = useMarketplace();

  const handleLinkClick = (link: FooterActionLink) => {
    if (link.category) {
      setActiveCategory(link.category);
      document
        .getElementById("products")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (link.noticeTitle && link.noticeMessage) {
      openNotice({
        tag: "Preview Notice",
        title: link.noticeTitle,
        message: link.noticeMessage,
      });
    }
  };

  const renderLink = (link: FooterActionLink) => {
    if (link.href) {
      return (
        <Link
          href={link.href}
          className="text-sm text-[#64748B] hover:text-[#2563EB] transition-colors"
        >
          {link.label}
        </Link>
      );
    }

    return (
      <button
        type="button"
        onClick={() => handleLinkClick(link)}
        className="text-left text-sm text-[#64748B] hover:text-[#2563EB] transition-colors"
      >
        {link.label}
      </button>
    );
  };

  return (
    <footer
      id="footer"
      className="bg-white border-t border-[#E2E8F0] text-[#0F172A]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Information */}
          <div className="md:col-span-4 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <BrandMark className="h-9 w-9 shrink-0" />
              <span className="text-[21px] font-bold tracking-tight text-[#0F172A]">
                Shop<span className="text-[#2563EB]">Sphere</span>
              </span>
            </Link>

            <p className="max-w-sm text-sm leading-relaxed text-[#64748B]">
              A modern multi-vendor marketplace connecting Indian shoppers with
              trusted independent brands, everyday essentials, and curated finds.
            </p>

            <div className="space-y-1.5 text-sm text-[#475569] pt-1">
              <p>
                Email:{" "}
                <a
                  href="mailto:support@shopsphere.in"
                  className="font-medium text-[#2563EB] hover:underline break-all"
                >
                  support@shopsphere.in
                </a>
              </p>
              <p>
                Support:{" "}
                <a
                  href="tel:+918001204500"
                  className="font-medium text-[#0F172A] hover:text-[#2563EB] transition-colors"
                >
                  +91 800-120-4500
                </a>
              </p>
              <p className="text-xs text-[#64748B]">
                Mon – Sat · 9:00 AM to 8:00 PM IST
              </p>
            </div>
          </div>

          {/* Link Columns */}
          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-8">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3.5">
                Shop
              </h3>
              <ul className="space-y-2.5">
                {SHOP_LINKS.map((link) => (
                  <li key={link.label}>{renderLink(link)}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3.5">
                Customer Support
              </h3>
              <ul className="space-y-2.5">
                {SUPPORT_LINKS.map((link) => (
                  <li key={link.label}>{renderLink(link)}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3.5">
                Sellers
              </h3>
              <ul className="space-y-2.5">
                {SELLER_LINKS.map((link) => (
                  <li key={link.label}>{renderLink(link)}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3.5">
                Company
              </h3>
              <ul className="space-y-2.5">
                {COMPANY_LINKS.map((link, index) => (
                  <li key={`${link.label}-${index}`}>{renderLink(link)}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="bg-[#F8FAFC] border-t border-[#E2E8F0]">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-5 text-xs sm:text-sm text-[#64748B]">
          <p className="text-center sm:text-left">
            © 2026 ShopSphere Marketplace. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-6">
            <button
              type="button"
              onClick={() =>
                openNotice({
                  tag: "Preview Notice",
                  title: "About ShopSphere",
                  message:
                    "ShopSphere is a multi-vendor marketplace homepage preview built with Next.js, TypeScript, and Tailwind CSS.",
                })
              }
              className="hover:text-[#2563EB] transition-colors"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() =>
                openNotice({
                  tag: "Preview Notice",
                  title: "Contact ShopSphere",
                  message:
                    "Email support@shopsphere.in or call +91 800-120-4500 (Mon – Sat, 9:00 AM – 8:00 PM IST).",
                })
              }
              className="hover:text-[#2563EB] transition-colors"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() =>
                openNotice({
                  tag: "Preview Notice",
                  title: "Privacy Policy",
                  message:
                    "A dedicated Privacy Policy page has not been created yet. No personal data is collected or transmitted by this preview.",
                })
              }
              className="hover:text-[#2563EB] transition-colors"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
