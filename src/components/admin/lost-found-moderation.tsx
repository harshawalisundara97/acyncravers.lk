"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { hideLostFoundPost, unhideLostFoundPost, type FormState } from "@/lib/admin/actions";

/** Hide (with a reason the poster sees, kept for the audit log) or unhide one Lost & Found post. */
export function LostFoundModeration({ postId, hidden }: { postId: string; hidden: boolean }) {
  const [hideState, hide, hiding] = useActionState<FormState, FormData>(hideLostFoundPost, undefined);
  const [unhideState, unhide, unhiding] = useActionState<FormState, FormData>(unhideLostFoundPost, undefined);
  const error = hidden ? unhideState?.error : hideState?.error;

  return (
    <div className="space-y-2">
      {hidden ? (
        <form action={unhide}>
          <input type="hidden" name="id" value={postId} />
          <Button type="submit" variant="outline" size="sm" disabled={unhiding}>
            {unhiding ? "Unhiding…" : "Unhide"}
          </Button>
        </form>
      ) : (
        <details>
          <summary className="cursor-pointer text-sm text-destructive">Hide this post…</summary>
          <form action={hide} onReset={keepRefusedInput(hideState)} className="mt-2 space-y-2">
            <input type="hidden" name="id" value={postId} />
            <label htmlFor={`hide-post-${postId}`} className="sr-only">
              Reason for hiding
            </label>
            <textarea
              id={`hide-post-${postId}`}
              name="reason"
              rows={2}
              required
              minLength={5}
              maxLength={500}
              placeholder="Reason (the poster sees this)"
              className={textareaClass}
            />
            <Button type="submit" variant="destructive" size="sm" disabled={hiding}>
              {hiding ? "Hiding…" : "Hide post"}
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
