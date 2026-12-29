import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Header from "../components/header";
import Footer from "../components/footer";
import AuthCard from "../components/auth/auth-card";
import FormMessage from "../components/auth/form-message";
import { logoutAction } from "../../lib/auth/actions";
import { getCurrentProfile, requireUser } from "../../lib/auth/dal";

export const metadata: Metadata = {
  title: "My Account | ShopSphere",
  description: "Manage your ShopSphere account.",
};

const PRIMARY_LINK_CLASS_NAME =
  "inline-flex w-full items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const SIGN_OUT_BUTTON_CLASS_NAME =
  "inline-flex w-full items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-6 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

function AccountFallback() {
  return (
    <div
      className="mx-auto w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading account details"
    >
      <div className="h-8 w-1/2 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-6 space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        {["name", "email"].map((field) => (
          <div key={field} className="space-y-1.5">
            <div className="h-3 w-1/4 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-2/3 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="h-11 w-full rounded-full bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
        <div className="h-11 w-full rounded-full bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      </div>
    </div>
  );
}

async function signOutAction(): Promise<void> {
  "use server";
  await logoutAction();
}

function AccountActions() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Link href="/products" className={PRIMARY_LINK_CLASS_NAME}>
        Continue Shopping
      </Link>
      <form action={signOutAction}>
        <button type="submit" className={SIGN_OUT_BUTTON_CLASS_NAME}>
          Sign out
        </button>
      </form>
    </div>
  );
}

async function AccountContent() {
  const user = await requireUser("/account");
  const profile = await getCurrentProfile();

  if (!profile) {
    return (
      <AuthCard
        title="My account"
        description="View your ShopSphere account details."
      >
        <div className="space-y-5">
          <FormMessage variant="info">
            We couldn&apos;t load your account profile right now. Please try
            again later.
          </FormMessage>
          <AccountActions />
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="My account"
      description="View your ShopSphere account details."
    >
      <div className="space-y-5">
        <section
          aria-labelledby="account-details-heading"
          className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
        >
          <h2
            id="account-details-heading"
            className="text-sm font-semibold text-[#0F172A]"
          >
            Account details
          </h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div>
              <dt className="font-medium text-[#64748B]">Full name</dt>
              <dd className="mt-1 break-words font-semibold text-[#0F172A]">
                {profile.fullName}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Email</dt>
              <dd className="mt-1 break-words font-semibold text-[#0F172A]">
                {user.email ?? "Email unavailable"}
              </dd>
            </div>
          </dl>
        </section>

        <AccountActions />
      </div>
    </AuthCard>
  );
}

export default function AccountPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<AccountFallback />}>
            <AccountContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
