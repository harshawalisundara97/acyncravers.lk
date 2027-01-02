"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { trackOrder, type TrackOrderState } from "@/lib/orders/actions";

/** Guest lookup: order number + the mobile number used at checkout. */
export function TrackOrderForm() {
  const [state, formAction, pending] = useActionState<TrackOrderState, FormData>(trackOrder, undefined);
  return (
    <form action={formAction} onReset={keepRefusedInput(state)} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="orderNumber">Order number</Label>
        <Input
          id="orderNumber"
          name="orderNumber"
          required
          autoComplete="off"
          placeholder="ACR-251125-7K3QXM"
          defaultValue={state?.values?.orderNumber}
          className="font-mono uppercase"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="phone">Mobile number used at checkout</Label>
        <Input id="phone" name="phone" type="tel" required autoComplete="tel" placeholder="0771234567" defaultValue={state?.values?.phone} />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start shadow-glow-pink">
        {pending ? "Looking up…" : "Track order"}
      </Button>
    </form>
  );
}
