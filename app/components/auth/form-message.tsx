import type { ReactNode } from "react";
import { CheckIcon, InfoIcon } from "../icons";

export type FormMessageVariant = "success" | "error" | "info";

export interface FormMessageProps {
  readonly variant?: FormMessageVariant;
  readonly children: ReactNode;
  readonly className?: string;
}

const VARIANT_STYLES: Record<FormMessageVariant, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
  info: "border-[#DBEAFE] bg-[#EFF6FF] text-[#1E3A8A]",
};

/**
 * Fixed-message feedback panel for authentication forms.
 * Success and informational messages use role="status"; errors use
 * role="alert". Only the provided children are rendered.
 */
export default function FormMessage({
  variant = "info",
  children,
  className,
}: FormMessageProps) {
  const role = variant === "error" ? "alert" : "status";
  const Icon = variant === "success" ? CheckIcon : InfoIcon;

  return (
    <div
      role={role}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${VARIANT_STYLES[variant]}${
        className ? ` ${className}` : ""
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
