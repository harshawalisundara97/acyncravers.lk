"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { archiveProduct, restoreProduct, type FormState } from "@/lib/products/actions";

/** Archive (frees a plan slot) or restore (needs a free slot) one product. */
export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(archived ? restoreProduct : archiveProduct, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : archived ? "Restore" : "Archive"}
      </Button>
      {state?.error && (
        <p role="alert" className="max-w-56 text-right text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
