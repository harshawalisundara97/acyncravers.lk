"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { setProductFeatured, type FormState } from "@/lib/products/actions";

/** Put one product in a featured slot, or take it out (frees the slot). */
export function FeatureButton({ id, featured }: { id: string; featured: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(setProductFeatured, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="featured" value={featured ? "false" : "true"} />
      <Button type="submit" size="sm" variant={featured ? "outline" : "secondary"} disabled={pending}>
        {pending ? "…" : featured ? "Unfeature" : "Feature"}
      </Button>
      {state?.error && (
        <p role="alert" className="max-w-56 text-right text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
