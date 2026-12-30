import "server-only";

import { revalidatePath } from "next/cache.js";
import type { AuthProfile } from "../auth/dal";
import {
  SELLER_ERROR_MESSAGES,
  mapSellerError,
  type SellerErrorCode,
  type SellerErrorMapping,
} from "../seller/errors";
import type { AdminSellerMutationResult } from "./seller-review-repository";
import {
  ADMIN_SELLER_VALIDATION_MESSAGES,
  hasForbiddenAdminSellerFormFields,
  normalizeSellerApplicationId,
  validateRejectionReason,
  type AdminSellerReviewErrors,
} from "./seller-review-validation";

export const ADMIN_SELLER_ACTION_MESSAGES = {
  approved: "The seller application has been approved.",
  rejected: "The seller application has been rejected.",
  notPending: "Only pending seller applications can be reviewed.",
} as const;

export type AdminSellerActionSuccessCode =
  | "application_approved"
  | "application_rejected";

export type AdminSellerActionErrorCode =
  | SellerErrorCode
  | "validation"
  | "not_pending";

export type AdminSellerActionState =
  | {
      readonly status: "success";
      readonly code: AdminSellerActionSuccessCode;
      readonly message: string;
      readonly approvalStatus: "approved" | "rejected";
    }
  | {
      readonly status: "error";
      readonly code: AdminSellerActionErrorCode;
      readonly message: string;
      readonly errors?: AdminSellerReviewErrors;
    };

export type AdminSellerActionInput =
  | AdminSellerActionState
  | FormData
  | null
  | undefined;

export interface AdminSellerReviewActions {
  approveSellerApplicationAction(
    sellerId: string,
    prevStateOrFormData?: AdminSellerActionInput,
    formData?: FormData
  ): Promise<AdminSellerActionState>;
  rejectSellerApplicationAction(
    sellerId: string,
    prevStateOrFormData?: AdminSellerActionInput,
    formData?: FormData
  ): Promise<AdminSellerActionState>;
}

