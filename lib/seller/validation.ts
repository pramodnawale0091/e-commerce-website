/**
 * Pure seller onboarding validation helpers.
 *
 * Keep this module free of Next.js, database, and Supabase client imports so
 * it can be shared by Server Actions, route handlers, and tests safely.
 *
 * Only business profile fields are accepted from caller input. Seller
 * identity, role, and approval fields are never read from or returned in the
 * validated application value.
 */

import {
  VALIDATION_MESSAGES as AUTH_VALIDATION_MESSAGES,
  validateEmail,
} from "../auth/validation";

export type SellerFieldValidationResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: string };

export type SellerOptionalFieldValidationResult =
  | { readonly ok: true; readonly value: string | null }
  | { readonly ok: false; readonly error: string };

export const BUSINESS_NAME_MIN_LENGTH = 2;
export const BUSINESS_NAME_MAX_LENGTH = 150;
export const BUSINESS_DESCRIPTION_MAX_LENGTH = 2000;
export const BUSINESS_PHONE_MIN_DIGITS = 7;
export const BUSINESS_PHONE_MAX_DIGITS = 15;
export const BUSINESS_PHONE_MAX_LENGTH = 32;
export const GSTIN_LENGTH = 15;
export const PAN_LENGTH = 10;
export const ADDRESS_LINE_MAX_LENGTH = 255;
export const CITY_MAX_LENGTH = 100;
export const STATE_MAX_LENGTH = 100;
export const COUNTRY_MAX_LENGTH = 56;
export const PIN_CODE_LENGTH = 6;
export const DEFAULT_COUNTRY = "India";

export const SELLER_VALIDATION_MESSAGES = {
  businessNameRequired: "Enter your business name.",
  businessNameInvalid: "Enter a business name between 2 and 150 characters.",
  businessDescriptionInvalid: "Enter a valid business description.",
  businessDescriptionTooLong:
    "Business description must be 2000 characters or fewer.",
  businessEmailRequired: "Enter your business email address.",
  businessEmailInvalid: "Enter a valid business email address.",
  businessPhoneInvalid:
    "Enter a valid business phone number with 7 to 15 digits.",
  gstinInvalid: "Enter a valid 15-character GSTIN.",
  panInvalid: "Enter a valid 10-character PAN.",
  addressLine1Required: "Enter your address line 1.",
  addressLine1Invalid: "Enter a valid address line 1.",
  addressLine2Invalid: "Enter a valid address line 2.",
  cityRequired: "Enter your city.",
  cityInvalid: "Enter a valid city name.",
  stateRequired: "Enter your state.",
  stateInvalid: "Enter a valid state name.",
  postalCodeRequired: "Enter your PIN code.",
  postalCodeInvalid: "Enter a valid 6-digit Indian PIN code.",
  countryInvalid: "Enter a valid country name.",
  applicationInvalid: "Please check your seller details and try again.",
  forbiddenFields:
    "Seller identity, role, and approval details cannot be set from this form.",
} as const;

// Indian GSTIN: 2-digit state code, 10-character PAN, entity number, 'Z', and
// a check digit. The 14th character is 'Z' for all GSTINs issued to date.
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
// Indian PIN codes are six digits and never start with zero.
const PIN_CODE_PATTERN = /^[1-9][0-9]{5}$/;
// Deliberately lenient: businesses use different local and international
// formats. We accept common separators, an optional leading '+', and enforce
// only the digit count (7-15, matching E.164's maximum length).
const PHONE_ALLOWED_PATTERN = /^\+?[0-9().\-\s]+$/;

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function hasUnsafeDescriptionCharacters(value: string): boolean {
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

function invalid(error: string): SellerFieldValidationResult {
  return { ok: false, error };
}

function invalidOptional(error: string): SellerOptionalFieldValidationResult {
  return { ok: false, error };
}

function normalizeSingleLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

function isValidGstStateCode(stateCode: string): boolean {
  const numeric = Number(stateCode);
  return (numeric >= 1 && numeric <= 38) || numeric === 97 || numeric === 99;
}

export function validateBusinessName(
  rawValue: unknown
): SellerFieldValidationResult {
  if (typeof rawValue !== "string") {
    return invalid(SELLER_VALIDATION_MESSAGES.businessNameRequired);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(SELLER_VALIDATION_MESSAGES.businessNameInvalid);
  }

  const businessName = normalizeSingleLine(rawValue);
  if (!businessName) {
    return invalid(SELLER_VALIDATION_MESSAGES.businessNameRequired);
  }

  const length = characterLength(businessName);
  if (
    length < BUSINESS_NAME_MIN_LENGTH ||
    length > BUSINESS_NAME_MAX_LENGTH
  ) {
    return invalid(SELLER_VALIDATION_MESSAGES.businessNameInvalid);
  }

  return { ok: true, value: businessName };
}

export function validateBusinessDescription(
  rawValue: unknown
): SellerOptionalFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid);
  }
  if (hasUnsafeDescriptionCharacters(rawValue)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid);
  }

  const businessDescription = rawValue
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!businessDescription) {
    return { ok: true, value: null };
  }
  if (
    characterLength(businessDescription) >
    BUSINESS_DESCRIPTION_MAX_LENGTH
  ) {
    return invalidOptional(
      SELLER_VALIDATION_MESSAGES.businessDescriptionTooLong
    );
  }

  return { ok: true, value: businessDescription };
}

