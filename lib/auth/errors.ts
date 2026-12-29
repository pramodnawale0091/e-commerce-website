/**
 * Safe mapping from Supabase authentication errors to user-facing messages.
 *
 * Raw upstream messages, identifiers, tokens, stack traces, and database
 * details must never be returned to callers. Messages also avoid revealing
 * whether a given email address exists.
 */

export type AuthErrorCode =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limited"
  | "weak_password"
  | "invalid_email"
  | "signup_unavailable"
  | "email_in_use_generic"
  | "link_invalid_or_expired"
  | "session_expired"
  | "same_password"
  | "invalid_request"
  | "network"
  | "configuration"
  | "generic";

export interface AuthErrorMapping {
  readonly code: AuthErrorCode;
  readonly message: string;
}

export const AUTH_ERROR_MESSAGES: Readonly<Record<AuthErrorCode, string>> = {
  invalid_credentials: "Incorrect email or password. Please try again.",
  email_not_confirmed:
    "Please verify your email address before signing in. Check your inbox for a verification link.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  weak_password: "Choose a stronger password with at least 8 characters.",
  invalid_email: "Enter a valid email address.",
  signup_unavailable:
    "New account signup is currently unavailable. Please try again later.",
  email_in_use_generic:
    "We couldn't create an account with those details. If you already have an account, try signing in or resetting your password.",
  link_invalid_or_expired:
    "This link is invalid or has expired. Please request a new one.",
  session_expired: "Your session has expired. Please sign in again.",
  same_password:
    "Your new password must be different from your current password.",
  invalid_request: "Please check your details and try again.",
  network:
    "We couldn't reach the authentication service. Check your connection and try again.",
  configuration:
    "Authentication is temporarily unavailable. Please try again later.",
  generic: "Something went wrong. Please try again.",
};

const ERROR_CODE_MAP: Readonly<Record<string, AuthErrorCode>> = {
  invalid_credentials: "invalid_credentials",
  invalid_login_credentials: "invalid_credentials",
  invalid_grant: "invalid_credentials",
  // Account probing: same message as invalid credentials.
  user_not_found: "invalid_credentials",
  email_not_confirmed: "email_not_confirmed",
  over_request_rate_limit: "rate_limited",
  over_email_send_rate_limit: "rate_limited",
  over_sms_send_rate_limit: "rate_limited",
  too_many_requests: "rate_limited",
  rate_limit_exceeded: "rate_limited",
  weak_password: "weak_password",
  weak_password_length: "weak_password",
  weak_password_characters: "weak_password",
  weak_password_pwned: "weak_password",
  email_address_invalid: "invalid_email",
  invalid_email: "invalid_email",
  validation_failed: "invalid_request",
  signup_disabled: "signup_unavailable",
  email_provider_disabled: "signup_unavailable",
  provider_disabled: "signup_unavailable",
  // Account probing: do not confirm that the email is registered.
  user_already_exists: "email_in_use_generic",
  email_exists: "email_in_use_generic",
  otp_expired: "link_invalid_or_expired",
  token_expired: "link_invalid_or_expired",
  invalid_token: "link_invalid_or_expired",
  session_not_found: "session_expired",
  refresh_token_not_found: "session_expired",
  refresh_token_already_used: "session_expired",
  bad_jwt: "session_expired",
  no_authorization: "session_expired",
  same_password: "same_password",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function readErrorCode(error: unknown): string | null {
  if (!isRecord(error)) {
    return null;
  }

  for (const key of ["code", "error_code"]) {
    const value = error[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim().toLowerCase();
    }
  }

  return null;
}

function readStatus(error: unknown): number | null {
  if (!isRecord(error)) {
    return null;
  }

  const value = error.status;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && /^\d{3}$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

function readMessage(error: unknown): string {
  if (typeof error === "string") {
    return error.toLowerCase();
  }
  if (isRecord(error) && typeof error.message === "string") {
    return error.message.toLowerCase();
  }
  return "";
}

function readName(error: unknown): string {
  if (isRecord(error) && typeof error.name === "string") {
    return error.name.toLowerCase();
  }
  return "";
}

function isConfigurationError(error: unknown): boolean {
  const message = readMessage(error);
  return (
    message.includes("missing supabase environment variables") ||
    message.includes("supabase environment variables")
  );
}

function isNetworkError(error: unknown): boolean {
  const name = readName(error);
  if (name === "authretryablefetcherror" || name === "fetchtypeerror") {
    return true;
  }

  const message = readMessage(error);
  if (
    message.includes("fetch failed") ||
    message.includes("network request failed") ||
    message.includes("failed to fetch") ||
    message.includes("load failed") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("etimedout") ||
    message.includes("socket hang up")
  ) {
    return true;
  }

  const status = readStatus(error);
  return status === 0 || (status !== null && status >= 500);
}

function mappingFor(code: AuthErrorCode): AuthErrorMapping {
  return { code, message: AUTH_ERROR_MESSAGES[code] };
}

/**
 * Maps an unknown Supabase error to a safe code and user-facing message.
 * Never returns the original error message.
 */
export function mapAuthError(error: unknown): AuthErrorMapping {
  if (isConfigurationError(error)) {
    return mappingFor("configuration");
  }

  const errorCode = readErrorCode(error);
  if (errorCode) {
    const mappedCode = ERROR_CODE_MAP[errorCode];
    if (mappedCode) {
      return mappingFor(mappedCode);
    }
  }

  const status = readStatus(error);
  if (status === 429) {
    return mappingFor("rate_limited");
  }
  if (status === 0) {
    return mappingFor("network");
  }
  if (status !== null && status >= 500) {
    return mappingFor("network");
  }

  if (isNetworkError(error)) {
    return mappingFor("network");
  }

  if (status === 401) {
    return mappingFor("invalid_credentials");
  }
  if (status === 400 || status === 403 || status === 422) {
    return mappingFor("invalid_request");
  }

  return mappingFor("generic");
}

export function getSafeAuthErrorMessage(error: unknown): string {
  return mapAuthError(error).message;
}
