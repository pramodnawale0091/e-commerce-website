import "server-only";

import { revalidatePath } from "next/cache.js";
import type { AuthenticatedUser } from "../auth/dal";
import type {
  SellerApplicationLookupResult,
  SellerApprovalStatus,
} from "./dal";
import {
  SELLER_ERROR_MESSAGES,
  mapSellerError,
  type SellerErrorCode,
} from "./errors";
import type { CreateSellerApplicationResult } from "./repository";
import {
  FORBIDDEN_SELLER_INPUT_KEYS,
  SELLER_APPLICATION_FIELDS,
  SELLER_VALIDATION_MESSAGES,
  validateSellerApplicationInput,
  type SellerApplicationFieldErrors,
  type ValidatedSellerApplication,
} from "./validation";

export const SELLER_ACTION_MESSAGES = {
  applicationSubmitted:
    "Your seller application has been submitted for review.",
  unauthenticated: "Please sign in to submit your seller application.",
  alreadyApplied: "You already have a seller application for this account.",
} as const;

export type SellerActionSuccessCode = "application_submitted";

export type SellerActionErrorCode =
  | SellerErrorCode
  | "validation"
  | "unauthenticated"
  | "already_applied";

export type SellerActionState =
  | {
      readonly status: "success";
      readonly code: SellerActionSuccessCode;
      readonly message: string;
      readonly approvalStatus: Extract<SellerApprovalStatus, "pending">;
    }
  | {
      readonly status: "error";
      readonly code: SellerActionErrorCode;
      readonly message: string;
      readonly errors?: SellerApplicationFieldErrors;
    };

export type SellerActionFormInput =
  | SellerActionState
  | FormData
  | null
  | undefined;

export interface SellerActions {
  submitSellerApplicationAction(
    prevStateOrFormData?: SellerActionFormInput,
    formData?: FormData
  ): Promise<SellerActionState>;
}

export interface SellerActionDependencies {
  readonly getCurrentUser: () => Promise<AuthenticatedUser | null>;
  readonly getCurrentSellerApplication: () => Promise<SellerApplicationLookupResult>;
  readonly createSellerApplication: (
    userId: string,
    application: ValidatedSellerApplication
  ) => Promise<CreateSellerApplicationResult>;
  readonly revalidatePath: typeof revalidatePath;
}

type MutableSellerFieldErrors = {
  businessName?: string;
  businessDescription?: string;
  businessEmail?: string;
  businessPhone?: string;
  gstin?: string;
  panNumber?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  form?: string;
};

const FORBIDDEN_FIELD_NAMES = new Set<string>(
  FORBIDDEN_SELLER_INPUT_KEYS.map((key) => key.toLowerCase())
);
// Catches attempts such as `user_metadata[role]`, `metadata.approval_status`,
// or other client-invented identity/admin keys without blocking legitimate
// business fields.
const FORBIDDEN_FIELD_PATTERN = /role|approval|approved|reject|admin/;

