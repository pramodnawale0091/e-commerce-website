import type { Metadata } from "next";
import { Suspense } from "react";
import Header from "../components/header";
import Footer from "../components/footer";
import AuthCard from "../components/auth/auth-card";
import LoginForm from "../components/auth/login-form";
import { loginAction } from "../../lib/auth/actions";
import {
  AUTH_ERROR_MESSAGES,
  type AuthErrorCode,
} from "../../lib/auth/errors";
import { sanitizeRedirectDestination } from "../../lib/auth/validation";

export const metadata: Metadata = {
  title: "Sign In | ShopSphere",
  description: "Sign in to your ShopSphere account.",
};

interface LoginPageProps {
  readonly searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}

function isAuthErrorCode(value: string): value is AuthErrorCode {
  // AUTH_ERROR_MESSAGES is the fixed allowlist of supported error codes.
  return Object.prototype.hasOwnProperty.call(AUTH_ERROR_MESSAGES, value);
}

function getSafeCallbackErrorMessage(
  rawError: string | string[] | undefined
): string | null {
  if (typeof rawError !== "string" || !isAuthErrorCode(rawError)) {
    return null;
  }
  return AUTH_ERROR_MESSAGES[rawError];
}

function getSafeNextDestination(
  rawNext: string | string[] | undefined
): string | undefined {
  if (typeof rawNext !== "string" || rawNext.trim().length === 0) {
    return undefined;
  }
  return sanitizeRedirectDestination(rawNext);
}

function LoginFallback() {
  return (
    <div
      className="mx-auto w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
      aria-busy="true"
      aria-label="Loading sign in form"
    >
      <div className="h-8 w-1/2 rounded-lg bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F1F5F9] animate-pulse motion-reduce:animate-none" />
      <div className="mt-6 space-y-5">
        {["email", "password"].map((field) => (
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

async function LoginContent({ searchParams }: LoginPageProps) {
  const resolvedSearchParams = await searchParams;
  const callbackErrorMessage = getSafeCallbackErrorMessage(
    resolvedSearchParams.error
  );
  const nextDestination = getSafeNextDestination(resolvedSearchParams.next);

  return (
    <AuthCard
      title="Sign in"
      description="Sign in to your ShopSphere account to check out faster and manage your details."
    >
      <LoginForm
        loginAction={loginAction}
        callbackErrorMessage={callbackErrorMessage}
        nextDestination={nextDestination}
      />
    </AuthCard>
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
      <Header />
      <main className="flex-1 bg-[#F8FAFC]">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Suspense fallback={<LoginFallback />}>
            <LoginContent searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
