"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import {
  createAdminCoupon,
  createVendorCoupon,
  setAdminCouponActive,
  setVendorCouponActive,
  type CouponFormState,
} from "@/lib/coupons/actions";

export type CouponScope = "admin" | "vendor";

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** Create a coupon: platform-wide (admin) or for the signed-in vendor's shop. */
export function CouponForm({ scope }: { scope: CouponScope }) {
  const [state, save, saving] = useActionState<CouponFormState, FormData>(
    scope === "admin" ? createAdminCoupon : createVendorCoupon,
    undefined,
  );
  const values = state?.values ?? {};
  const [type, setType] = useState(values.type === "FIXED" ? "FIXED" : "PERCENT");
  const p = `coupon-${scope}-`;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <form
        action={save}
        onReset={(e) => {
          keepRefusedInput(state)(e);
          if (state?.ok) setType("PERCENT");
        }}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="space-y-1">
          <Label htmlFor={`${p}code`}>Code</Label>
          <Input
            id={`${p}code`}
            name="code"
            required
            minLength={3}
            maxLength={20}
            pattern="[A-Za-z0-9\-]{3,20}"
            title="3–20 letters, numbers or dashes"
            autoCapitalize="characters"
            autoComplete="off"
            defaultValue={values.code}
            className="font-mono uppercase"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${p}type`}>Type</Label>
          <select id={`${p}type`} name="type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
            <option value="PERCENT">Percent off</option>
            <option value="FIXED">Amount off (LKR)</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${p}value`}>{type === "PERCENT" ? "Percent (1–100)" : "Amount (LKR)"}</Label>
          <Input id={`${p}value`} name="value" required inputMode={type === "PERCENT" ? "numeric" : "decimal"} defaultValue={values.value} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${p}expires`}>Last day (optional)</Label>
          <Input id={`${p}expires`} name="expiresOn" type="date" defaultValue={values.expiresOn} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${p}limit`}>Total uses (optional)</Label>
          <Input id={`${p}limit`} name="usageLimit" inputMode="numeric" placeholder="Unlimited" defaultValue={values.usageLimit} />
        </div>
        <div className="sm:col-span-2 lg:col-span-5">
          <Button type="submit" disabled={saving}>
            {saving ? "Creating…" : "Create coupon"}
          </Button>
        </div>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">
        {scope === "admin"
          ? "Platform coupons work on any cart and are split across every shop in the order (percent per shop; a fixed amount by each shop's share)."
          : "Your coupon discounts only your shop's items in an order."}{" "}
        Discounts apply to item prices, not delivery. A coupon can&apos;t be edited once created — switch it off and make a new one.
      </p>
      {state?.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="mt-2 text-sm text-primary">
          Coupon created.
        </p>
      )}
    </div>
  );
}

/** Switch a coupon off (customers can no longer use it) or back on. */
export function CouponToggle({ scope, id, active }: { scope: CouponScope; id: string; active: boolean }) {
  const [state, toggle, pending] = useActionState<CouponFormState, FormData>(
    scope === "admin" ? setAdminCouponActive : setVendorCouponActive,
    undefined,
  );
  return (
    <form action={toggle} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <Button type="submit" variant={active ? "outline" : "ghost"} size="sm" disabled={pending}>
        {pending ? "Saving…" : active ? "Switch off" : "Switch on"}
      </Button>
      {state?.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
