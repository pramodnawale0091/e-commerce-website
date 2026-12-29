/**
 * Pure authentication validation helpers.
 *
 * Keep this module free of Next.js, database, and Supabase client imports so
 * it can be shared by Server Actions, route handlers, and tests safely.
 */

export type FieldValidationResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: string };

export const EMAIL_MAX_LENGTH = 254;
export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 100;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const MAX_REDIRECT_LENGTH = 2048;
export const DEFAULT_AUTH_REDIRECT = "/account";

export const VALIDATION_MESSAGES = {
  emailRequired: "Enter your email address.",
  emailInvalid: "Enter a valid email address.",
  fullNameRequired: "Enter your full name.",
  fullNameInvalid:
    "Enter a full name between 2 and 100 characters.",
  passwordRequired: "Enter a password.",
  passwordTooShort: "Password must be at least 8 characters.",
  passwordTooLong: "Password must be 128 characters or fewer.",
  passwordInvalid: "Enter a valid password.",
  confirmPasswordRequired: "Please confirm your password.",
  confirmPasswordMismatch: "Passwords do not match.",
  signupInvalid: "Please check your signup details and try again.",
  roleNotAllowed: "Role selection is not allowed during signup.",
} as const;

const EMAIL_LOCAL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const TLD_PATTERN = /^[a-z]{2,63}$/i;

const REDIRECT_BASE = "https://shopsphere.invalid";

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function invalid(error: string): FieldValidationResult {
  return { ok: false, error };
}

export function validateEmail(rawValue: unknown): FieldValidationResult {
  if (typeof rawValue !== "string") {
    return invalid(VALIDATION_MESSAGES.emailRequired);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  const email = rawValue.trim().toLowerCase();
  if (!email) {
    return invalid(VALIDATION_MESSAGES.emailRequired);
  }
  if (email.length > EMAIL_MAX_LENGTH || /\s/.test(email)) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  const atIndex = email.indexOf("@");
  if (atIndex <= 0 || atIndex !== email.lastIndexOf("@")) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (
    localPart.length === 0 ||
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    !EMAIL_LOCAL_PATTERN.test(localPart)
  ) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  if (domain.length === 0 || domain.length > 253) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }
  if (!labels.every((label) => DOMAIN_LABEL_PATTERN.test(label))) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  const tld = labels[labels.length - 1];
  if (!TLD_PATTERN.test(tld)) {
    return invalid(VALIDATION_MESSAGES.emailInvalid);
  }

  return { ok: true, value: email };
}

export function validateFullName(rawValue: unknown): FieldValidationResult {
  if (typeof rawValue !== "string") {
    return invalid(VALIDATION_MESSAGES.fullNameRequired);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(VALIDATION_MESSAGES.fullNameInvalid);
  }

  const fullName = rawValue.trim().replace(/\s+/g, " ");
  if (!fullName) {
    return invalid(VALIDATION_MESSAGES.fullNameRequired);
  }

  const length = Array.from(fullName).length;
  if (length < FULL_NAME_MIN_LENGTH || length > FULL_NAME_MAX_LENGTH) {
    return invalid(VALIDATION_MESSAGES.fullNameInvalid);
  }

  return { ok: true, value: fullName };
}

export function validatePassword(rawValue: unknown): FieldValidationResult {
  if (typeof rawValue !== "string" || rawValue.length === 0) {
    return invalid(VALIDATION_MESSAGES.passwordRequired);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(VALIDATION_MESSAGES.passwordInvalid);
  }

  const length = Array.from(rawValue).length;
  if (length < PASSWORD_MIN_LENGTH) {
    return invalid(VALIDATION_MESSAGES.passwordTooShort);
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return invalid(VALIDATION_MESSAGES.passwordTooLong);
  }

  // Passwords are intentionally not trimmed; spaces can be legitimate input.
  return { ok: true, value: rawValue };
}

export function validateConfirmPassword(
  password: string,
  rawConfirmPassword: unknown
): FieldValidationResult {
  if (typeof rawConfirmPassword !== "string" || rawConfirmPassword.length === 0) {
    return invalid(VALIDATION_MESSAGES.confirmPasswordRequired);
  }
  if (rawConfirmPassword !== password) {
    return invalid(VALIDATION_MESSAGES.confirmPasswordMismatch);
  }
  return { ok: true, value: rawConfirmPassword };
}

