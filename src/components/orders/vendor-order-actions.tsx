"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { VendorOrderStatus } from "@/generated/prisma/enums";
import { updateVendorOrder, type OrderActionState } from "@/lib/orders/actions";
import { VENDOR_ORDER_TRANSITIONS } from "@/lib/orders/rules";

/** Next-step buttons for one vendor order; shipping asks for the courier + tracking number. */
export function VendorOrderActions({ id, status }: { id: string; status: VendorOrderStatus }) {
  const [state, formAction, pending] = useActionState<OrderActionState, FormData>(updateVendorOrder, undefined);
  const next = VENDOR_ORDER_TRANSITIONS[status];
  if (next.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {next.includes("CONFIRMED") && (
        <form action={formAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="CONFIRMED" />
          <Button type="submit" disabled={pending} className="shadow-glow-pink">
            Confirm order
          </Button>
        </form>
      )}

      {next.includes("SHIPPED") && (
        <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="SHIPPED" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="courier">Courier</Label>
            <Input id="courier" name="courier" required maxLength={60} placeholder="e.g. Domex, Pronto, own delivery" />
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="trackingNumber">Tracking number (optional)</Label>
            <Input id="trackingNumber" name="trackingNumber" maxLength={60} />
          </div>
          <Button type="submit" disabled={pending} className="shadow-glow-pink">
            Mark shipped
          </Button>
        </form>
      )}

      {next.includes("DELIVERED") && (
        <form action={formAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="DELIVERED" />
          <Button type="submit" disabled={pending} className="shadow-glow-pink">
            Mark delivered
          </Button>
        </form>
      )}

      {next.includes("CANCELLED") && (
        <form
          action={formAction}
          onSubmit={(e) => {
            if (!window.confirm("Cancel this order? The items go back into stock. This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="CANCELLED" />
          <Button type="submit" variant="outline" disabled={pending} className="text-destructive">
            Cancel order
          </Button>
        </form>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </div>
  );
}
