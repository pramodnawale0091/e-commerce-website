import "server-only";

import { NextResponse, type NextRequest } from "next/server.js";
import type { createClient as createServerClient } from "../../../lib/supabase/server";
import { mapAuthError, type AuthErrorCode } from "../../../lib/auth/errors";
import {
  DEFAULT_AUTH_REDIRECT,
  sanitizeRedirectDestination,
} from "../../../lib/auth/validation";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;
type VerifyOtpParams = Parameters<ServerSupabaseClient["auth"]["verifyOtp"]>[0];
type EmailOtpType = Extract<VerifyOtpParams, { token_hash: string }>["type"];

// Explicit allowlist of the EmailOtpType values supported by the installed
// Supabase SDK. `satisfies` keeps this list aligned with the SDK type so a
// dependency change cannot silently make an entry invalid.
const SUPPORTED_EMAIL_OTP_TYPES = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
] as const satisfies readonly EmailOtpType[];

type SupportedEmailOtpType = (typeof SUPPORTED_EMAIL_OTP_TYPES)[number];

function parseSupportedEmailOtpType(
  rawValue: string | null
): SupportedEmailOtpType | null {
  if (typeof rawValue !== "string") {
    return null;
  }
  const candidate = rawValue.trim().toLowerCase();
  for (const supportedType of SUPPORTED_EMAIL_OTP_TYPES) {
    if (supportedType === candidate) {
      return supportedType;
    }
  }
  return null;
}

interface AuthCallbackRouteContext {
  params: Promise<Record<string, never>>;
}

interface AuthCallbackDependencies {
  readonly createClient: () => Promise<ServerSupabaseClient>;
}

const RESET_PASSWORD_DESTINATION = "/reset-password";
const LOGIN_DESTINATION = "/login";

function hasCallbackDestinationPath(
  destination: string,
  expectedPathname: string
): boolean {
  try {
    const url = new URL(destination, "https://shopsphere.invalid");
    return (
      url.origin === "https://shopsphere.invalid" &&
      url.pathname === expectedPathname
    );
  } catch {
    return false;
  }
}

function redirectWithNoStore(
  request: NextRequest,
  destination: string
): NextResponse {
  // Defense in depth: every redirect destination passes through the shared
  // same-origin sanitizer, even the fixed error destinations constructed here.
  const safeDestination = sanitizeRedirectDestination(
    destination,
    DEFAULT_AUTH_REDIRECT
  );
  const response = NextResponse.redirect(
    new URL(safeDestination, request.url)
  );
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, must-revalidate, max-age=0"
  );
  response.headers.set("Expires", "0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

function redirectToLoginError(
  request: NextRequest,
  errorCode: AuthErrorCode
): NextResponse {
  return redirectWithNoStore(
    request,
    `${LOGIN_DESTINATION}?error=${encodeURIComponent(errorCode)}`
  );
}

/**
 * Maps exchange/link failures into the fixed safe error codes from the
 * existing auth error contract. Raw provider details never leave this module.
 */
function mapCallbackError(error: unknown): AuthErrorCode {
  const { code } = mapAuthError(error);
  if (
    code === "network" ||
    code === "configuration" ||
    code === "rate_limited" ||
    code === "link_invalid_or_expired"
  ) {
    return code;
  }
  return "link_invalid_or_expired";
}

async function createDefaultClient(): Promise<ServerSupabaseClient> {
  // Loaded lazily so route tests can inject a mocked Supabase client without
  // resolving Next.js request APIs. Production uses the existing public
  // request-scoped server client, preserving its SSR cookie adapter.
  const { createClient } = await import("../../../lib/supabase/server");
  return createClient();
}

export async function GET(
  request: NextRequest,
  context: AuthCallbackRouteContext,
  overrides: Partial<AuthCallbackDependencies> = {}
): Promise<NextResponse> {
  void context;

  const url = new URL(request.url);
  const { searchParams } = url;

  // Supabase may send provider link errors (for example otp_expired) instead
  // of a code. They are mapped to fixed safe codes and never reflected.
  const providerErrorCode =
    searchParams.get("error_code")?.trim() ||
    searchParams.get("error")?.trim() ||
    null;
  const rawCode = searchParams.get("code");
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  const rawTokenHash = searchParams.get("token_hash");
  const tokenHash =
    typeof rawTokenHash === "string" ? rawTokenHash.trim() : "";

  // Flow precedence: a non-empty token_hash selects the token_hash + type
  // verification flow exclusively. The PKCE code flow is used only when
  // token_hash is absent or blank. Both flows are never attempted together.
  const selectedOtpType = tokenHash
    ? parseSupportedEmailOtpType(searchParams.get("type"))
    : null;

  if (tokenHash && !selectedOtpType) {
    return redirectToLoginError(request, "link_invalid_or_expired");
  }

  if (!tokenHash && !code) {
    return redirectToLoginError(
      request,
      mapCallbackError(
        providerErrorCode ? { code: providerErrorCode } : undefined
      )
    );
  }

  const createClient = overrides.createClient ?? createDefaultClient;
  let supabase: ServerSupabaseClient;
  try {
    supabase = await createClient();
  } catch (error) {
    return redirectToLoginError(request, mapCallbackError(error));
  }

  try {
    if (tokenHash && selectedOtpType) {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: selectedOtpType,
      });

      // A session must exist before any post-callback redirect is issued.
      if (error || !data?.session) {
        return redirectToLoginError(request, mapCallbackError(error));
      }
    } else {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);

      // A session must exist before any post-callback redirect is issued. This
      // applies to both email confirmation and password recovery flows.
      if (error || !data?.session) {
        return redirectToLoginError(request, mapCallbackError(error));
      }
    }
  } catch (error) {
    return redirectToLoginError(request, mapCallbackError(error));
  }

  const requestedNext = searchParams.get("next");
  const safeNext = sanitizeRedirectDestination(
    requestedNext,
    DEFAULT_AUTH_REDIRECT
  );
  const recoveryType =
    selectedOtpType === "recovery" ||
    searchParams.get("type")?.trim().toLowerCase() === "recovery";
  const recoveryDestination = hasCallbackDestinationPath(
    safeNext,
    RESET_PASSWORD_DESTINATION
  );

  // Recovery callbacks always land on the fixed local reset-password route,
  // regardless of a supplied next value. Other callbacks use the sanitized
  // same-origin destination with /account as the fallback.
  const destination =
    recoveryType || recoveryDestination
      ? RESET_PASSWORD_DESTINATION
      : safeNext;

  return redirectWithNoStore(request, destination);
}
