import "server-only";

import type { AuthenticatedUser } from "../auth/dal";
import type { createClient as createServerClient } from "../supabase/server";
import { mapSellerError, type SellerErrorMapping } from "./errors";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export const SELLER_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "suspended",
] as const;

export type SellerApprovalStatus = (typeof SELLER_APPROVAL_STATUSES)[number];

/**
 * Minimal seller application status and ownership information.
 *
 * Private KYC/business fields (GSTIN, PAN, contact details, address) are
 * intentionally excluded. Seller identity always comes from the verified
 * authenticated user, never from caller-supplied values.
 */
export interface SellerApplicationStatus {
  readonly id: string;
  readonly businessName: string;
  readonly approvalStatus: SellerApprovalStatus;
  readonly rejectionReason: string | null;
  readonly approvedAt: string | null;
}

export interface SellerDalDependencies {
  readonly createClient: () => Promise<ServerSupabaseClient>;
  readonly getCurrentUser: () => Promise<AuthenticatedUser | null>;
}

/**
 * Outcome of looking up the current user's seller application.
 *
 * `not_found` is returned only for a successful query that matched no row.
 * Database, network, authentication, and malformed-response failures are
 * reported as `error` with a fixed safe mapping so callers can stop safely
 * instead of mistaking a failure for "no application".
 */
export type SellerApplicationLookupResult =
  | { readonly status: "found"; readonly application: SellerApplicationStatus }
  | { readonly status: "not_found" }
  | { readonly status: "error"; readonly error: SellerErrorMapping };

export interface SellerDal {
  getCurrentSellerApplication(): Promise<SellerApplicationLookupResult>;
}

function lookupError(error?: unknown): SellerApplicationLookupResult {
  return { status: "error", error: mapSellerError(error) };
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

function mapSellerApplicationStatusRow(
  row: unknown,
  expectedUserId: string
): SellerApplicationStatus | null {
  if (!isRecord(row)) {
    return null;
  }

  const rowId = row.id;
  const businessName = row.business_name;
  const approvalStatus = row.approval_status;
  const rejectionReason = row.rejection_reason;
  const approvedAt = row.approved_at;

  if (
    rowId !== expectedUserId ||
    typeof businessName !== "string" ||
    !isSellerApprovalStatus(approvalStatus) ||
    (rejectionReason !== null && typeof rejectionReason !== "string") ||
    (approvedAt !== null && typeof approvedAt !== "string")
  ) {
    return null;
  }

  return {
    id: rowId,
    businessName,
    approvalStatus,
    rejectionReason,
    approvedAt,
  };
}

/**
 * Server-only seller Data Access Layer.
 *
 * The current seller application is always looked up for the verified
 * Supabase Auth user returned by the existing auth DAL, under RLS. A
 * successful query with no row reports `not_found`; malformed rows and
 * database, network, or authentication failures report `error` with a fixed
 * safe mapping and never report `not_found`. No service-role credentials or
 * RLS bypasses are used.
 */
export function createSellerDal(
  overrides: Partial<SellerDalDependencies> = {}
): SellerDal {
  const dependencies: SellerDalDependencies = {
    // Loaded lazily so unit tests can inject dependencies without resolving
    // Next.js request APIs. Production uses the existing server client.
    async createClient() {
      const { createClient } = await import("../supabase/server");
      return createClient();
    },
    async getCurrentUser() {
      const { getCurrentUser } = await import("../auth/dal");
      return getCurrentUser();
    },
    ...overrides,
  };

  async function getCurrentSellerApplication(): Promise<SellerApplicationLookupResult> {
    let user: AuthenticatedUser | null;
    try {
      user = await dependencies.getCurrentUser();
    } catch (error) {
      return lookupError(error);
    }

    if (!isRecord(user) || typeof user.id !== "string") {
      return lookupError({ code: "forbidden" });
    }
    const userId = user.id.trim();
    if (!userId) {
      return lookupError({ code: "forbidden" });
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return lookupError(error);
    }

    try {
      const { data, error } = await supabase
        .from("seller_profiles")
        .select(
          "id, business_name, approval_status, rejection_reason, approved_at"
        )
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        return lookupError(error);
      }

      // Only a successful query that explicitly returned no row means the
      // user has not applied. Missing/undefined data is treated as malformed.
      if (data === null) {
        return { status: "not_found" };
      }

      const application = mapSellerApplicationStatusRow(data, userId);
      if (!application) {
        return lookupError(undefined);
      }

      return { status: "found", application };
    } catch (error) {
      return lookupError(error);
    }
  }

  return { getCurrentSellerApplication };
}

const defaultDal = createSellerDal();

export function getCurrentSellerApplication(): Promise<SellerApplicationLookupResult> {
  return defaultDal.getCurrentSellerApplication();
}
