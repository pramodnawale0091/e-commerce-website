import "server-only";

import type { AuthProfile } from "../auth/dal";
import type { createClient as createServerClient } from "../supabase/server";
import type { SellerApprovalStatus } from "../seller/dal";
import { mapSellerError, type SellerErrorMapping } from "../seller/errors";
import {
  normalizeSellerApplicationId,
  validateRejectionReason,
} from "./seller-review-validation";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export const ADMIN_SELLER_REVIEW_TABLE = "seller_profiles" as const;

export const ADMIN_SELLER_MUTATION_PROJECTION =
  "id, approval_status, rejection_reason, approved_at" as const;

export interface AdminSellerMutationSummary {
  readonly id: string;
  readonly approvalStatus: Extract<
    SellerApprovalStatus,
    "approved" | "rejected"
  >;
  readonly rejectionReason: string | null;
  readonly approvedAt: string | null;
}

export type AdminSellerMutationResult =
  | { readonly status: "updated"; readonly application: AdminSellerMutationSummary }
  | { readonly status: "not_pending" }
  | { readonly status: "error"; readonly error: SellerErrorMapping };

export interface AdminSellerReviewRepositoryDependencies {
  readonly requireAdmin: () => Promise<AuthProfile>;
  readonly createClient: () => Promise<ServerSupabaseClient>;
}

export interface AdminSellerReviewRepository {
  approvePendingSellerApplication(
    sellerId: string
  ): Promise<AdminSellerMutationResult>;
  rejectPendingSellerApplication(
    sellerId: string,
    rejectionReason: string
  ): Promise<AdminSellerMutationResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNullableTimestamp(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" &&
      value.trim() !== "" &&
      Number.isFinite(Date.parse(value)))
  );
}

function errorResult(error?: unknown): AdminSellerMutationResult {
  return { status: "error", error: mapSellerError(error) };
}

function forbiddenErrorResult(): AdminSellerMutationResult {
  return { status: "error", error: mapSellerError({ code: "forbidden" }) };
}

function mapMutationRow(
  row: unknown,
  expectedSellerId: string,
  expectedStatus: "approved" | "rejected"
): AdminSellerMutationSummary | null {
  if (!isRecord(row)) {
    return null;
  }

  const {
    id,
    approval_status: approvalStatus,
    rejection_reason: rejectionReason,
    approved_at: approvedAt,
  } = row;

  if (
    id !== expectedSellerId ||
    (approvalStatus !== "approved" && approvalStatus !== "rejected") ||
    approvalStatus !== expectedStatus ||
    (rejectionReason !== null && typeof rejectionReason !== "string") ||
    !isNullableTimestamp(approvedAt)
  ) {
    return null;
  }

  return {
    id,
    approvalStatus,
    rejectionReason,
    approvedAt,
  };
}

/**
 * Server-only administrator seller review repository.
 *
 * Every mutation verifies the administrator, uses the request-scoped Supabase
 * client under RLS, validates the seller application id, and performs a
 * conditional update limited to `approval_status = 'pending'`. `approved_at`
 * is never written here; the database trigger owns it.
 */
export function createAdminSellerReviewRepository(
  overrides: Partial<AdminSellerReviewRepositoryDependencies> = {}
): AdminSellerReviewRepository {
  const dependencies: AdminSellerReviewRepositoryDependencies = {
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

  async function updatePendingApplication(
    sellerId: string,
    expectedStatus: "approved" | "rejected",
    buildPayload: () =>
      | {
          readonly ok: true;
          readonly payload:
            | { readonly approval_status: "approved" }
            | {
                readonly approval_status: "rejected";
                readonly rejection_reason: string;
              };
        }
      | { readonly ok: false; readonly error: string }
  ): Promise<AdminSellerMutationResult> {
    if (!(await isAuthorizedAdmin())) {
      return forbiddenErrorResult();
    }

    const normalizedSellerId = normalizeSellerApplicationId(sellerId);
    if (!normalizedSellerId) {
      return errorResult({ code: "invalid_input" });
    }

    const builtPayload = buildPayload();
    if (!builtPayload.ok) {
      return errorResult({ code: "invalid_input", message: builtPayload.error });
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
        .update(builtPayload.payload)
        .eq("id", normalizedSellerId)
        .eq("approval_status", "pending")
        .select(ADMIN_SELLER_MUTATION_PROJECTION)
        .maybeSingle();

      if (error) {
        return errorResult(error);
      }
      if (data === null) {
        return { status: "not_pending" };
      }

      const application = mapMutationRow(
        data,
        normalizedSellerId,
        expectedStatus
      );
      if (!application) {
        return errorResult(undefined);
      }

      return { status: "updated", application };
    } catch (error) {
      return errorResult(error);
    }
  }

  async function approvePendingSellerApplication(
    sellerId: string
  ): Promise<AdminSellerMutationResult> {
    return updatePendingApplication(sellerId, "approved", () => ({
      ok: true,
      payload: { approval_status: "approved" },
    }));
  }

  async function rejectPendingSellerApplication(
    sellerId: string,
    rejectionReason: string
  ): Promise<AdminSellerMutationResult> {
    return updatePendingApplication(sellerId, "rejected", () => {
      const validation = validateRejectionReason(rejectionReason);
      if (!validation.ok) {
        return { ok: false, error: validation.error };
      }
      return {
        ok: true,
        payload: {
          approval_status: "rejected",
          rejection_reason: validation.value,
        },
      };
    });
  }

  return {
    approvePendingSellerApplication,
    rejectPendingSellerApplication,
  };
}

const defaultRepository = createAdminSellerReviewRepository();

export function approvePendingSellerApplication(
  sellerId: string
): Promise<AdminSellerMutationResult> {
  return defaultRepository.approvePendingSellerApplication(sellerId);
}

export function rejectPendingSellerApplication(
  sellerId: string,
  rejectionReason: string
): Promise<AdminSellerMutationResult> {
  return defaultRepository.rejectPendingSellerApplication(
    sellerId,
    rejectionReason
  );
}
