import "server-only";

import type { AuthProfile } from "../auth/dal";
import type { createClient as createServerClient } from "../supabase/server";
import {
  SELLER_APPROVAL_STATUSES,
  type SellerApprovalStatus,
} from "../seller/dal";
import { mapSellerError, type SellerErrorMapping } from "../seller/errors";
import { normalizeSellerApplicationId } from "./seller-review-validation";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export const ADMIN_SELLER_REVIEW_TABLE = "seller_profiles" as const;

export const ADMIN_SELLER_LIST_PROJECTION =
  "id, business_name, business_email, city, state, country, approval_status, created_at" as const;

export const ADMIN_SELLER_DETAIL_PROJECTION =
  "id, business_name, business_description, business_email, business_phone, gstin, pan_number, address_line1, address_line2, city, state, postal_code, country, approval_status, rejection_reason, approved_at, created_at" as const;

/**
 * Minimal fields shown in the pending review queue. No auth metadata,
 * passwords, tokens, or unrelated customer data are selected.
 */
export interface AdminSellerListItem {
  readonly id: string;
  readonly businessName: string;
  readonly businessEmail: string | null;
  readonly city: string | null;
  readonly state: string | null;
  readonly country: string;
  readonly approvalStatus: Extract<SellerApprovalStatus, "pending">;
  readonly createdAt: string;
}

/**
 * Business and KYC fields required for an administrator to review one seller
 * application. Returned only to verified administrators under RLS.
 */
export interface AdminSellerApplicationDetail {
  readonly id: string;
  readonly businessName: string;
  readonly businessDescription: string | null;
  readonly businessEmail: string | null;
  readonly businessPhone: string | null;
  readonly gstin: string | null;
  readonly panNumber: string | null;
  readonly addressLine1: string | null;
  readonly addressLine2: string | null;
  readonly city: string | null;
  readonly state: string | null;
  readonly postalCode: string | null;
  readonly country: string;
  readonly approvalStatus: SellerApprovalStatus;
  readonly rejectionReason: string | null;
  readonly approvedAt: string | null;
  readonly createdAt: string;
}

export type AdminSellerListResult =
  | {
      readonly status: "ok";
      readonly applications: readonly AdminSellerListItem[];
    }
  | { readonly status: "error"; readonly error: SellerErrorMapping };

export type AdminSellerLookupResult =
  | { readonly status: "found"; readonly application: AdminSellerApplicationDetail }
  | { readonly status: "not_found" }
  | { readonly status: "error"; readonly error: SellerErrorMapping };

export interface AdminSellerReviewDalDependencies {
  readonly requireAdmin: () => Promise<AuthProfile>;
  readonly createClient: () => Promise<ServerSupabaseClient>;
}

export interface AdminSellerReviewDal {
  listPendingSellerApplications(): Promise<AdminSellerListResult>;
  getSellerApplicationForAdmin(
    sellerId: string
  ): Promise<AdminSellerLookupResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSellerApprovalStatus(value: unknown): value is SellerApprovalStatus {
  return (
    typeof value === "string" &&
    (SELLER_APPROVAL_STATUSES as readonly string[]).includes(value)
  );
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    Number.isFinite(Date.parse(value))
  );
}

function isNullableTimestamp(value: unknown): value is string | null {
  return value === null || isTimestamp(value);
}

function errorResult(error?: unknown): {
  readonly status: "error";
  readonly error: SellerErrorMapping;
} {
  return { status: "error", error: mapSellerError(error) };
}

function forbiddenErrorResult(): {
  readonly status: "error";
  readonly error: SellerErrorMapping;
} {
  return { status: "error", error: mapSellerError({ code: "forbidden" }) };
}

function mapListItem(row: unknown): AdminSellerListItem | null {
  if (!isRecord(row)) {
    return null;
  }

  const {
    id,
    business_name: businessName,
    business_email: businessEmail,
    city,
    state,
    country,
    approval_status: approvalStatus,
    created_at: createdAt,
  } = row;

  if (
    typeof id !== "string" ||
    typeof businessName !== "string" ||
    !isNullableString(businessEmail) ||
    !isNullableString(city) ||
    !isNullableString(state) ||
    typeof country !== "string" ||
    approvalStatus !== "pending" ||
    !isTimestamp(createdAt)
  ) {
    return null;
  }

  return {
    id,
    businessName,
    businessEmail,
    city,
    state,
    country,
    approvalStatus: "pending",
    createdAt,
  };
}

