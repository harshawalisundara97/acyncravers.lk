"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startPayhereCheckout } from "@/lib/subscriptions/actions";
import type { PlanOption } from "./bank-slip-form";

/** Posts signed fields to PayHere in a hidden form (a top-level navigation, as PayHere requires). */
export function postToPayhere(action: string, fields: Record<string, string>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

/** Vendor picks a plan and is sent to PayHere to authorise a monthly card charge (auto-renew). */
export function PayhereCheckoutForm({
  plans,
  defaultPlanId,
  lockedPlanId,
  defaultPhone,
}: {
  plans: PlanOption[];
  defaultPlanId?: string;
  lockedPlanId?: string;
  defaultPhone?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await startPayhereCheckout(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRedirecting(true);
      postToPayhere(result.action, result.fields);
    });
  }

  const busy = pending || redirecting;
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-2 font-heading text-lg font-semibold">Plan</legend>
        {plans.map((plan) => {
          const disabled = lockedPlanId !== undefined && plan.id !== lockedPlanId;
          return (
            <label
              key={plan.id}
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border border-border p-4 has-checked:border-neon-cyan has-checked:shadow-glow-cyan ${
                disabled ? "cursor-not-allowed opacity-50" : ""
              }`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="planId"
                  value={plan.id}
                  defaultChecked={plan.id === (lockedPlanId ?? defaultPlanId)}
                  disabled={disabled}
                  required
                  className="accent-primary"
                />
                <span className="font-heading font-semibold">{plan.name}</span>
              </span>
              <span className="text-sm">{plan.price} / month</span>
              <span className="text-xs text-muted-foreground">
                Up to {plan.maxProducts} products · {plan.featuredSlots} featured
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="ph-phone">Mobile</Label>
          <Input id="ph-phone" name="phone" type="tel" defaultValue={defaultPhone} placeholder="0771234567" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ph-address">Billing address</Label>
          <Input id="ph-address" name="address" maxLength={100} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ph-city">City</Label>
          <Input id="ph-city" name="city" maxLength={50} required />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-cyan" disabled={busy}>
        {redirecting ? "Opening PayHere…" : pending ? "Preparing…" : "Pay by card — renews monthly"}
      </Button>
      <p className="text-xs text-muted-foreground">
        You&apos;ll be charged the plan price now and every month until you turn auto-renew off. Card details are entered on
        PayHere, never on this site.
      </p>
    </form>
  );
}
