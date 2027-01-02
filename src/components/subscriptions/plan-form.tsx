"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { createPlan, deletePlan, updatePlan, type FormState } from "@/lib/subscriptions/actions";

export type PlanValues = {
  id: string;
  name: string;
  slug: string;
  priceCents: number;
  maxProducts: number;
  featuredSlots: number;
  sortOrder: number;
  isActive: boolean;
};

function Field({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} inputMode="numeric" required {...props} />
    </div>
  );
}

/** Admin create (no `plan`) or edit form for one subscription plan. Price is entered in LKR. */
export function PlanForm({ plan }: { plan?: PlanValues }) {
  const [state, save, saving] = useActionState<FormState, FormData>(plan ? updatePlan : createPlan, undefined);
  const [deleteState, remove, deleting] = useActionState<FormState, FormData>(deletePlan, undefined);
  const prefix = plan ? `plan-${plan.id}-` : "new-plan-";
  const error = state?.error ?? deleteState?.error;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <form action={save} onReset={keepRefusedInput(state)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {plan && <input type="hidden" name="id" value={plan.id} />}
        <Field name="name" id={`${prefix}name`} label="Name" defaultValue={plan?.name} inputMode="text" maxLength={40} />
        <Field name="slug" id={`${prefix}slug`} label="Slug" defaultValue={plan?.slug} inputMode="text" maxLength={40} />
        <Field
          name="price"
          id={`${prefix}price`}
          label="Monthly price (LKR)"
          defaultValue={plan ? (plan.priceCents / 100).toFixed(2) : undefined}
          inputMode="decimal"
        />
        <Field name="maxProducts" id={`${prefix}max`} label="Max products" defaultValue={plan?.maxProducts} />
        <Field name="featuredSlots" id={`${prefix}featured`} label="Featured slots" defaultValue={plan?.featuredSlots ?? 0} />
        <Field name="sortOrder" id={`${prefix}sort`} label="Sort order" defaultValue={plan?.sortOrder ?? 0} />
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={plan?.isActive ?? true} className="size-4 accent-primary" />
          Active (vendors can choose it)
        </label>
        <div className="flex items-end">
          <Button type="submit" disabled={saving || deleting} className="w-full">
            {saving ? "Saving…" : plan ? "Save" : "Add plan"}
          </Button>
        </div>
      </form>
      {plan && (
        <form action={remove} className="mt-2 text-right">
          <input type="hidden" name="id" value={plan.id} />
          <Button type="submit" variant="ghost" size="sm" disabled={saving || deleting}>
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {state?.ok && !plan && <p className="mt-2 text-sm text-primary">Plan added.</p>}
    </div>
  );
}
