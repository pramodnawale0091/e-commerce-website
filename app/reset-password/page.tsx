import type { Metadata } from "next";
import { Suspense } from "react";
import Header from "../components/header";
import Footer from "../components/footer";
import AuthCard from "../components/auth/auth-card";
import ResetPasswordForm, {
  ResetPasswordUnavailable,
} from "../components/auth/reset-password-form";
import { updatePasswordAction } from "../../lib/auth/actions";
import { getCurrentUser } from "../../lib/auth/dal";
import { AUTH_ERROR_MESSAGES } from "../../lib/auth/errors";

export const metadata: Metadata = {
  title: "Reset Password | ShopSphere",
  description: "Set a new password for your ShopSphere account.",
};

function ResetPasswordFallback() {
  return (
    <div
      className="mx-auto w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading password reset form"
    >
      <div className="h-8 w-1/2 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-6 space-y-5">
        {["password", "confirm-password"].map((field) => (
          <div key={field} className="space-y-1.5">
            <div className="h-4 w-1/3 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
            <div className="h-11 w-full rounded-xl bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
        <div className="h-11 w-full rounded-full bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      </div>
    </div>
  );
}

async function ResetPasswordContent() {
  const user = await getCurrentUser();

  return (
    <AuthCard
      title="Reset your password"
      description="Choose a new password for your ShopSphere account."
    >
      {user ? (
        <ResetPasswordForm updatePasswordAction={updatePasswordAction} />
      ) : (
        <ResetPasswordUnavailable
          message={AUTH_ERROR_MESSAGES.link_invalid_or_expired}
        />
      )}
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<ResetPasswordFallback />}>
            <ResetPasswordContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
