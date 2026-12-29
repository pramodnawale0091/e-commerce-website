import type { Metadata } from "next";
import Link from "next/link";
import Header from "../components/header";
import Footer from "../components/footer";
import AuthCard from "../components/auth/auth-card";
import SignupForm from "../components/auth/signup-form";
import {
  resendVerificationAction,
  signupAction,
} from "../../lib/auth/actions";

export const metadata: Metadata = {
  title: "Create Account | ShopSphere",
  description: "Create your ShopSphere customer account.",
};

export default function SignupPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <AuthCard
            title="Create your account"
            description="Join ShopSphere to save favorites, check out faster, and manage your orders."
          >
            <SignupForm
              signupAction={signupAction}
              resendVerificationAction={resendVerificationAction}
            />
            <p className="mt-6 text-center text-sm text-[#64748B]">
              Already have an account?{" "}
              <Link
                href="/login"
                className="rounded-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                Sign in
              </Link>
            </p>
          </AuthCard>
        </div>
      </main>
      <Footer />
    </div>
  );
}
