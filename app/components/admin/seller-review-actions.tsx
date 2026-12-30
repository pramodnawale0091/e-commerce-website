"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import type {
  AdminSellerActionInput,
  AdminSellerActionState,
} from "../../../lib/admin/seller-review-actions";
import {
  REJECTION_REASON_MAX_LENGTH,
  REJECTION_REASON_MIN_LENGTH,
} from "../../../lib/admin/seller-review-validation";
import AuthSubmitButton from "../auth/auth-submit-button";
import FormMessage from "../auth/form-message";

export type SellerReviewBoundAction = (
  prevStateOrFormData?: AdminSellerActionInput,
  formData?: FormData
) => Promise<AdminSellerActionState>;

export interface SellerReviewActionsViewProps {
  readonly approveFormAction: (formData: FormData) => void;
  readonly rejectFormAction: (formData: FormData) => void;
  readonly approveState: AdminSellerActionState | null;
  readonly rejectState: AdminSellerActionState | null;
  readonly approvePending: boolean;
  readonly rejectPending: boolean;
  readonly reason: string;
  readonly onReasonChange: (value: string) => void;
}

const SECONDARY_LINK_CLASS_NAME =
  "inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/**
 * Pure presentation for the admin approve/reject decisions. Exported so the
 * pending states, safe messages, and rejection reason validation can be
 * rendered and tested without a browser runtime.
 */
export function SellerReviewActionsView({
  approveFormAction,
  rejectFormAction,
  approveState,
  rejectState,
  approvePending,
  rejectPending,
  reason,
  onReasonChange,
}: SellerReviewActionsViewProps) {
  const reasonId = `admin-rejection-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const reasonErrorId = `${reasonId}-error`;
  const reasonHintId = `${reasonId}-hint`;
  const isPending = approvePending || rejectPending;

  const successState =
    approveState?.status === "success"
      ? approveState
      : rejectState?.status === "success"
        ? rejectState
        : null;

  if (successState) {
    return (
      <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <FormMessage variant="success">{successState.message}</FormMessage>
        <p className="text-sm leading-relaxed text-[#475569]">
          The review decision has been saved. The seller application can no
          longer be changed from this page.
        </p>
        <div>
          <Link href="/admin/sellers" className={SECONDARY_LINK_CLASS_NAME}>
            Back to pending applications
          </Link>
        </div>
      </div>
    );
  }

  const approveError =
    approveState?.status === "error" ? approveState.message : null;
  const rejectError =
    rejectState?.status === "error" ? rejectState.message : null;
  const reasonError =
    rejectState?.status === "error"
      ? (rejectState.errors?.rejectionReason?.trim() ?? "")
      : "";
  const reasonDescribedBy = [reasonError ? reasonErrorId : null, reasonHintId]
    .filter((value): value is string => value !== null)
    .join(" ");

  return (
    <div className="space-y-5">
      <form
        action={approveFormAction}
        aria-busy={approvePending || undefined}
        className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4"
      >
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Approve application
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#475569]">
            Approving this application grants seller access for this account.
          </p>
        </div>
        {approveError ? (
          <FormMessage variant="error">{approveError}</FormMessage>
        ) : null}
        <AuthSubmitButton
          pending={approvePending}
          disabled={isPending}
          pendingLabel="Approving application…"
        >
          Approve application
        </AuthSubmitButton>
      </form>

      <form
        action={rejectFormAction}
        aria-busy={rejectPending || undefined}
        className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Reject application
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#475569]">
            Provide a clear reason. The reason is shared with the applicant on
            their seller application status page.
          </p>
        </div>
        {rejectError ? (
          <FormMessage variant="error">{rejectError}</FormMessage>
        ) : null}
        <div className="space-y-1.5">
          <label
            htmlFor={reasonId}
            className="block text-sm font-medium text-[#0F172A]"
          >
            Rejection reason
            <span className="ml-1 text-rose-600" aria-hidden="true">
              *
            </span>
          </label>
          <textarea
            id={reasonId}
            name="rejectionReason"
            rows={4}
            required
            minLength={REJECTION_REASON_MIN_LENGTH}
            maxLength={REJECTION_REASON_MAX_LENGTH}
            disabled={isPending}
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            aria-invalid={reasonError ? true : undefined}
            aria-describedby={reasonDescribedBy}
            placeholder="Explain what needs to be corrected before applying again."
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${
              reasonError
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-blue-500/15"
            }`}
          />
          <p
            id={reasonHintId}
            className="text-xs leading-relaxed text-[#64748B]"
          >
            Required. Enter {REJECTION_REASON_MIN_LENGTH} to{" "}
            {REJECTION_REASON_MAX_LENGTH} characters.
          </p>
          {reasonError ? (
            <p
              id={reasonErrorId}
              className="text-xs font-medium leading-relaxed text-rose-600"
            >
              {reasonError}
            </p>
          ) : null}
        </div>
        <AuthSubmitButton
          pending={rejectPending}
          disabled={isPending}
          pendingLabel="Rejecting application…"
        >
          Reject application
        </AuthSubmitButton>
      </form>
    </div>
  );
}

export interface SellerReviewActionsProps {
  readonly approveAction: SellerReviewBoundAction;
  readonly rejectAction: SellerReviewBoundAction;
}

export default function SellerReviewActions({
  approveAction,
  rejectAction,
}: SellerReviewActionsProps) {
  const [approveState, approveFormAction, approvePending] = useActionState<
    AdminSellerActionState | null,
    FormData
  >(approveAction, null);
  const [rejectState, rejectFormAction, rejectPending] = useActionState<
    AdminSellerActionState | null,
    FormData
  >(rejectAction, null);
  const [reason, setReason] = useState("");

  return (
    <SellerReviewActionsView
      approveFormAction={approveFormAction}
      rejectFormAction={rejectFormAction}
      approveState={approveState}
      rejectState={rejectState}
      approvePending={approvePending}
      rejectPending={rejectPending}
      reason={reason}
      onReasonChange={setReason}
    />
  );
}