/**
 * Reuses the pure auth email validator (trim, lowercase, strict syntax) and
 * returns seller-specific messages.
 */
export function validateBusinessEmail(
  rawValue: unknown
): SellerFieldValidationResult {
  const result = validateEmail(rawValue);
  if (result.ok) {
    return result;
  }

  return invalid(
    result.error === AUTH_VALIDATION_MESSAGES.emailRequired
      ? SELLER_VALIDATION_MESSAGES.businessEmailRequired
      : SELLER_VALIDATION_MESSAGES.businessEmailInvalid
  );
}

export function validateBusinessPhone(
  rawValue: unknown
): SellerOptionalFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessPhoneInvalid);
  }
  if (hasControlCharacters(rawValue)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessPhoneInvalid);
  }

  const businessPhone = normalizeSingleLine(rawValue);
  if (!businessPhone) {
    return { ok: true, value: null };
  }
  if (
    businessPhone.length > BUSINESS_PHONE_MAX_LENGTH ||
    !PHONE_ALLOWED_PATTERN.test(businessPhone)
  ) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessPhoneInvalid);
  }

  const digitCount = (businessPhone.match(/[0-9]/g) ?? []).length;
  if (
    digitCount < BUSINESS_PHONE_MIN_DIGITS ||
    digitCount > BUSINESS_PHONE_MAX_DIGITS
  ) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.businessPhoneInvalid);
  }

  return { ok: true, value: businessPhone };
}

export function validateGstin(
  rawValue: unknown
): SellerOptionalFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.gstinInvalid);
  }
  if (hasControlCharacters(rawValue)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.gstinInvalid);
  }

  const gstin = rawValue.trim().toUpperCase();
  if (!gstin) {
    return { ok: true, value: null };
  }
  if (
    gstin.length !== GSTIN_LENGTH ||
    !GSTIN_PATTERN.test(gstin) ||
    !isValidGstStateCode(gstin.slice(0, 2))
  ) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.gstinInvalid);
  }

  return { ok: true, value: gstin };
}

export function validatePanNumber(
  rawValue: unknown
): SellerOptionalFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.panInvalid);
  }
  if (hasControlCharacters(rawValue)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.panInvalid);
  }

  const panNumber = rawValue.trim().toUpperCase();
  if (!panNumber) {
    return { ok: true, value: null };
  }
  if (panNumber.length !== PAN_LENGTH || !PAN_PATTERN.test(panNumber)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.panInvalid);
  }

  return { ok: true, value: panNumber };
}

function validateRequiredText(
  rawValue: unknown,
  source: {
    readonly requiredMessage: string;
    readonly invalidMessage: string;
    readonly maxLength: number;
  }
): SellerFieldValidationResult {
  if (typeof rawValue !== "string") {
    return invalid(source.requiredMessage);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(source.invalidMessage);
  }

  const value = normalizeSingleLine(rawValue);
  if (!value) {
    return invalid(source.requiredMessage);
  }
  if (characterLength(value) > source.maxLength) {
    return invalid(source.invalidMessage);
  }

  return { ok: true, value };
}

