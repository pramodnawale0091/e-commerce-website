"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import type {
  AuthActionFormInput,
  AuthActionState,
} from "../../../lib/auth/actions";
import { EMAIL_MAX_LENGTH } from "../../../lib/auth/validation";
import AuthSubmitButton from "./auth-submit-button";
import FormField from "./form-field";
import FormMessage from "./form-message";

type ForgotPasswordAction = (
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
) => Promise<AuthActionState>;

export interface ForgotPasswordFormProps {
  readonly requestPasswordResetAction: ForgotPasswordAction;
}

export default function ForgotPasswordForm({
  requestPasswordResetAction,
}: ForgotPasswordFormProps) {
  const [state, formAction, isPending] = useActionState<
    AuthActionState | null,
    FormData
  >(requestPasswordResetAction, null);
  const [email, setEmail] = useState("");

  if (
    state?.status === "success" &&
    state.code === "password_reset_requested"
  ) {
    return (
      <div className="space-y-5">
        <FormMessage variant="success">{state.message}</FormMessage>

        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed text-[#475569]">
          <p>Check your inbox for password reset instructions.</p>
          <p className="mt-2">
            If you don&apos;t see the email, check your spam or junk folder.
            Return to the sign-in page once you have reset your password.
          </p>
        </div>
      </div>
    );
  }

  const errors = state?.status === "error" ? state.errors : undefined;
  const hasFieldError = Boolean(errors?.email);
  const errorMessage =
    state?.status === "error" &&
    state.message &&
    (!hasFieldError || errors?.form)
      ? state.message
      : null;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {errorMessage ? (
        <FormMessage variant="error">{errorMessage}</FormMessage>
      ) : null}

      <FormField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
        maxLength={EMAIL_MAX_LENGTH}
        disabled={isPending}
        value={email}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          setEmail(event.target.value)
        }
        error={errors?.email}
      />

      <div className="pt-1">
        <AuthSubmitButton
          pending={isPending}
          pendingLabel="Sending reset link…"
        >
          Send reset link
        </AuthSubmitButton>
      </div>
    </form>
  );
}
