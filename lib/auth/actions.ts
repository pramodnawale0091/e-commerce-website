import "server-only";

import { revalidatePath } from "next/cache.js";
import { redirect } from "next/navigation.js";
import type { createClient as createServerClient } from "../supabase/server";
import { getSiteOrigin } from "./config";
import type { AuthenticatedUser } from "./dal";
import {
  AUTH_ERROR_MESSAGES,
  mapAuthError,
  type AuthErrorCode,
} from "./errors";
import {
  DEFAULT_AUTH_REDIRECT,
  sanitizeRedirectDestination,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateSignupInput,
} from "./validation";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export const AUTH_CALLBACK_PATHS = {
  account: "/auth/callback?next=/account",
  resetPassword: "/auth/callback?next=/reset-password",
} as const;

export const AUTH_ACTION_MESSAGES = {
  checkEmail:
    "Check your email to confirm your account, then sign in.",
  passwordResetRequested:
    "If an account exists for that email, we've sent password reset instructions.",
  verificationResent:
    "If an account exists for that email, we've sent a new verification email.",
  passwordUpdated: "Your password has been updated.",
} as const;

export type AuthFieldErrors = {
  readonly fullName?: string;
  readonly email?: string;
  readonly password?: string;
  readonly confirmPassword?: string;
  readonly form?: string;
};

export type AuthActionSuccessCode =
  | "check_email"
  | "password_reset_requested"
  | "verification_resent"
  | "password_updated";

export type AuthActionState =
  | {
      readonly status: "error";
      readonly code: AuthErrorCode | "validation";
      readonly message: string;
      readonly errors?: AuthFieldErrors;
    }
  | {
      readonly status: "success";
      readonly code: AuthActionSuccessCode;
      readonly message: string;
    };

export type AuthActionFormInput =
  | AuthActionState
  | FormData
  | null
  | undefined;

export interface AuthActions {
  signupAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
  loginAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
  logoutAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
  requestPasswordResetAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
  updatePasswordAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
  resendVerificationAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState>;
}

export interface AuthActionDependencies {
  readonly createClient: () => Promise<ServerSupabaseClient>;
  readonly getCurrentUser: () => Promise<AuthenticatedUser | null>;
  readonly getSiteOrigin: () => string;
  readonly redirect: typeof redirect;
  readonly revalidatePath: typeof revalidatePath;
}