export interface AdminSellerActionDependencies {
  readonly requireAdmin: () => Promise<AuthProfile>;
  readonly approvePendingSellerApplication: (
    sellerId: string
  ) => Promise<AdminSellerMutationResult>;
  readonly rejectPendingSellerApplication: (
    sellerId: string,
    rejectionReason: string
  ) => Promise<AdminSellerMutationResult>;
  readonly revalidatePath: typeof revalidatePath;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFormData(value: unknown): value is FormData {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

function resolveFormData(
  prevStateOrFormData: AdminSellerActionInput,
  formData?: FormData
): FormData {
  if (isFormData(formData)) {
    return formData;
  }
  if (isFormData(prevStateOrFormData)) {
    return prevStateOrFormData;
  }
  return new FormData();
}

function readRejectionReason(formData: FormData): unknown {
  try {
    return formData.get("rejectionReason");
  } catch {
    return undefined;
  }
}

function forbiddenState(): AdminSellerActionState {
  return {
    status: "error",
    code: "forbidden",
    message: SELLER_ERROR_MESSAGES.forbidden,
  };
}

function notPendingState(): AdminSellerActionState {
  return {
    status: "error",
    code: "not_pending",
    message: ADMIN_SELLER_ACTION_MESSAGES.notPending,
  };
}

function mappedErrorState(error?: unknown): AdminSellerActionState {
  const mapping = mapSellerError(error);
  return {
    status: "error",
    code: mapping.code,
    message: mapping.message,
  };
}

function mappedErrorMappingState(
  mapping: SellerErrorMapping
): AdminSellerActionState {
  const safeMapping = mapSellerError(mapping);
  return {
    status: "error",
    code: safeMapping.code,
    message: safeMapping.message,
  };
}

function validationErrorState(
  errors: AdminSellerReviewErrors
): AdminSellerActionState {
  const cleaned: { rejectionReason?: string; form?: string } = {};
  if (errors.rejectionReason) {
    cleaned.rejectionReason = errors.rejectionReason;
  }
  if (errors.form) {
    cleaned.form = errors.form;
  }

  const message =
    cleaned.form ??
    cleaned.rejectionReason ??
    ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication;

  return {
    status: "error",
    code: "validation",
    message,
    ...(Object.keys(cleaned).length > 0 ? { errors: cleaned } : {}),
  };
}

function isValidAdminProfile(profile: unknown): profile is AuthProfile {
  return (
    isRecord(profile) &&
    profile.role === "admin" &&
    typeof profile.id === "string" &&
    profile.id.trim() !== ""
  );
}

/**
 * Server Action factory for administrator seller application review.
 *
 * Every action verifies the exact admin role before parsing input or touching
 * the repository, rejects identity/role/approval form tampering, derives the
 * target solely from a validated application id, and maps every failure to a
 * fixed safe message. Authorization is re-checked in the repository as well.
 */
export function createAdminSellerReviewActions(
  overrides: Partial<AdminSellerActionDependencies> = {}
): AdminSellerReviewActions {
  const dependencies: AdminSellerActionDependencies = {
    async requireAdmin() {
      const { requireRole } = await import("../auth/dal");
      return requireRole("admin");
    },
    async approvePendingSellerApplication(sellerId) {
      const { approvePendingSellerApplication } = await import(
        "./seller-review-repository"
      );
      return approvePendingSellerApplication(sellerId);
    },
    async rejectPendingSellerApplication(sellerId, rejectionReason) {
      const { rejectPendingSellerApplication } = await import(
        "./seller-review-repository"
      );
      return rejectPendingSellerApplication(sellerId, rejectionReason);
    },
    revalidatePath,
    ...overrides,
  };

  async function authorizeAdmin(): Promise<boolean> {
    try {
      const profile = await dependencies.requireAdmin();
      return isValidAdminProfile(profile);
    } catch {
      return false;
    }
  }

  function revalidateAffectedRoutes(sellerId: string): void {
    const paths = [
      "/admin/sellers",
      `/admin/sellers/${sellerId}`,
      "/seller/status",
    ];
    for (const targetPath of paths) {
      try {
        dependencies.revalidatePath(targetPath);
      } catch {
        // The write already succeeded; a cache revalidation failure must not
        // turn a completed review decision into an error.
      }
    }
  }

  async function approveSellerApplicationAction(
    sellerId: string,
    prevStateOrFormData?: AdminSellerActionInput,
    formData?: FormData
  ): Promise<AdminSellerActionState> {
    if (!(await authorizeAdmin())) {
      return forbiddenState();
    }

    const form = resolveFormData(prevStateOrFormData, formData);
    if (hasForbiddenAdminSellerFormFields(form)) {
      return validationErrorState({
        form: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields,
      });
    }

    const normalizedSellerId = normalizeSellerApplicationId(sellerId);
    if (!normalizedSellerId) {
      return validationErrorState({
        form: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication,
      });
    }

    let result: AdminSellerMutationResult;
    try {
      result = await dependencies.approvePendingSellerApplication(
        normalizedSellerId
      );
    } catch (error) {
      return mappedErrorState(error);
    }

    if (!result || typeof result !== "object") {
      return mappedErrorState(undefined);
    }
    if (result.status === "error") {
      return mappedErrorMappingState(result.error);
    }
    if (result.status === "not_pending") {
      return notPendingState();
    }
    if (
      result.status !== "updated" ||
      !result.application ||
      result.application.id !== normalizedSellerId ||
      result.application.approvalStatus !== "approved"
    ) {
      return mappedErrorState(undefined);
    }

    revalidateAffectedRoutes(normalizedSellerId);

    return {
      status: "success",
      code: "application_approved",
      message: ADMIN_SELLER_ACTION_MESSAGES.approved,
      approvalStatus: "approved",
    };
  }

  async function rejectSellerApplicationAction(
    sellerId: string,
    prevStateOrFormData?: AdminSellerActionInput,
    formData?: FormData
  ): Promise<AdminSellerActionState> {
    if (!(await authorizeAdmin())) {
      return forbiddenState();
    }

    const form = resolveFormData(prevStateOrFormData, formData);
    if (hasForbiddenAdminSellerFormFields(form)) {
      return validationErrorState({
        form: ADMIN_SELLER_VALIDATION_MESSAGES.forbiddenFields,
      });
    }

    const normalizedSellerId = normalizeSellerApplicationId(sellerId);
    if (!normalizedSellerId) {
      return validationErrorState({
        form: ADMIN_SELLER_VALIDATION_MESSAGES.invalidApplication,
      });
    }

    const reasonValidation = validateRejectionReason(
      readRejectionReason(form)
    );
    if (!reasonValidation.ok) {
      return validationErrorState({
        rejectionReason: reasonValidation.error,
      });
    }

    let result: AdminSellerMutationResult;
    try {
      result = await dependencies.rejectPendingSellerApplication(
        normalizedSellerId,
        reasonValidation.value
      );
    } catch (error) {
      return mappedErrorState(error);
    }

    if (!result || typeof result !== "object") {
      return mappedErrorState(undefined);
    }
    if (result.status === "error") {
      return mappedErrorMappingState(result.error);
    }
    if (result.status === "not_pending") {
      return notPendingState();
    }
    if (
      result.status !== "updated" ||
      !result.application ||
      result.application.id !== normalizedSellerId ||
      result.application.approvalStatus !== "rejected"
    ) {
      return mappedErrorState(undefined);
    }

    revalidateAffectedRoutes(normalizedSellerId);

    return {
      status: "success",
      code: "application_rejected",
      message: ADMIN_SELLER_ACTION_MESSAGES.rejected,
      approvalStatus: "rejected",
    };
  }

  return {
    approveSellerApplicationAction,
    rejectSellerApplicationAction,
  };
}

const defaultActions = createAdminSellerReviewActions();

export async function approveSellerApplicationAction(
  sellerId: string,
  prevStateOrFormData?: AdminSellerActionInput,
  formData?: FormData
): Promise<AdminSellerActionState> {
  "use server";
  return defaultActions.approveSellerApplicationAction(
    sellerId,
    prevStateOrFormData,
    formData
  );
}

export async function rejectSellerApplicationAction(
  sellerId: string,
  prevStateOrFormData?: AdminSellerActionInput,
  formData?: FormData
): Promise<AdminSellerActionState> {
  "use server";
  return defaultActions.rejectSellerApplicationAction(
    sellerId,
    prevStateOrFormData,
    formData
  );
}