export function validateAddressLine1(
  rawValue: unknown
): SellerFieldValidationResult {
  return validateRequiredText(rawValue, {
    requiredMessage: SELLER_VALIDATION_MESSAGES.addressLine1Required,
    invalidMessage: SELLER_VALIDATION_MESSAGES.addressLine1Invalid,
    maxLength: ADDRESS_LINE_MAX_LENGTH,
  });
}

export function validateAddressLine2(
  rawValue: unknown
): SellerOptionalFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.addressLine2Invalid);
  }
  if (hasControlCharacters(rawValue)) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.addressLine2Invalid);
  }

  const addressLine2 = normalizeSingleLine(rawValue);
  if (!addressLine2) {
    return { ok: true, value: null };
  }
  if (characterLength(addressLine2) > ADDRESS_LINE_MAX_LENGTH) {
    return invalidOptional(SELLER_VALIDATION_MESSAGES.addressLine2Invalid);
  }

  return { ok: true, value: addressLine2 };
}

export function validateCity(rawValue: unknown): SellerFieldValidationResult {
  return validateRequiredText(rawValue, {
    requiredMessage: SELLER_VALIDATION_MESSAGES.cityRequired,
    invalidMessage: SELLER_VALIDATION_MESSAGES.cityInvalid,
    maxLength: CITY_MAX_LENGTH,
  });
}

export function validateState(rawValue: unknown): SellerFieldValidationResult {
  return validateRequiredText(rawValue, {
    requiredMessage: SELLER_VALIDATION_MESSAGES.stateRequired,
    invalidMessage: SELLER_VALIDATION_MESSAGES.stateInvalid,
    maxLength: STATE_MAX_LENGTH,
  });
}

export function validatePostalCode(
  rawValue: unknown
): SellerFieldValidationResult {
  if (typeof rawValue !== "string") {
    return invalid(SELLER_VALIDATION_MESSAGES.postalCodeRequired);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(SELLER_VALIDATION_MESSAGES.postalCodeInvalid);
  }

  const postalCode = rawValue.trim();
  if (!postalCode) {
    return invalid(SELLER_VALIDATION_MESSAGES.postalCodeRequired);
  }
  if (
    postalCode.length !== PIN_CODE_LENGTH ||
    !PIN_CODE_PATTERN.test(postalCode)
  ) {
    return invalid(SELLER_VALIDATION_MESSAGES.postalCodeInvalid);
  }

  return { ok: true, value: postalCode };
}

export function validateCountry(
  rawValue: unknown
): SellerFieldValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: DEFAULT_COUNTRY };
  }
  if (typeof rawValue !== "string") {
    return invalid(SELLER_VALIDATION_MESSAGES.countryInvalid);
  }
  if (hasControlCharacters(rawValue)) {
    return invalid(SELLER_VALIDATION_MESSAGES.countryInvalid);
  }

  const country = normalizeSingleLine(rawValue);
  if (!country) {
    return { ok: true, value: DEFAULT_COUNTRY };
  }

  const length = characterLength(country);
  if (length < 2 || length > COUNTRY_MAX_LENGTH) {
    return invalid(SELLER_VALIDATION_MESSAGES.countryInvalid);
  }

  return { ok: true, value: country };
}

export const SELLER_APPLICATION_FIELDS = [
  "businessName",
  "businessDescription",
  "businessEmail",
  "businessPhone",
  "gstin",
  "panNumber",
  "addressLine1",
  "addressLine2",
  "city",
  "state",
  "postalCode",
  "country",
] as const;

/**
 * Fields that belong to the server/identity/approval workflow. They are
 * rejected if supplied and are never copied into the validated output.
 */
export const FORBIDDEN_SELLER_INPUT_KEYS = [
  "id",
  "sellerId",
  "seller_id",
  "profileId",
  "profile_id",
  "userId",
  "user_id",
  "role",
  "approvalStatus",
  "approval_status",
  "approvedAt",
  "approved_at",
  "rejectionReason",
  "rejection_reason",
] as const;

const FORBIDDEN_INPUT_CONTAINER_KEYS = [
  "metadata",
  "userMetadata",
  "user_metadata",
  "data",
  "profile",
  "sellerProfile",
  "seller_profile",
] as const;