function isFormData(value: unknown): value is FormData {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

function resolveFormData(
  prevStateOrFormData: AuthActionFormInput,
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

function readFormValue(formData: FormData, keys: readonly string[]): unknown {
  for (const key of keys) {
    try {
      const value = formData.get(key);
      if (value !== null && value !== undefined) {
        return value;
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function hasClientRoleField(formData: FormData): boolean {
  try {
    for (const key of formData.keys()) {
      if (key.toLowerCase().includes("role")) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function validationErrorState(errors: AuthFieldErrors): AuthActionState {
  const cleaned: {
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    form?: string;
  } = {};

  if (errors.fullName) cleaned.fullName = errors.fullName;
  if (errors.email) cleaned.email = errors.email;
  if (errors.password) cleaned.password = errors.password;
  if (errors.confirmPassword) {
    cleaned.confirmPassword = errors.confirmPassword;
  }
  if (errors.form) cleaned.form = errors.form;

  return {
    status: "error",
    code: "validation",
    message:
      cleaned.form ??
      cleaned.email ??
      cleaned.fullName ??
      cleaned.password ??
      cleaned.confirmPassword ??
      AUTH_ERROR_MESSAGES.invalid_request,
    ...(Object.keys(cleaned).length > 0 ? { errors: cleaned } : {}),
  };
}

function mappedErrorState(error: unknown): AuthActionState {
  const mapping = mapAuthError(error);
  return {
    status: "error",
    code: mapping.code,
    message: mapping.message,
  };
}

function successState(
  code: AuthActionSuccessCode,
  message: string
): AuthActionState {
  return { status: "success", code, message };
}

function configurationErrorState(): AuthActionState {
  return {
    status: "error",
    code: "configuration",
    message: AUTH_ERROR_MESSAGES.configuration,
  };
}

function shouldHideAccountExistence(error: unknown): boolean {
  const { code } = mapAuthError(error);
  return (
    code === "invalid_credentials" ||
    code === "email_in_use_generic" ||
    code === "email_not_confirmed"
  );
}

function isLoginDestination(destination: string): boolean {
  const queryIndex = destination.indexOf("?");
  const hashIndex = destination.indexOf("#");
  let end = destination.length;
  if (queryIndex !== -1) {
    end = Math.min(end, queryIndex);
  }
  if (hashIndex !== -1) {
    end = Math.min(end, hashIndex);
  }

  const pathname = destination.slice(0, end);
  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    return true;
  }

  return decodedPathname === "/login" || decodedPathname.startsWith("/login/");
}

function resolvePostLoginDestination(rawNext: unknown): string {
  const safeDestination = sanitizeRedirectDestination(
    rawNext,
    DEFAULT_AUTH_REDIRECT
  );
  if (isLoginDestination(safeDestination)) {
    return DEFAULT_AUTH_REDIRECT;
  }
  return safeDestination;
}

export function createAuthActions(
  overrides: Partial<AuthActionDependencies> = {}
): AuthActions {
  const dependencies: AuthActionDependencies = {
    // Loaded lazily so unit tests can inject dependencies without resolving
    // Next.js request APIs. Production uses the existing server client.
    async createClient() {
      const { createClient } = await import("../supabase/server");
      return createClient();
    },
    async getCurrentUser() {
      const { getCurrentUser } = await import("./dal");
      return getCurrentUser();
    },
    getSiteOrigin,
    redirect,
    revalidatePath,
    ...overrides,
  };

  function buildCallbackUrl(path: string): string | null {
    try {
      const origin = dependencies.getSiteOrigin();
      return new URL(path, origin).toString();
    } catch {
      return null;
    }
  }

  async function signupAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState> {
    const form = resolveFormData(prevStateOrFormData, formData);
    const roleFieldPresent = hasClientRoleField(form);

    const validation = validateSignupInput({
      email: readFormValue(form, ["email"]),
      fullName: readFormValue(form, ["fullName", "full_name"]),
      password: readFormValue(form, ["password"]),
      confirmPassword: readFormValue(form, [
        "confirmPassword",
        "confirm_password",
      ]),
      ...(roleFieldPresent
        ? { role: readFormValue(form, ["role"]) ?? "provided" }
        : {}),
    });

    if (!validation.ok) {
      return validationErrorState(validation.errors);
    }

    const { email, password, metadata } = validation.value;
    const confirmationCallbackUrl = buildCallbackUrl(
      AUTH_CALLBACK_PATHS.account
    );
    if (!confirmationCallbackUrl) {
      return configurationErrorState();
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return mappedErrorState(error);
    }

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: confirmationCallbackUrl,
        },
      });
      if (error) {
        return mappedErrorState(error);
      }
    } catch (error) {
      return mappedErrorState(error);
    }

    return successState("check_email", AUTH_ACTION_MESSAGES.checkEmail);
  }

  async function loginAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState> {
    const form = resolveFormData(prevStateOrFormData, formData);
    const email = validateEmail(readFormValue(form, ["email"]));
    const password = validatePassword(readFormValue(form, ["password"]));

    if (!email.ok || !password.ok) {
      const errors: {
        email?: string;
        password?: string;
      } = {};
      if (!email.ok) errors.email = email.error;
      if (!password.ok) errors.password = password.error;
      return validationErrorState(errors);
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return mappedErrorState(error);
    }

    let result: Awaited<
      ReturnType<ServerSupabaseClient["auth"]["signInWithPassword"]>
    >;
    try {
      result = await supabase.auth.signInWithPassword({
        email: email.value,
        password: password.value,
      });
    } catch (error) {
      return mappedErrorState(error);
    }

    if (result.error) {
      return mappedErrorState(result.error);
    }
    if (!result.data?.user || !result.data?.session) {
      return mappedErrorState(undefined);
    }

    const destination = resolvePostLoginDestination(
      readFormValue(form, ["next", "redirectTo"])
    );
    // Invalidate cached layout/header auth slots across routes (especially
    // under Cache Components + Partial Prefetching) before redirecting.
    dependencies.revalidatePath("/", "layout");
    return dependencies.redirect(destination);
  }

  async function logoutAction(): Promise<AuthActionState> {
    try {
      const supabase = await dependencies.createClient();
      await supabase.auth.signOut();
    } catch {
      // Logout still redirects after best-effort cleanup. Supabase SSR clears
      // session cookies through the server client cookie adapter.
    }
    dependencies.revalidatePath("/", "layout");
    return dependencies.redirect("/login");
  }

  async function requestPasswordResetAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState> {
    const form = resolveFormData(prevStateOrFormData, formData);
    const email = validateEmail(readFormValue(form, ["email"]));
    if (!email.ok) {
      return validationErrorState({ email: email.error });
    }

    const recoveryCallbackUrl = buildCallbackUrl(
      AUTH_CALLBACK_PATHS.resetPassword
    );
    if (!recoveryCallbackUrl) {
      return configurationErrorState();
    }

    const genericSuccess = () =>
      successState(
        "password_reset_requested",
        AUTH_ACTION_MESSAGES.passwordResetRequested
      );

    try {
      const supabase = await dependencies.createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.value,
        { redirectTo: recoveryCallbackUrl }
      );
      if (error) {
        return shouldHideAccountExistence(error)
          ? genericSuccess()
          : mappedErrorState(error);
      }
      return genericSuccess();
    } catch (error) {
      return shouldHideAccountExistence(error)
        ? genericSuccess()
        : mappedErrorState(error);
    }
  }

  async function updatePasswordAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState> {
    const form = resolveFormData(prevStateOrFormData, formData);

    let user: AuthenticatedUser | null;
    try {
      user = await dependencies.getCurrentUser();
    } catch (error) {
      return mappedErrorState(error);
    }
    if (!user) {
      return {
        status: "error",
        code: "session_expired",
        message: AUTH_ERROR_MESSAGES.session_expired,
      };
    }

    const rawPassword = readFormValue(form, ["password"]);
    const password = validatePassword(rawPassword);
    const confirmPassword = validateConfirmPassword(
      typeof rawPassword === "string" ? rawPassword : "",
      readFormValue(form, ["confirmPassword", "confirm_password"])
    );

    if (!password.ok || !confirmPassword.ok) {
      const errors: {
        password?: string;
        confirmPassword?: string;
      } = {};
      if (!password.ok) errors.password = password.error;
      if (!confirmPassword.ok) {
        errors.confirmPassword = confirmPassword.error;
      }
      return validationErrorState(errors);
    }

    let supabase: ServerSupabaseClient;
    try {
      supabase = await dependencies.createClient();
    } catch (error) {
      return mappedErrorState(error);
    }

    try {
      // Only the validated password is sent. User identity comes from the
      // verified DAL session, never from form fields.
      const { error } = await supabase.auth.updateUser({
        password: password.value,
      });
      if (error) {
        return mappedErrorState(error);
      }
    } catch (error) {
      return mappedErrorState(error);
    }

    return successState(
      "password_updated",
      AUTH_ACTION_MESSAGES.passwordUpdated
    );
  }

  async function resendVerificationAction(
    prevStateOrFormData?: AuthActionFormInput,
    formData?: FormData
  ): Promise<AuthActionState> {
    const form = resolveFormData(prevStateOrFormData, formData);
    const email = validateEmail(readFormValue(form, ["email"]));
    if (!email.ok) {
      return validationErrorState({ email: email.error });
    }

    const confirmationCallbackUrl = buildCallbackUrl(
      AUTH_CALLBACK_PATHS.account
    );
    if (!confirmationCallbackUrl) {
      return configurationErrorState();
    }

    const genericSuccess = () =>
      successState(
        "verification_resent",
        AUTH_ACTION_MESSAGES.verificationResent
      );

    try {
      const supabase = await dependencies.createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.value,
        options: {
          emailRedirectTo: confirmationCallbackUrl,
        },
      });
      if (error) {
        return shouldHideAccountExistence(error)
          ? genericSuccess()
          : mappedErrorState(error);
      }
      return genericSuccess();
    } catch (error) {
      return shouldHideAccountExistence(error)
        ? genericSuccess()
        : mappedErrorState(error);
    }
  }

  return {
    signupAction,
    loginAction,
    logoutAction,
    requestPasswordResetAction,
    updatePasswordAction,
    resendVerificationAction,
  };
}

const defaultActions = createAuthActions();

export async function signupAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.signupAction(prevStateOrFormData, formData);
}

export async function loginAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.loginAction(prevStateOrFormData, formData);
}

export async function logoutAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.logoutAction(prevStateOrFormData, formData);
}

export async function requestPasswordResetAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.requestPasswordResetAction(
    prevStateOrFormData,
    formData
  );
}

export async function updatePasswordAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.updatePasswordAction(prevStateOrFormData, formData);
}

export async function resendVerificationAction(
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
): Promise<AuthActionState> {
  "use server";
  return defaultActions.resendVerificationAction(
    prevStateOrFormData,
    formData
  );
}