function mapDetailRow(row: unknown): AdminSellerApplicationDetail | null {
  if (!isRecord(row)) {
    return null;
  }

  const {
    id,
    business_name: businessName,
    business_description: businessDescription,
    business_email: businessEmail,
    business_phone: businessPhone,
    gstin,
    pan_number: panNumber,
    address_line1: addressLine1,
    address_line2: addressLine2,
    city,
    state,
    postal_code: postalCode,
    country,
    approval_status: approvalStatus,
    rejection_reason: rejectionReason,
    approved_at: approvedAt,
    created_at: createdAt,
  } = row;

  if (
    typeof id !== "string" ||
    typeof businessName !== "string" ||
    !isNullableString(businessDescription) ||
    !isNullableString(businessEmail) ||
    !isNullableString(businessPhone) ||
    !isNullableString(gstin) ||
    !isNullableString(panNumber) ||
    !isNullableString(addressLine1) ||
    !isNullableString(addressLine2) ||
    !isNullableString(city) ||
    !isNullableString(state) ||
    !isNullableString(postalCode) ||
    typeof country !== "string" ||
    !isSellerApprovalStatus(approvalStatus) ||
    !isNullableString(rejectionReason) ||
    !isNullableTimestamp(approvedAt) ||
    !isTimestamp(createdAt)
  ) {
    return null;
  }

  return {
    id,
    businessName,
    businessDescription,
    businessEmail,
    businessPhone,
    gstin,
    panNumber,
    addressLine1,
    addressLine2,
    city,
    state,
    postalCode,
    country,
    approvalStatus,
    rejectionReason,
    approvedAt,
    createdAt,
  };
}

/**
 * Server-only administrator seller review Data Access Layer.
 *
 * Every operation verifies the administrator with the existing auth DAL's
 * `requireRole("admin")` and uses the request-scoped Supabase client under RLS.
 * Administrator and seller identities are never accepted as authorization
 * claims, and no service-role credentials or RLS bypasses are used.
 */
export function createAdminSellerReviewDal(
  overrides: Partial<AdminSellerReviewDalDependencies> = {}
): AdminSellerReviewDal {
  const dependencies: AdminSellerReviewDalDependencies = {
    async requireAdmin() {
      const { requireRole } = await import("../auth/dal");
      return requireRole("admin");
    },
    async createClient() {
      const { createClient } = await import("../supabase/server");
      return createClient();
    },
    ...overrides,
  };

  async function isAuthorizedAdmin(): Promise<boolean> {
    try {
      const profile = await dependencies.requireAdmin();
      return (
        isRecord(profile) &&
        profile.role === "admin" &&
        typeof profile.id === "string" &&
        profile.id.trim() !== ""
      );
    } catch {
      return false;
    }
  }

  async function listPendingSellerApplications(): Promise<AdminSellerListResult> {
    if (!(await isAuthorizedAdmin())) {
      return forbiddenErrorResult();
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return errorResult(error);
    }

    try {
      const { data, error } = await supabase
        .from(ADMIN_SELLER_REVIEW_TABLE)
        .select(ADMIN_SELLER_LIST_PROJECTION)
        .eq("approval_status", "pending")
        .order("created_at", { ascending: true });

      if (error) {
        return errorResult(error);
      }
      if (!Array.isArray(data)) {
        return errorResult(undefined);
      }

      const applications: AdminSellerListItem[] = [];
      for (const row of data) {
        const mapped = mapListItem(row);
        if (!mapped) {
          return errorResult(undefined);
        }
        applications.push(mapped);
      }

      return { status: "ok", applications };
    } catch (error) {
      return errorResult(error);
    }
  }

  async function getSellerApplicationForAdmin(
    sellerId: string
  ): Promise<AdminSellerLookupResult> {
    if (!(await isAuthorizedAdmin())) {
      return forbiddenErrorResult();
    }

    const normalizedSellerId = normalizeSellerApplicationId(sellerId);
    if (!normalizedSellerId) {
      return { status: "not_found" };
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return errorResult(error);
    }

    try {
      const { data, error } = await supabase
        .from(ADMIN_SELLER_REVIEW_TABLE)
        .select(ADMIN_SELLER_DETAIL_PROJECTION)
        .eq("id", normalizedSellerId)
        .maybeSingle();

      if (error) {
        return errorResult(error);
      }
      if (data === null) {
        return { status: "not_found" };
      }

      const application = mapDetailRow(data);
      if (!application || application.id !== normalizedSellerId) {
        return errorResult(undefined);
      }

      return { status: "found", application };
    } catch (error) {
      return errorResult(error);
    }
  }

  return {
    listPendingSellerApplications,
    getSellerApplicationForAdmin,
  };
}

const defaultDal = createAdminSellerReviewDal();

export function listPendingSellerApplications(): Promise<AdminSellerListResult> {
  return defaultDal.listPendingSellerApplications();
}

export function getSellerApplicationForAdmin(
  sellerId: string
): Promise<AdminSellerLookupResult> {
  return defaultDal.getSellerApplicationForAdmin(sellerId);
}
