import type { Metadata } from "next";
import Header from "../components/header";
import Footer from "../components/footer";
import CartView from "../components/cart-view";

export const metadata: Metadata = {
  title: "Shopping Cart — ShopSphere Marketplace",
  description:
    "Review the items in your ShopSphere cart, update quantities, check delivery charges, and proceed to checkout.",
};

export default function CartPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1">
        <CartView />
      </main>
      <Footer />
    </div>
  );
}
