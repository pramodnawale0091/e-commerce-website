/**
 * Pure validation helpers for administrator seller application review.
 *
 * Keep this module free of Next.js, database, and Supabase client imports so
 * it can be shared by Server Actions, the admin DAL/repository, and tests.
 */

export const REJECTION_REASON_MIN_LENGTH = 3;
export const REJECTION_REASON_MAX_LENGTH = 500;

export const ADMIN_SELLER_VALIDATION_MESSAGES = {
  rejectionReasonRequired: "Enter a reason for rejecting this application.",
  rejectionReasonInvalid:
    "Enter a rejection reason between 3 and 500 characters.",
  rejectionReasonTooLong: "Rejection reason must be 500 characters or fewer.",
  forbiddenFields:
    "Seller identity, admin identity, and approval fields cannot be set from this form.",
  invalidApplication: "Select a valid seller application.",
} as const;

export const FORBIDDEN_ADMIN_SELLER_INPUT_KEYS = [
  "id",
  "sellerId",
  "seller_id",
  "adminId",
  "admin_id",
  "userId",
  "user_id",
  "role",
  "approvalStatus",
  "approval_status",
  "approvedAt",
  "approved_at",
  "rejection_reason",
  "is_admin",
  "isAdmin",
  "adminRole",
  "admin_role",
] as const;

// Catches attempts such as `user_metadata[role]` or `admin.approval_status`
// without blocking the legitimate `rejectionReason` field.
const FORBIDDEN_FIELD_PATTERN = /role|approval|approved|admin/;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RejectionReasonValidationResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: string };

export interface AdminSellerReviewErrors {
  readonly rejectionReason?: string;
  readonly form?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasDisallowedControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code === 0x09 || code === 0x0a || code === 0x0d) {
      continue;
    }
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

/**
 * Validates and normalizes a seller application identifier from a route or
 * bound action argument. Invalid identifiers never reach the database.
 */
export function normalizeSellerApplicationId(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized || !UUID_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

export function validateRejectionReason(
  rawValue: unknown
): RejectionReasonValidationResult {
  if (typeof rawValue !== "string") {
    return {
      ok: false,
      error: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    };
  }
  if (hasDisallowedControlCharacters(rawValue)) {
    return {
      ok: false,
      error: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    };
  }

  const reason = rawValue.replace(/\r\n?/g, "\n").trim();
  if (!reason) {
    return {
      ok: false,
      error: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonRequired,
    };
  }

  const length = characterLength(reason);
  if (length > REJECTION_REASON_MAX_LENGTH) {
    return {
      ok: false,
      error: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonTooLong,
    };
  }
  if (length < REJECTION_REASON_MIN_LENGTH) {
    return {
      ok: false,
      error: ADMIN_SELLER_VALIDATION_MESSAGES.rejectionReasonInvalid,
    };
  }

  return { ok: true, value: reason };
}

export function isForbiddenAdminSellerFieldName(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  if (
    (FORBIDDEN_ADMIN_SELLER_INPUT_KEYS as readonly string[]).some(
      (forbidden) => forbidden.toLowerCase() === normalized
    )
  ) {
    return true;
  }

  return FORBIDDEN_FIELD_PATTERN.test(normalized);
}

/**
 * Checks form field names for attempted identity, role, or approval tampering.
 * Only `rejectionReason` is a legitimate field on the reject form.
 */
export function hasForbiddenAdminSellerFormFields(
  formData: FormData
): boolean {
  try {
    for (const key of formData.keys()) {
      if (isForbiddenAdminSellerFieldName(key)) {
        return true;
      }
    }
  } catch {
    // A malformed FormData iterator is handled by validation as missing input.
  }
  return false;
}

export function hasForbiddenAdminSellerInput(input: unknown): boolean {
  if (!isRecord(input)) {
    return false;
  }
  return Object.keys(input).some((key) => isForbiddenAdminSellerFieldName(key));
}
