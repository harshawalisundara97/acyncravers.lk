"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { archiveRental, restoreRental, type FormState } from "@/lib/rentals/actions";

/** Archive (frees a listing slot) or restore (needs a free slot) one rental. */
export function ArchiveRentalButton({ id, archived }: { id: string; archived: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(archived ? restoreRental : archiveRental, undefined);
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
