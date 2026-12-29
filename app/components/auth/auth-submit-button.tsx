import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface AuthSubmitButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "children" | "type" | "disabled"
  > {
  readonly children: ReactNode;
  readonly pendingLabel?: ReactNode;
  readonly pending?: boolean;
  readonly disabled?: boolean;
  readonly type?: "submit" | "button" | "reset";
}

/**
 * Primary blue pill submit button with an accessible pending state.
 * Pass pending from useActionState / useFormStatus to prevent duplicate
 * submissions and expose the busy state to assistive technology.
 */
export default function AuthSubmitButton({
  children,
  pendingLabel = "Please wait…",
  pending = false,
  disabled = false,
  type = "submit",
  className,
  ...buttonProps
}: AuthSubmitButtonProps) {
  const isDisabled = disabled || pending;

  return (
    <button
      {...buttonProps}
      type={type}
      disabled={isDisabled}
      aria-busy={pending || undefined}
      className={`inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-[#2563EB]${
        className ? ` ${className}` : ""
      }`}
    >
      {pending ? (
        <span
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : null}
      <span>{pending ? pendingLabel : children}</span>
    </button>
  );
}
