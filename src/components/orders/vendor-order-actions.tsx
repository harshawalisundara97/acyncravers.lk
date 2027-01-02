"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/ui/select-class";
import type { CodCollector, VendorOrderStatus } from "@/generated/prisma/enums";
import { updateVendorOrder, type OrderActionState } from "@/lib/orders/actions";
import { VENDOR_ORDER_TRANSITIONS } from "@/lib/orders/rules";

/** Next-step buttons for one vendor order; shipping asks for the courier + tracking number. */
export function VendorOrderActions({
  id,
  status,
  cod,
  collector,
}: {
  id: string;
  status: VendorOrderStatus;
  cod: boolean;
  collector: CodCollector | null;
}) {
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
        <form action={formAction} onReset={keepRefusedInput(state)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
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
          {cod && collector !== "PLATFORM" && (
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="collector">Who collects the cash?</Label>
              <select id="collector" name="collector" required defaultValue="" className={selectClass}>
                <option value="" disabled>
                  Choose…
                </option>
                <option value="VENDOR">We do (own delivery)</option>
                <option value="VENDOR_COURIER">Our courier, then pays us</option>
              </select>
            </div>
          )}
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
          onReset={keepRefusedInput(state)}
          className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            if (!window.confirm(status === "SHIPPED" ? "Only do this when the parcel is back with you. The items go back into stock. Continue?" : "Cancel this order? The items go back into stock. This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="CANCELLED" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="reason">{status === "SHIPPED" ? "Why did delivery fail? The customer sees this." : "Reason for cancelling. The customer sees this."}</Label>
            <Input id="reason" name="reason" required minLength={3} maxLength={300} />
          </div>
          <Button type="submit" variant="outline" disabled={pending} className="text-destructive">
            {status === "SHIPPED" ? "Delivery failed" : "Cancel order"}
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