export interface ValidatedSellerApplication {
  readonly businessName: string;
  readonly businessDescription: string | null;
  readonly businessEmail: string;
  readonly businessPhone: string | null;
  readonly gstin: string | null;
  readonly panNumber: string | null;
  readonly addressLine1: string;
  readonly addressLine2: string | null;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly country: string;
}

export interface SellerApplicationFieldErrors {
  readonly businessName?: string;
  readonly businessDescription?: string;
  readonly businessEmail?: string;
  readonly businessPhone?: string;
  readonly gstin?: string;
  readonly panNumber?: string;
  readonly addressLine1?: string;
  readonly addressLine2?: string;
  readonly city?: string;
  readonly state?: string;
  readonly postalCode?: string;
  readonly country?: string;
  readonly form?: string;
}

export type SellerApplicationValidationResult =
  | { readonly ok: true; readonly value: ValidatedSellerApplication }
  | { readonly ok: false; readonly errors: SellerApplicationFieldErrors };

function hasForbiddenSellerInput(input: Record<string, unknown>): boolean {
  for (const key of FORBIDDEN_SELLER_INPUT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      return true;
    }
  }

  for (const containerKey of FORBIDDEN_INPUT_CONTAINER_KEYS) {
    const candidate = input[containerKey];
    if (
      candidate !== null &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      const nested = candidate as Record<string, unknown>;
      for (const key of FORBIDDEN_SELLER_INPUT_KEYS) {
        if (Object.prototype.hasOwnProperty.call(nested, key)) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Validates and normalizes a seller application. Unknown non-privileged keys
 * are ignored; identity/role/approval keys cause the whole submission to be
 * rejected with a fixed safe message.
 */
export function validateSellerApplicationInput(
  input: unknown
): SellerApplicationValidationResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      ok: false,
      errors: { form: SELLER_VALIDATION_MESSAGES.applicationInvalid },
    };
  }

  const record = input as Record<string, unknown>;
  if (hasForbiddenSellerInput(record)) {
    return {
      ok: false,
      errors: { form: SELLER_VALIDATION_MESSAGES.forbiddenFields },
    };
  }

  const businessName = validateBusinessName(record.businessName);
  const businessDescription = validateBusinessDescription(
    record.businessDescription
  );
  const businessEmail = validateBusinessEmail(record.businessEmail);
  const businessPhone = validateBusinessPhone(record.businessPhone);
  const gstin = validateGstin(record.gstin);
  const panNumber = validatePanNumber(record.panNumber);
  const addressLine1 = validateAddressLine1(record.addressLine1);
  const addressLine2 = validateAddressLine2(record.addressLine2);
  const city = validateCity(record.city);
  const state = validateState(record.state);
  const postalCode = validatePostalCode(record.postalCode);
  const country = validateCountry(record.country);

  const errors: {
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
  } = {};

  if (!businessName.ok) errors.businessName = businessName.error;
  if (!businessDescription.ok)
    errors.businessDescription = businessDescription.error;
  if (!businessEmail.ok) errors.businessEmail = businessEmail.error;
  if (!businessPhone.ok) errors.businessPhone = businessPhone.error;
  if (!gstin.ok) errors.gstin = gstin.error;
  if (!panNumber.ok) errors.panNumber = panNumber.error;
  if (!addressLine1.ok) errors.addressLine1 = addressLine1.error;
  if (!addressLine2.ok) errors.addressLine2 = addressLine2.error;
  if (!city.ok) errors.city = city.error;
  if (!state.ok) errors.state = state.error;
  if (!postalCode.ok) errors.postalCode = postalCode.error;
  if (!country.ok) errors.country = country.error;

  if (
    !businessName.ok ||
    !businessDescription.ok ||
    !businessEmail.ok ||
    !businessPhone.ok ||
    !gstin.ok ||
    !panNumber.ok ||
    !addressLine1.ok ||
    !addressLine2.ok ||
    !city.ok ||
    !state.ok ||
    !postalCode.ok ||
    !country.ok
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      businessName: businessName.value,
      businessDescription: businessDescription.value,
      businessEmail: businessEmail.value,
      businessPhone: businessPhone.value,
      gstin: gstin.value,
      panNumber: panNumber.value,
      addressLine1: addressLine1.value,
      addressLine2: addressLine2.value,
      city: city.value,
      state: state.value,
      postalCode: postalCode.value,
      country: country.value,
    },
  };
}
