"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import type {
  AuthActionFormInput,
  AuthActionState,
} from "../../../lib/auth/actions";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../../../lib/auth/validation";
import AuthSubmitButton from "./auth-submit-button";
import FormField from "./form-field";
import FormMessage from "./form-message";

type LoginFormAction = (
  prevStateOrFormData?: AuthActionFormInput,
  formData?: FormData
) => Promise<AuthActionState>;

export interface LoginFormProps {
  readonly loginAction: LoginFormAction;
  readonly callbackErrorMessage?: string | null;
  readonly nextDestination?: string;
}

interface LoginValues {
  readonly email: string;
  readonly password: string;
}

const INITIAL_LOGIN_VALUES: LoginValues = {
  email: "",
  password: "",
};

const LINK_CLASS_NAME =
  "rounded-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

export default function LoginForm({
  loginAction,
  callbackErrorMessage = null,
  nextDestination,
}: LoginFormProps) {
  const [state, formAction, isPending] = useActionState<
    AuthActionState | null,
    FormData
  >(loginAction, null);
  const [values, setValues] = useState<LoginValues>(INITIAL_LOGIN_VALUES);

  const updateField =
    (field: keyof LoginValues) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [field]: value }));
    };

  const errors = state?.status === "error" ? state.errors : undefined;
  const hasFieldErrors = Boolean(errors?.email || errors?.password);
  const actionErrorMessage =
    state?.status === "error" &&
    state.message &&
    (!hasFieldErrors || errors?.form)
      ? state.message
      : null;
  const displayedErrorMessage =
    actionErrorMessage ?? (state === null ? callbackErrorMessage : null);

  return (
    <form action={formAction} noValidate className="space-y-5">
      {displayedErrorMessage ? (
        <FormMessage variant="error">{displayedErrorMessage}</FormMessage>
      ) : null}

      {nextDestination ? (
        <input type="hidden" name="next" value={nextDestination} />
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
        value={values.email}
        onChange={updateField("email")}
        error={errors?.email}
      />

      <div className="space-y-2">
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          disabled={isPending}
          value={values.password}
          onChange={updateField("password")}
          error={errors?.password}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" className={`text-sm ${LINK_CLASS_NAME}`}>
            Forgot password?
          </Link>
        </div>
      </div>

      <div className="pt-1">
        <AuthSubmitButton pending={isPending} pendingLabel="Signing in…">
          Sign in
        </AuthSubmitButton>
      </div>

      <p className="text-center text-sm text-[#64748B]">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className={LINK_CLASS_NAME}>
          Create account
        </Link>
      </p>
    </form>
  );
}
