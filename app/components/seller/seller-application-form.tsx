"use client";

import Link from "next/link";
import {
  useActionState,
  useId,
  useState,
  type ChangeEvent,
} from "react";
import type {
  SellerActionFormInput,
  SellerActionState,
} from "../../../lib/seller/actions";
import { EMAIL_MAX_LENGTH } from "../../../lib/auth/validation";
import {
  ADDRESS_LINE_MAX_LENGTH,
  BUSINESS_DESCRIPTION_MAX_LENGTH,
  BUSINESS_NAME_MAX_LENGTH,
  BUSINESS_NAME_MIN_LENGTH,
  BUSINESS_PHONE_MAX_LENGTH,
  CITY_MAX_LENGTH,
  COUNTRY_MAX_LENGTH,
  DEFAULT_COUNTRY,
  GSTIN_LENGTH,
  PAN_LENGTH,
  PIN_CODE_LENGTH,
  STATE_MAX_LENGTH,
} from "../../../lib/seller/validation";
import AuthSubmitButton from "../auth/auth-submit-button";
import FormField from "../auth/form-field";
import FormMessage from "../auth/form-message";

export type SellerApplicationFormAction = (
  prevStateOrFormData?: SellerActionFormInput,
  formData?: FormData
) => Promise<SellerActionState>;

export interface SellerApplicationFormValues {
  readonly businessName: string;
  readonly businessDescription: string;
  readonly businessEmail: string;
  readonly businessPhone: string;
  readonly gstin: string;
  readonly panNumber: string;
  readonly addressLine1: string;
  readonly addressLine2: string;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly country: string;
}

export type SellerApplicationFormField = keyof SellerApplicationFormValues;

export const INITIAL_SELLER_APPLICATION_VALUES: SellerApplicationFormValues = {
  businessName: "",
  businessDescription: "",
  businessEmail: "",
  businessPhone: "",
  gstin: "",
  panNumber: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: DEFAULT_COUNTRY,
};

export interface SellerApplicationFormViewProps {
  readonly formAction: (formData: FormData) => void;
  readonly state: SellerActionState | null;
  readonly isPending: boolean;
  readonly values: SellerApplicationFormValues;
  readonly onFieldChange: (
    field: SellerApplicationFormField,
    value: string
  ) => void;
}

const STATUS_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const SECONDARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/**
 * Presentation for the seller application form. Exported separately so the
 * rendered fields, accessible error states, and pending state can be tested
 * without a browser runtime.
 */
