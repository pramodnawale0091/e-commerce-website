/**
 * Safe mapping from Supabase/Postgres seller errors to user-facing messages.
 *
 * Raw upstream messages, identifiers, constraint names, stack traces, and
 * database details must never be returned to callers. Messages are fixed per
 * code and never interpolate caller or database content.
 */

export type SellerErrorCode =
  | "duplicate_gstin"
  | "forbidden"
  | "invalid_input"
  | "seller_not_found"
  | "network"
  | "configuration"
  | "generic";

export interface SellerErrorMapping {
  readonly code: SellerErrorCode;
  readonly message: string;
}

export const SELLER_ERROR_MESSAGES: Readonly<
  Record<SellerErrorCode, string>
> = {
  duplicate_gstin: "A seller application with this GSTIN already exists.",
  forbidden: "You do not have permission to perform this action.",
  invalid_input: "Please check your seller details and try again.",
  seller_not_found: "We couldn't find that seller application.",
  network:
    "We couldn't reach the seller service. Check your connection and try again.",
  configuration:
    "Seller services are temporarily unavailable. Please try again later.",
  generic: "Something went wrong. Please try again.",
};

const ERROR_CODE_MAP: Readonly<Record<string, SellerErrorCode>> = {
  duplicate_gstin: "duplicate_gstin",
  gstin_already_exists: "duplicate_gstin",
  gstin_taken: "duplicate_gstin",
  insufficient_privilege: "forbidden",
  permission_denied: "forbidden",
  forbidden: "forbidden",
  rls_denied: "forbidden",
  row_level_security_violation: "forbidden",
  invalid_input: "invalid_input",
  validation_failed: "invalid_input",
  seller_not_found: "seller_not_found",
  application_not_found: "seller_not_found",
  not_found: "seller_not_found",
  network: "network",
  configuration: "configuration",
};

// Postgres SQLSTATE and PostgREST error codes, stored lowercased.
const SQLSTATE_MAP: Readonly<Record<string, SellerErrorCode>> = {
  "42501": "forbidden",
  "23502": "invalid_input",
  "23503": "invalid_input",
  "23514": "invalid_input",
  "22p02": "invalid_input",
  "22001": "invalid_input",
  "22003": "invalid_input",
  pgrst116: "seller_not_found",
  pgrst301: "forbidden",
  pgrst302: "forbidden",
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

function readSearchableText(error: unknown): string {
  if (typeof error === "string") {
    return error.toLowerCase();
  }
  if (!isRecord(error)) {
    return "";
  }

  const parts: string[] = [];
  for (const key of ["message", "details", "hint", "constraint", "index"]) {
    const value = error[key];
    if (typeof value === "string") {
      parts.push(value.toLowerCase());
    }
  }
  return parts.join(" ");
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
  return (
    message.includes("fetch failed") ||
    message.includes("network request failed") ||
    message.includes("failed to fetch") ||
    message.includes("load failed") ||
    message.includes("econnrefused") ||
    message.includes("econnreset") ||
    message.includes("enotfound") ||
    message.includes("etimedout") ||
    message.includes("eai_again") ||
    message.includes("socket hang up") ||
    message.includes("networkerror")
  );
}

function isDuplicateGstin(error: unknown, errorCode: string): boolean {
  if (errorCode !== "23505" && errorCode !== "unique_violation") {
    return false;
  }

  // Only a unique violation that names the GSTIN index/constraint is mapped
  // to duplicate_gstin. Other unique violations (for example a primary key
  // collision on the application row) stay generic.
  return readSearchableText(error).includes("gstin");
}

function mappingFor(code: SellerErrorCode): SellerErrorMapping {
  return { code, message: SELLER_ERROR_MESSAGES[code] };
}

/**
 * Maps an unknown seller-related error to a safe code and user-facing
 * message. Never returns or reflects the original error content.
 */
export function mapSellerError(error: unknown): SellerErrorMapping {
  if (isConfigurationError(error)) {
    return mappingFor("configuration");
  }

  const errorCode = readErrorCode(error);
  if (errorCode) {
    if (isDuplicateGstin(error, errorCode)) {
      return mappingFor("duplicate_gstin");
    }

    const mappedCode = ERROR_CODE_MAP[errorCode];
    if (mappedCode) {
      return mappingFor(mappedCode);
    }

    const sqlStateCode = SQLSTATE_MAP[errorCode];
    if (sqlStateCode) {
      return mappingFor(sqlStateCode);
    }

    if (errorCode === "23505" || errorCode === "unique_violation") {
      return mappingFor("generic");
    }
  }

  if (isNetworkError(error)) {
    return mappingFor("network");
  }

  const status = readStatus(error);
  if (status === 0 || status === 408) {
    return mappingFor("network");
  }
  if (status !== null && status >= 500) {
    return mappingFor("network");
  }
  if (status === 401 || status === 403) {
    return mappingFor("forbidden");
  }
  if (status === 404) {
    return mappingFor("seller_not_found");
  }
  if (status === 400 || status === 409 || status === 422) {
    return mappingFor("invalid_input");
  }

  return mappingFor("generic");
}

export function getSafeSellerErrorMessage(error: unknown): string {
  return mapSellerError(error).message;
}