function isFormData(value: unknown): value is FormData {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

function resolveFormData(
  prevStateOrFormData: SellerActionFormInput,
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

function isForbiddenSellerFieldName(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  return (
    FORBIDDEN_FIELD_NAMES.has(normalized) ||
    FORBIDDEN_FIELD_PATTERN.test(normalized)
  );
}

function readSellerApplicationInput(formData: FormData): {
  readonly input: Record<string, unknown>;
  readonly hasForbiddenField: boolean;
} {
  const input: Record<string, unknown> = {};
  let hasForbiddenField = false;

  try {
    for (const key of formData.keys()) {
      if (isForbiddenSellerFieldName(key)) {
        hasForbiddenField = true;
      }
    }
  } catch {
    // A malformed form iterator is handled as invalid input below.
  }

  // Only the defined business application fields are read from FormData.
  for (const field of SELLER_APPLICATION_FIELDS) {
    let value: unknown;
    try {
      value = formData.get(field);
    } catch {
      value = undefined;
    }
    if (value !== null && value !== undefined) {
      input[field] = value;
    }
  }

  return { input, hasForbiddenField };
}

function validationErrorState(
  errors: SellerApplicationFieldErrors
): SellerActionState {
  const cleaned: MutableSellerFieldErrors = {};

  if (errors.businessName) cleaned.businessName = errors.businessName;
  if (errors.businessDescription) {
    cleaned.businessDescription = errors.businessDescription;
  }
  if (errors.businessEmail) cleaned.businessEmail = errors.businessEmail;
  if (errors.businessPhone) cleaned.businessPhone = errors.businessPhone;
  if (errors.gstin) cleaned.gstin = errors.gstin;
  if (errors.panNumber) cleaned.panNumber = errors.panNumber;
  if (errors.addressLine1) cleaned.addressLine1 = errors.addressLine1;
  if (errors.addressLine2) cleaned.addressLine2 = errors.addressLine2;
  if (errors.city) cleaned.city = errors.city;
  if (errors.state) cleaned.state = errors.state;
  if (errors.postalCode) cleaned.postalCode = errors.postalCode;
  if (errors.country) cleaned.country = errors.country;
  if (errors.form) cleaned.form = errors.form;

  const message =
    cleaned.form ??
    cleaned.businessName ??
    cleaned.businessDescription ??
    cleaned.businessEmail ??
    cleaned.businessPhone ??
    cleaned.gstin ??
    cleaned.panNumber ??
    cleaned.addressLine1 ??
    cleaned.addressLine2 ??
    cleaned.city ??
    cleaned.state ??
    cleaned.postalCode ??
    cleaned.country ??
    SELLER_ERROR_MESSAGES.invalid_input;

  return {
    status: "error",
    code: "validation",
    message,
    ...(Object.keys(cleaned).length > 0 ? { errors: cleaned } : {}),
  };
}

function mappedErrorState(error: unknown): SellerActionState {
  const mapping = mapSellerError(error);
  return {
    status: "error",
    code: mapping.code,
    message: mapping.message,
  };
}

function unauthenticatedState(): SellerActionState {
  return {
    status: "error",
    code: "unauthenticated",
    message: SELLER_ACTION_MESSAGES.unauthenticated,
  };
}

function alreadyAppliedState(): SellerActionState {
  return {
    status: "error",
    code: "already_applied",
    message: SELLER_ACTION_MESSAGES.alreadyApplied,
  };
}

/**
 * Server Action factory for seller onboarding.
 *
 * The action verifies the authenticated user first, derives seller identity
 * exclusively from that verified user, reads only defined business fields from
 * FormData, rejects identity/role/approval fields, validates input with the
 * pure seller validators, prevents duplicate applications, and delegates
 * persistence to the RLS-scoped repository. Only fixed safe messages and the
 * pending application status are returned to the client.
 */
export function createSellerActions(
  overrides: Partial<SellerActionDependencies> = {}
): SellerActions {
  const dependencies: SellerActionDependencies = {
    // Loaded lazily so unit tests can inject dependencies without resolving
    // Next.js request APIs. Production uses the existing auth DAL, seller DAL,
    // repository, and the request-scoped server client.
    async getCurrentUser() {
      const { getCurrentUser } = await import("../auth/dal");
      return getCurrentUser();
    },
    async getCurrentSellerApplication() {
      const { getCurrentSellerApplication } = await import("./dal");
      return getCurrentSellerApplication();
    },
    async createSellerApplication(userId, application) {
      const { createSellerApplication } = await import("./repository");
      return createSellerApplication(userId, application);
    },
    revalidatePath,
    ...overrides,
  };

  async function submitSellerApplicationAction(
    prevStateOrFormData?: SellerActionFormInput,
    formData?: FormData
  ): Promise<SellerActionState> {
    let user: AuthenticatedUser | null;
    try {
      user = await dependencies.getCurrentUser();
    } catch (error) {
      return mappedErrorState(error);
    }

    if (!user || typeof user.id !== "string" || user.id.trim() === "") {
      return unauthenticatedState();
    }
    // Seller identity comes only from the verified Supabase Auth user.
    const verifiedUserId = user.id.trim();

    const form = resolveFormData(prevStateOrFormData, formData);
    const { input, hasForbiddenField } = readSellerApplicationInput(form);

    if (hasForbiddenField) {
      return validationErrorState({
        form: SELLER_VALIDATION_MESSAGES.forbiddenFields,
      });
    }

    const validation = validateSellerApplicationInput(input);
    if (!validation.ok) {
      return validationErrorState(validation.errors);
    }

    let lookup: SellerApplicationLookupResult;
    try {
      lookup = await dependencies.getCurrentSellerApplication();
    } catch (error) {
      return mappedErrorState(error);
    }

    if (!lookup || typeof lookup !== "object") {
      return mappedErrorState(undefined);
    }

    // Only a confirmed "not_found" lookup may proceed to insertion. Lookup
    // failures and malformed responses stop immediately with a safe error.
    switch (lookup.status) {
      case "error":
        return mappedErrorState(lookup.error);
      case "found": {
        const application = lookup.application;
        if (
          !application ||
          typeof application !== "object" ||
          application.id !== verifiedUserId ||
          typeof application.approvalStatus !== "string"
        ) {
          return mappedErrorState(undefined);
        }
        return alreadyAppliedState();
      }
      case "not_found":
        break;
      default:
        return mappedErrorState(undefined);
    }

    let result: CreateSellerApplicationResult;
    try {
      result = await dependencies.createSellerApplication(
        verifiedUserId,
        validation.value
      );
    } catch (error) {
      return mappedErrorState(error);
    }

    if (!result || typeof result !== "object") {
      return mappedErrorState(undefined);
    }
    if (!result.ok) {
      const mapping = mapSellerError(result.error);
      return {
        status: "error",
        code: mapping.code,
        message: mapping.message,
      };
    }
    if (
      !result.application ||
      result.application.id !== verifiedUserId ||
      result.application.approvalStatus !== "pending"
    ) {
      return mappedErrorState(undefined);
    }

    try {
      dependencies.revalidatePath("/", "layout");
    } catch {
      // The application is already persisted; a revalidation failure must not
      // turn a successful submission into an error.
    }

    return {
      status: "success",
      code: "application_submitted",
      message: SELLER_ACTION_MESSAGES.applicationSubmitted,
      approvalStatus: "pending",
    };
  }

  return { submitSellerApplicationAction };
}

const defaultActions = createSellerActions();

export async function submitSellerApplicationAction(
  prevStateOrFormData?: SellerActionFormInput,
  formData?: FormData
): Promise<SellerActionState> {
  "use server";
  return defaultActions.submitSellerApplicationAction(
    prevStateOrFormData,
    formData
  );
}