export function SellerApplicationFormView({
  formAction,
  state,
  isPending,
  values,
  onFieldChange,
}: SellerApplicationFormViewProps) {
  const generatedId = useId();
  const descriptionId = `seller-description-${generatedId.replace(
    /[^a-zA-Z0-9_-]/g,
    ""
  )}`;
  const descriptionErrorId = `${descriptionId}-error`;
  const descriptionHintId = `${descriptionId}-hint`;

  if (state?.status === "success") {
    return (
      <div className="space-y-5">
        <FormMessage variant="success">{state.message}</FormMessage>
        <p className="text-sm leading-relaxed text-[#475569]">
          Your application is now pending review. You can check its status at
          any time from the seller application status page.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/seller/status" className={STATUS_LINK_CLASS_NAME}>
            View application status
          </Link>
          <Link href="/account" className={SECONDARY_LINK_CLASS_NAME}>
            Back to account
          </Link>
        </div>
      </div>
    );
  }

  const errors = state?.status === "error" ? state.errors : undefined;
  const errorMessage =
    state?.status === "error" && state.message ? state.message : null;
  const descriptionError = errors?.businessDescription?.trim() ?? "";
  const descriptionDescribedBy = [
    descriptionError ? descriptionErrorId : null,
    descriptionHintId,
  ]
    .filter((value): value is string => value !== null)
    .join(" ");

  const updateField =
    (field: SellerApplicationFormField) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onFieldChange(field, event.target.value);
    };

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending || undefined}
      className="space-y-8"
    >
      {errorMessage ? (
        <FormMessage variant="error">{errorMessage}</FormMessage>
      ) : null}

      {state?.status === "error" && state.code === "already_applied" ? (
        <div>
          <Link href="/seller/status" className={SECONDARY_LINK_CLASS_NAME}>
            View application status
          </Link>
        </div>
      ) : null}

      <section className="space-y-5" aria-labelledby="seller-business-heading">
        <div>
          <h2
            id="seller-business-heading"
            className="text-base font-semibold text-[#0F172A]"
          >
            Business details
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Tell us about the business you would like to sell with on
            ShopSphere.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Business name"
            name="businessName"
            type="text"
            autoComplete="organization"
            placeholder="SoundLab India"
            required
            minLength={BUSINESS_NAME_MIN_LENGTH}
            maxLength={BUSINESS_NAME_MAX_LENGTH}
            disabled={isPending}
            value={values.businessName}
            onChange={updateField("businessName")}
            error={errors?.businessName}
          />

          <FormField
            label="Business email"
            name="businessEmail"
            type="email"
            autoComplete="email"
            placeholder="seller@example.com"
            required
            maxLength={EMAIL_MAX_LENGTH}
            disabled={isPending}
            value={values.businessEmail}
            onChange={updateField("businessEmail")}
            error={errors?.businessEmail}
          />

          <FormField
            label="Business phone"
            name="businessPhone"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            maxLength={BUSINESS_PHONE_MAX_LENGTH}
            disabled={isPending}
            value={values.businessPhone}
            onChange={updateField("businessPhone")}
            error={errors?.businessPhone}
            hint="Optional. Include 7 to 15 digits."
          />

          <FormField
            label="GSTIN"
            name="gstin"
            type="text"
            placeholder="22AAAAA0000A1Z5"
            maxLength={GSTIN_LENGTH}
            autoCapitalize="characters"
            disabled={isPending}
            value={values.gstin}
            onChange={updateField("gstin")}
            error={errors?.gstin}
            hint="Optional. Enter your 15-character GSTIN."
          />

          <FormField
            label="PAN"
            name="panNumber"
            type="text"
            placeholder="AAAAA0000A"
            maxLength={PAN_LENGTH}
            autoCapitalize="characters"
            disabled={isPending}
            value={values.panNumber}
            onChange={updateField("panNumber")}
            error={errors?.panNumber}
            hint="Optional. Enter your 10-character PAN."
          />

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={descriptionId}
              className="block text-sm font-medium text-[#0F172A]"
            >
              Business description
            </label>
            <textarea
              id={descriptionId}
              name="businessDescription"
              rows={4}
              maxLength={BUSINESS_DESCRIPTION_MAX_LENGTH}
              disabled={isPending}
              value={values.businessDescription}
              onChange={updateField("businessDescription")}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={descriptionDescribedBy}
              placeholder="Describe your products, your brand, and what makes your business unique."
              className={`w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:bg-white focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                descriptionError
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                  : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-blue-500/15"
              }`}
            />
            <p
              id={descriptionHintId}
              className="text-xs leading-relaxed text-[#64748B]"
            >
              Optional. Up to {BUSINESS_DESCRIPTION_MAX_LENGTH} characters.
            </p>
            {descriptionError ? (
              <p
                id={descriptionErrorId}
                className="text-xs font-medium leading-relaxed text-rose-600"
              >
                {descriptionError}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="seller-address-heading">
        <div>
          <h2
            id="seller-address-heading"
            className="text-base font-semibold text-[#0F172A]"
          >
            Business address
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Provide the primary address for your business operations.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField
              label="Address line 1"
              name="addressLine1"
              type="text"
              autoComplete="address-line1"
              placeholder="Building, street, and area"
              required
              maxLength={ADDRESS_LINE_MAX_LENGTH}
              disabled={isPending}
              value={values.addressLine1}
              onChange={updateField("addressLine1")}
              error={errors?.addressLine1}
            />
          </div>

          <div className="sm:col-span-2">
            <FormField
              label="Address line 2"
              name="addressLine2"
              type="text"
              autoComplete="address-line2"
              placeholder="Apartment, suite, landmark (optional)"
              maxLength={ADDRESS_LINE_MAX_LENGTH}
              disabled={isPending}
              value={values.addressLine2}
              onChange={updateField("addressLine2")}
              error={errors?.addressLine2}
            />
          </div>

          <FormField
            label="City"
            name="city"
            type="text"
            autoComplete="address-level2"
            placeholder="Bengaluru"
            required
            maxLength={CITY_MAX_LENGTH}
            disabled={isPending}
            value={values.city}
            onChange={updateField("city")}
            error={errors?.city}
          />

          <FormField
            label="State"
            name="state"
            type="text"
            autoComplete="address-level1"
            placeholder="Karnataka"
            required
            maxLength={STATE_MAX_LENGTH}
            disabled={isPending}
            value={values.state}
            onChange={updateField("state")}
            error={errors?.state}
          />

          <FormField
            label="PIN code"
            name="postalCode"
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="560001"
            required
            maxLength={PIN_CODE_LENGTH}
            disabled={isPending}
            value={values.postalCode}
            onChange={updateField("postalCode")}
            error={errors?.postalCode}
          />

          <FormField
            label="Country"
            name="country"
            type="text"
            autoComplete="country-name"
            maxLength={COUNTRY_MAX_LENGTH}
            disabled={isPending}
            value={values.country}
            onChange={updateField("country")}
            error={errors?.country}
          />
        </div>
      </section>

      <div className="space-y-3 border-t border-[#E2E8F0] pt-6">
        <AuthSubmitButton
          pending={isPending}
          pendingLabel="Submitting application…"
        >
          Submit seller application
        </AuthSubmitButton>
        <p className="text-center text-xs leading-relaxed text-[#64748B]">
          Your application will be reviewed by the ShopSphere team. Submitting
          does not grant seller access immediately.
        </p>
      </div>
    </form>
  );
}

export interface SellerApplicationFormProps {
  readonly submitAction: SellerApplicationFormAction;
}

export default function SellerApplicationForm({
  submitAction,
}: SellerApplicationFormProps) {
  const [state, formAction, isPending] = useActionState<
    SellerActionState | null,
    FormData
  >(submitAction, null);
  const [values, setValues] = useState<SellerApplicationFormValues>(
    INITIAL_SELLER_APPLICATION_VALUES
  );

  return (
    <SellerApplicationFormView
      formAction={formAction}
      state={state}
      isPending={isPending}
      values={values}
      onFieldChange={(field, value) =>
        setValues((current) => ({ ...current, [field]: value }))
      }
    />
  );
}
