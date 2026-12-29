"use client";

import {
  useActionState,
  useState,
  type ChangeEvent,
} from "react";
import type {
  AuthActionFormInput,
  AuthActionState,
} from "../../../lib/auth/actions";
import {
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../../../lib/auth/validation";
import AuthSubmitButton from "./auth-submit-button";
import FormField from "./form-field";
import FormMessage from "./form-message";

type AuthFormAction = (
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
) => Promise<AuthActionState>;

export interface SignupFormProps {
  readonly signupAction: AuthFormAction;
  readonly resendVerificationAction: AuthFormAction;
}

interface SignupValues {
  readonly fullName: string;
  readonly email: string;
  readonly password: string;
  readonly confirmPassword: string;
}

const INITIAL_SIGNUP_VALUES: SignupValues = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
};

function EmailVerificationStep({
  message,
  initialEmail,
  resendVerificationAction,
}: {
  readonly message: string;
  readonly initialEmail: string;
  readonly resendVerificationAction: AuthFormAction;
}) {
  const [resendState, resendAction, isResendPending] = useActionState<
    AuthActionState | null,
    FormData
  >(resendVerificationAction, null);
  const [resendEmail, setResendEmail] = useState(initialEmail);

  const resendFieldError =
    resendState?.status === "error" ? resendState.errors?.email : undefined;
  const resendErrorMessage =
    resendState?.status === "error" && resendState.message
      ? resendState.message
      : null;
  const resendSuccessMessage =
    resendState?.status === "success" ? resendState.message : null;

  return (
    <div className="space-y-5">
      <FormMessage variant="success">{message}</FormMessage>

      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed text-[#475569]">
        <p>Check your inbox for a verification email.</p>
        <p className="mt-2">
          You must confirm your email address before you can sign in. Once your
          email is confirmed, return to the sign-in page to access your account.
        </p>
      </div>

      <form action={resendAction} noValidate className="space-y-4">
        {resendErrorMessage ? (
          <FormMessage variant="error">{resendErrorMessage}</FormMessage>
        ) : null}
        {resendSuccessMessage ? (
          <FormMessage variant="success">{resendSuccessMessage}</FormMessage>
        ) : null}

        <FormField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          maxLength={EMAIL_MAX_LENGTH}
          disabled={isResendPending}
          value={resendEmail}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            setResendEmail(event.target.value)
          }
          error={resendFieldError}
          hint="Enter the same email address if you need another verification email."
        />

        <AuthSubmitButton
          pending={isResendPending}
          pendingLabel="Sending verification email…"
        >
          Resend verification email
        </AuthSubmitButton>
      </form>
    </div>
  );
}

export default function SignupForm({
  signupAction,
  resendVerificationAction,
}: SignupFormProps) {
  const [state, formAction, isPending] = useActionState<
    AuthActionState | null,
    FormData
  >(signupAction, null);
  const [values, setValues] = useState<SignupValues>(INITIAL_SIGNUP_VALUES);

  const updateField =
    (field: keyof SignupValues) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [field]: value }));
    };

  if (state?.status === "success" && state.code === "check_email") {
    return (
      <EmailVerificationStep
        message={state.message}
        initialEmail={values.email.trim()}
        resendVerificationAction={resendVerificationAction}
      />
    );
  }

  const errors = state?.status === "error" ? state.errors : undefined;
  const errorMessage =
    state?.status === "error" && state.message ? state.message : null;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {errorMessage ? (
        <FormMessage variant="error">{errorMessage}</FormMessage>
      ) : null}

      <FormField
        label="Full name"
        name="fullName"
        type="text"
        autoComplete="name"
        placeholder="Ada Lovelace"
        required
        minLength={FULL_NAME_MIN_LENGTH}
        maxLength={FULL_NAME_MAX_LENGTH}
        disabled={isPending}
        value={values.fullName}
        onChange={updateField("fullName")}
        error={errors?.fullName}
      />

      <FormField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
        maxLength={EMAIL_MAX_LENGTH}
        disabled={isPending}
        value={values.email}
        onChange={updateField("email")}
        error={errors?.email}
      />

      <FormField
        label="Password"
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
        label="Confirm password"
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
          pendingLabel="Creating account…"
        >
          Create account
        </AuthSubmitButton>
      </div>
    </form>
  );
}
