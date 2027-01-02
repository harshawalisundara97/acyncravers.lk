"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { hideProduct, unhideProduct, type FormState } from "@/lib/admin/actions";

/** Hide (with a reason the vendor sees) or unhide one product. */
export function ProductModeration({ productId, hidden }: { productId: string; hidden: boolean }) {
  const [hideState, hide, hiding] = useActionState<FormState, FormData>(hideProduct, undefined);
  const [unhideState, unhide, unhiding] = useActionState<FormState, FormData>(unhideProduct, undefined);
  const error = hidden ? unhideState?.error : hideState?.error;

  return (
    <div className="space-y-2">
      {hidden ? (
        <form action={unhide}>
          <input type="hidden" name="id" value={productId} />
          <Button type="submit" variant="outline" size="sm" disabled={unhiding}>
            {unhiding ? "Unhiding…" : "Unhide"}
          </Button>
        </form>
      ) : (
        <details>
          <summary className="cursor-pointer text-sm text-destructive">Hide from the storefront…</summary>
          <form action={hide} onReset={keepRefusedInput(hideState)} className="mt-2 space-y-2">
            <input type="hidden" name="id" value={productId} />
            <label htmlFor={`hide-${productId}`} className="sr-only">
              Reason for hiding
            </label>
            <textarea
              id={`hide-${productId}`}
              name="reason"
              rows={2}
              required
              minLength={5}
              maxLength={500}
              placeholder="Reason (shown to the vendor)"
              className={textareaClass}
            />
            <Button type="submit" variant="destructive" size="sm" disabled={hiding}>
              {hiding ? "Hiding…" : "Hide product"}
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
