"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { submitBankSlip, type FormState } from "@/lib/subscriptions/actions";

export type PlanOption = { id: string; name: string; price: string; maxProducts: number; featuredSlots: number };

/** Vendor picks a plan and uploads a private bank-transfer slip for admin verification. */
export function BankSlipForm({ plans, defaultPlanId, lockedPlanId }: { plans: PlanOption[]; defaultPlanId?: string; lockedPlanId?: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(submitBankSlip, undefined);
  const [slip, setSlip] = useState<UploadedImage | null>(null);
  const [uploadKey, setUploadKey] = useState(0);

  if (state?.ok && slip) {
    setSlip(null);
    setUploadKey((k) => k + 1);
  }

  return (
    <form action={formAction} onReset={keepRefusedInput(state)} className="space-y-6">
      <input
        type="hidden"
        name="slip"
        value={slip ? JSON.stringify({ publicId: slip.publicId, version: slip.version, format: slip.format, signature: slip.signature }) : ""}
      />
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

      <ImageUpload key={uploadKey} folder="payment-slips" label="Bank transfer slip" onUploaded={setSlip} />

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-primary">
          Slip submitted — we&apos;ll activate your plan once it&apos;s verified.
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending || !slip}>
        {pending ? "Submitting…" : "Submit payment slip"}
      </Button>
    </form>
  );
}