function getSafeRedirectPath(rawValue: unknown): string | null {
  if (typeof rawValue !== "string") {
    return null;
  }
  if (hasControlCharacters(rawValue)) {
    return null;
  }

  const candidate = rawValue.trim();
  if (!candidate || candidate.length > MAX_REDIRECT_LENGTH) {
    return null;
  }
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  ) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(candidate, REDIRECT_BASE);
  } catch {
    return null;
  }

  if (url.origin !== REDIRECT_BASE) {
    return null;
  }

  const normalized = `${url.pathname}${url.search}${url.hash}`;
  if (
    !normalized.startsWith("/") ||
    normalized.startsWith("//") ||
    normalized.includes("\\")
  ) {
    return null;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(normalized);
  } catch {
    return null;
  }

  if (
    hasControlCharacters(decoded) ||
    decoded.includes("\\") ||
    decoded.startsWith("//")
  ) {
    return null;
  }

  return normalized;
}

/**
 * Returns a same-origin relative destination, falling back to `/account` for
 * missing, malformed, external, protocol-relative, or control-character input.
 */
export function sanitizeRedirectDestination(
  rawValue: unknown,
  fallback: string = DEFAULT_AUTH_REDIRECT
): string {
  const safePath = getSafeRedirectPath(rawValue);
  if (safePath) {
    return safePath;
  }

  return getSafeRedirectPath(fallback) ?? DEFAULT_AUTH_REDIRECT;
}

export const SIGNUP_USER_METADATA_KEYS = ["full_name"] as const;

export interface SignupMetadata {
  readonly full_name: string;
}

export interface ValidatedSignupInput {
  readonly email: string;
  readonly fullName: string;
  readonly password: string;
  readonly metadata: SignupMetadata;
}

export interface SignupFieldErrors {
  readonly email?: string;
  readonly fullName?: string;
  readonly password?: string;
  readonly confirmPassword?: string;
  readonly form?: string;
}

export type SignupValidationResult =
  | { readonly ok: true; readonly value: ValidatedSignupInput }
  | { readonly ok: false; readonly errors: SignupFieldErrors };

function hasForbiddenRoleInput(input: Record<string, unknown>): boolean {
  if (Object.prototype.hasOwnProperty.call(input, "role")) {
    return true;
  }

  for (const key of ["metadata", "userMetadata", "user_metadata", "data"]) {
    const candidate = input[key];
    if (
      candidate !== null &&
      typeof candidate === "object" &&
      !Array.isArray(candidate) &&
      Object.prototype.hasOwnProperty.call(candidate, "role")
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Builds the only user metadata fields accepted from signup. Never include
 * roles, claims, or arbitrary caller-supplied metadata here.
 */
export function buildSignupUserMetadata(fullName: string): SignupMetadata {
  const validation = validateFullName(fullName);
  if (!validation.ok) {
    throw new RangeError("Cannot build signup metadata from an invalid full name.");
  }
  return { full_name: validation.value };
}

export function validateSignupInput(input: unknown): SignupValidationResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      ok: false,
      errors: { form: VALIDATION_MESSAGES.signupInvalid },
    };
  }

  const record = input as Record<string, unknown>;
  if (hasForbiddenRoleInput(record)) {
    return {
      ok: false,
      errors: { form: VALIDATION_MESSAGES.roleNotAllowed },
    };
  }

  const email = validateEmail(record.email);
  const fullName = validateFullName(record.fullName);
  const password = validatePassword(record.password);
  const confirmPassword = validateConfirmPassword(
    typeof record.password === "string" ? record.password : "",
    record.confirmPassword
  );

  const errors: {
    email?: string;
    fullName?: string;
    password?: string;
    confirmPassword?: string;
  } = {};

  if (!email.ok) errors.email = email.error;
  if (!fullName.ok) errors.fullName = fullName.error;
  if (!password.ok) errors.password = password.error;
  if (!confirmPassword.ok) errors.confirmPassword = confirmPassword.error;

  if (
    !email.ok ||
    !fullName.ok ||
    !password.ok ||
    !confirmPassword.ok
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      email: email.value,
      fullName: fullName.value,
      password: password.value,
      metadata: { full_name: fullName.value },
    },
  };
}
