import "server-only";

import type { createClient as createServerClient } from "../supabase/server";
import type { SellerApprovalStatus } from "./dal";
import {
  mapSellerError,
  type SellerErrorMapping,
} from "./errors";
import type { ValidatedSellerApplication } from "./validation";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export const SELLER_APPLICATION_TABLE = "seller_profiles" as const;
export const SELLER_APPLICATION_INSERT_PROJECTION =
  "id, approval_status" as const;

/**
 * Fields accepted by the seller application insert.
 *
 * `approval_status`, `approved_at`, and `rejection_reason` are intentionally
 * absent: the database default ('pending'), the insert RLS policy, and the
 * approval guard trigger own those values. Seller identity is passed
 * separately from the verified authenticated user.
 */
export interface SellerApplicationInsertRow {
  readonly id: string;
  readonly business_name: string;
  readonly business_description: string | null;
  readonly business_email: string;
  readonly business_phone: string | null;
  readonly gstin: string | null;
  readonly pan_number: string | null;
  readonly address_line1: string;
  readonly address_line2: string | null;
  readonly city: string;
  readonly state: string;
  readonly postal_code: string;
  readonly country: string;
}

export interface CreatedSellerApplication {
  readonly id: string;
  readonly approvalStatus: Extract<SellerApprovalStatus, "pending">;
}

export type CreateSellerApplicationResult =
  | { readonly ok: true; readonly application: CreatedSellerApplication }
  | { readonly ok: false; readonly error: SellerErrorMapping };

export interface SellerRepositoryDependencies {
  readonly createClient: () => Promise<ServerSupabaseClient>;
}

export interface SellerRepository {
  createSellerApplication(
    userId: string,
    application: ValidatedSellerApplication
  ): Promise<CreateSellerApplicationResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function buildInsertRow(
  userId: string,
  application: ValidatedSellerApplication
): SellerApplicationInsertRow {
  // Explicit field map only. Raw input, identity fields, and approval fields
  // are never spread into the insert payload.
  return {
    id: userId,
    business_name: application.businessName,
    business_description: application.businessDescription,
    business_email: application.businessEmail,
    business_phone: application.businessPhone,
    gstin: application.gstin,
    pan_number: application.panNumber,
    address_line1: application.addressLine1,
    address_line2: application.addressLine2,
    city: application.city,
    state: application.state,
    postal_code: application.postalCode,
    country: application.country,
  };
}

function mapCreatedRow(
  row: unknown,
  expectedUserId: string
): CreatedSellerApplication | null {
  if (!isRecord(row)) {
    return null;
  }

  if (row.id !== expectedUserId || row.approval_status !== "pending") {
    return null;
  }

  return { id: expectedUserId, approvalStatus: "pending" };
}

/**
 * Server-only seller application repository.
 *
 * Uses the request-scoped Supabase client so every query and insert runs under
 * the authenticated user's RLS policies. Only `public.seller_profiles` is
 * touched, only validated business fields are inserted, and errors are mapped
 * to fixed safe messages through `mapSellerError`.
 */
export function createSellerRepository(
  overrides: Partial<SellerRepositoryDependencies> = {}
): SellerRepository {
  const dependencies: SellerRepositoryDependencies = {
    // Loaded lazily so unit tests can inject dependencies without resolving
    // Next.js request APIs. Production uses the existing server client.
    async createClient() {
      const { createClient } = await import("../supabase/server");
      return createClient();
    },
    ...overrides,
  };

  async function createSellerApplication(
    userId: string,
    application: ValidatedSellerApplication
  ): Promise<CreateSellerApplicationResult> {
    if (typeof userId !== "string" || userId.trim() === "") {
      return { ok: false, error: mapSellerError({ code: "forbidden" }) };
    }
    const verifiedUserId = userId.trim();

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return { ok: false, error: mapSellerError(error) };
    }

    try {
      const insertRow = buildInsertRow(verifiedUserId, application);
      const { data, error } = await supabase
        .from(SELLER_APPLICATION_TABLE)
        .insert(insertRow)
        .select(SELLER_APPLICATION_INSERT_PROJECTION)
        .single();

      if (error) {
        return { ok: false, error: mapSellerError(error) };
      }

      const created = mapCreatedRow(data, verifiedUserId);
      if (!created) {
        return { ok: false, error: mapSellerError(undefined) };
      }

      return { ok: true, application: created };
    } catch (error) {
      return { ok: false, error: mapSellerError(error) };
    }
  }

  return { createSellerApplication };
}

const defaultRepository = createSellerRepository();

export function createSellerApplication(
  userId: string,
  application: ValidatedSellerApplication
): Promise<CreateSellerApplicationResult> {
  return defaultRepository.createSellerApplication(userId, application);
}
