"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";

export interface FormFieldProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "id" | "name" | "type" | "aria-invalid" | "aria-describedby"
  > {
  readonly id?: string;
  readonly label: string;
  readonly name: string;
  readonly type?: InputHTMLAttributes<HTMLInputElement>["type"];
  readonly hint?: ReactNode;
  readonly error?: string;
}

/**
 * Accessible labeled input with hint and fixed error message support.
 * Error values are expected to come from trusted validation or safe auth
 * error mappings, never raw provider payloads.
 */
export default function FormField({
  id,
  label,
  name,
  type = "text",
  placeholder,
  autoComplete,
  required = false,
  hint,
  error,
  className,
  ...inputProps
}: FormFieldProps) {
  const generatedId = useId();
  const fieldId =
    id ?? `auth-field-${generatedId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const errorText = typeof error === "string" ? error.trim() : "";
  const hasHint =
    hint !== undefined && hint !== null && hint !== false && hint !== "";
  const describedBy = [
    errorText ? errorId : null,
    hasHint ? hintId : null,
  ]
    .filter((value): value is string => value !== null)
    .join(" ");

  const stateClassName = errorText
    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
    : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-blue-500/15";

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#0F172A]"
      >
        {label}
        {required ? (
          <span className="ml-1 text-rose-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      <input
        {...inputProps}
        id={fieldId}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={errorText ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`w-full rounded-xl border bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:bg-white focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${stateClassName}${
          className ? ` ${className}` : ""
        }`}
      />
      {hasHint ? (
        <p id={hintId} className="text-xs leading-relaxed text-[#64748B]">
          {hint}
        </p>
      ) : null}
      {errorText ? (
        <p
          id={errorId}
          className="text-xs font-medium leading-relaxed text-rose-600"
        >
          {errorText}
        </p>
      ) : null}
    </div>
  );
}
