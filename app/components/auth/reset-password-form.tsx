"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import type {
  AuthActionFormInput,
  AuthActionState,
} from "../../../lib/auth/actions";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../../../lib/auth/validation";
import AuthSubmitButton from "./auth-submit-button";
import FormField from "./form-field";
import FormMessage from "./form-message";

type UpdatePasswordAction = (
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
) => Promise<AuthActionState>;

export interface ResetPasswordFormProps {
  readonly updatePasswordAction: UpdatePasswordAction;
}

interface ResetPasswordValues {
  readonly password: string;
  readonly confirmPassword: string;
}

const INITIAL_VALUES: ResetPasswordValues = {
  password: "",
  confirmPassword: "",
};

const LINK_CLASS_NAME =
  "rounded-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const PRIMARY_LINK_CLASS_NAME =
  "inline-flex w-full items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

export function ResetPasswordUnavailable({
  message,
}: {
  readonly message: string;
}) {
  return (
    <div className="space-y-5">
      <FormMessage variant="error">{message}</FormMessage>

      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed text-[#475569]">
        <p>
          Your password recovery session is not valid. Password reset links
          can expire or only be used once.
        </p>
        <p className="mt-2">
          Request a new password reset email to continue.
        </p>
      </div>

      <p className="text-center text-sm text-[#64748B]">
        <Link href="/forgot-password" className={LINK_CLASS_NAME}>
          Request a new reset link
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordForm({
  updatePasswordAction,
}: ResetPasswordFormProps) {
  const [state, formAction, isPending] = useActionState<
    AuthActionState | null,
    FormData
  >(updatePasswordAction, null);
  const [values, setValues] = useState<ResetPasswordValues>(INITIAL_VALUES);

  const updateField =
    (field: keyof ResetPasswordValues) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [field]: value }));
    };

  if (state?.status === "success" && state.code === "password_updated") {
    return (
      <div className="space-y-5">
        <FormMessage variant="success">{state.message}</FormMessage>

        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed text-[#475569]">
          <p>
            Your password has been updated. You can now sign in with your new
            password.
          </p>
        </div>

        <Link href="/login" className={PRIMARY_LINK_CLASS_NAME}>
          Continue to sign in
        </Link>
      </div>
    );
  }

  if (state?.status === "error" && state.code === "session_expired") {
    return <ResetPasswordUnavailable message={state.message} />;
  }

  const errors = state?.status === "error" ? state.errors : undefined;
  const hasFieldErrors = Boolean(
    errors?.password || errors?.confirmPassword
  );
  const errorMessage =
    state?.status === "error" &&
    state.message &&
    (!hasFieldErrors || errors?.form)
      ? state.message
      : null;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {errorMessage ? (
        <FormMessage variant="error">{errorMessage}</FormMessage>
      ) : null}

      <FormField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        disabled={isPending}
        hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
        value={values.password}
        onChange={updateField("password")}
        error={errors?.password}
      />

      <FormField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        disabled={isPending}
        value={values.confirmPassword}
        onChange={updateField("confirmPassword")}
        error={errors?.confirmPassword}
      />

      <div className="pt-1">
        <AuthSubmitButton
          pending={isPending}
          pendingLabel="Updating password…"
        >
          Update password
        </AuthSubmitButton>
      </div>
    </form>
  );
}
