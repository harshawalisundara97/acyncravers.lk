"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { markOrderPaid, type FormState } from "@/lib/admin/actions";

/** Records that the cash for a delivered COD order was collected. */
export function MarkPaidButton({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(markOrderPaid, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={orderId} />
      <Button type="submit" className="shadow-glow-cyan" disabled={pending}>
        {pending ? "Saving…" : "Mark COD payment collected"}
      </Button>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
