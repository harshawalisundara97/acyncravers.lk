"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { hideReview, unhideReview, type FormState } from "@/lib/admin/actions";

/** Hide (with a reason, kept for the audit log) or unhide one review. */
export function ReviewModeration({ reviewId, hidden }: { reviewId: string; hidden: boolean }) {
  const [hideState, hide, hiding] = useActionState<FormState, FormData>(hideReview, undefined);
  const [unhideState, unhide, unhiding] = useActionState<FormState, FormData>(unhideReview, undefined);
  const error = hidden ? unhideState?.error : hideState?.error;

  return (
    <div className="space-y-2">
      {hidden ? (
        <form action={unhide}>
          <input type="hidden" name="id" value={reviewId} />
          <Button type="submit" variant="outline" size="sm" disabled={unhiding}>
            {unhiding ? "Unhiding…" : "Unhide"}
          </Button>
        </form>
      ) : (
        <details>
          <summary className="cursor-pointer text-sm text-destructive">Hide this review…</summary>
          <form action={hide} onReset={keepRefusedInput(hideState)} className="mt-2 space-y-2">
            <input type="hidden" name="id" value={reviewId} />
            <label htmlFor={`hide-review-${reviewId}`} className="sr-only">
              Reason for hiding
            </label>
            <textarea
              id={`hide-review-${reviewId}`}
              name="reason"
              rows={2}
              required
              minLength={5}
              maxLength={500}
              placeholder="Reason (kept in the audit log)"
              className={textareaClass}
            />
            <Button type="submit" variant="destructive" size="sm" disabled={hiding}>
              {hiding ? "Hiding…" : "Hide review"}
            </Button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
