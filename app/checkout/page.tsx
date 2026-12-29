import type { Metadata } from "next";
import Header from "../components/header";
import Footer from "../components/footer";
import CheckoutView from "../components/checkout-view";

export const metadata: Metadata = {
  title: "Checkout — ShopSphere Marketplace",
  description:
    "Review your ShopSphere order and proceed to secure checkout.",
};

export default function CheckoutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1">
        <CheckoutView />
      </main>
      <Footer />
    </div>
  );
}
