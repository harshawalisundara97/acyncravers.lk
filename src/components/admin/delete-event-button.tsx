"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { deleteEvent, type FormState } from "@/lib/events/actions";

/** Deletes one event after a browser confirm (recorded in the audit log). */
export function DeleteEventButton({ id, title }: { id: string; title: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(deleteEvent, undefined);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Delete "${title}"? This can't be undone.`)) e.preventDefault();
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="destructive" disabled={pending}>
        {pending ? "…" : "Delete"}
      </Button>
      {state?.error && (
        <p role="alert" className="max-w-56 text-right text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
