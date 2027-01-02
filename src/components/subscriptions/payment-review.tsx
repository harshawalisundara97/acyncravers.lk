"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { rejectPayment, verifyPayment, type FormState } from "@/lib/subscriptions/actions";

/** Admin verify / reject controls for one pending bank-slip payment. */
export function PaymentReview({ paymentId }: { paymentId: string }) {
  const [verifyState, verify, verifying] = useActionState<FormState, FormData>(verifyPayment, undefined);
  const [rejectState, reject, rejecting] = useActionState<FormState, FormData>(rejectPayment, undefined);
  const busy = verifying || rejecting;
  const error = verifyState?.error ?? rejectState?.error;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form action={verify}>
        <input type="hidden" name="id" value={paymentId} />
        <Button type="submit" className="shadow-glow-cyan" disabled={busy}>
          {verifying ? "Verifying…" : "Verify — activate 1 month"}
        </Button>
      </form>
      <form action={reject} onReset={keepRefusedInput(rejectState)} className="space-y-2">
        <input type="hidden" name="id" value={paymentId} />
        <label htmlFor={`reason-${paymentId}`} className="sr-only">
          Rejection reason
        </label>
        <textarea
          id={`reason-${paymentId}`}
          name="reason"
          rows={2}
          required
          minLength={5}
          maxLength={500}
          placeholder="Rejection reason (shown to the vendor)"
          className={textareaClass}
        />
        <Button type="submit" variant="destructive" disabled={busy}>
          {rejecting ? "Rejecting…" : "Reject"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive md:col-span-2">
          {error}
        </p>
      )}
    </div>
  );
}
