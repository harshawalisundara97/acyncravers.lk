"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { AgreeLine } from "@/components/policies/policy-links";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { postToPayhere } from "@/components/subscriptions/payhere-checkout-form";
import { useCart, useCheckoutKey, cartActions } from "@/lib/cart/use-cart";
import { placeOrder, type CheckoutState } from "@/lib/checkout/actions";
import { setDeliveryDistrict, useDeliveryDistrict } from "@/lib/delivery/use-district";
import { cn } from "@/lib/utils";
import { CartLines, OrderTotals } from "./cart-lines";
import { CartProblems } from "./cart-problems";
import { CartSkeleton } from "./cart-view";
import { DistrictSelect } from "./district-select";
import { useCartQuote } from "./use-cart-quote";

export type CheckoutDefaults = Partial<
  Record<"fullName" | "phone" | "email" | "line1" | "line2" | "city" | "district" | "postalCode" | "paymentMethod", string>
>;

function Field({
  name,
  label,
  defaults,
  hint,
  ...props
}: { name: keyof CheckoutDefaults; label: string; defaults: CheckoutDefaults; hint?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaults[name]} {...props} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * Checkout: cash on delivery, or card through PayHere when `cardAvailable`. The server re-prices the
 * cart and re-checks stock before placing it; a card order is then posted to PayHere to be paid.
 */
export function CheckoutForm({
  defaults,
  signedIn,
  cardAvailable = false,
}: {
  defaults: CheckoutDefaults;
  signedIn: boolean;
  cardAvailable?: boolean;
}) {
  const router = useRouter();
  const { items, hydrated } = useCart();
  const checkoutKey = useCheckoutKey(); // same cart → same key, so a repeated submit can't order twice
  const [state, formAction, pending] = useActionState<CheckoutState, FormData>(placeOrder, undefined);
  // Coupon: the code typed in the box, and the one applied (quoted by the server, sent with the order).
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponNotice, setCouponNotice] = useState<string | null>(null);
  // A coupon refused when placing the order (e.g. its last use just went): drop it so the totals
  // are re-quoted without it, and keep the message (adjusting state during render, not in an effect).
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state?.couponError) {
      setAppliedCoupon(null);
      setCouponInput(state.values?.couponCode ?? "");
      setCouponNotice(state.couponError);
    }
  }
  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponNotice(null);
    setAppliedCoupon(code);
  };
  // Chosen here or in the cart (remembered in this browser); else the saved address. Sets the delivery fee.
  const district = useDeliveryDistrict() ?? defaults.district ?? null;
  const { quote, loading } = useCartQuote(items, hydrated, appliedCoupon, district, state?.requote ? state : null);
  const itemsJson = JSON.stringify(items);
  // The cart the last submit was for: its error/problems are stale once the cart changes.
  const [submittedFor, setSubmittedFor] = useState<string | null>(null);

  const orderNumber = state?.orderNumber;
  const payhere = state?.payhere;
  const changed = state?.orderNumber ? state.changed : undefined;
  const [method, setMethod] = useState<"COD" | "PAYHERE">(defaults.paymentMethod === "PAYHERE" && cardAvailable ? "PAYHERE" : "COD");
  useEffect(() => {
    if (!orderNumber) return;
    cartActions.clear();
    // Card: the order holds its stock until PayHere confirms (or it is cancelled / expires).
    if (payhere) postToPayhere(payhere.action, payhere.fields);
    else router.replace(`/orders/${orderNumber}?placed=${changed ? "earlier" : "1"}`);
  }, [orderNumber, payhere, changed, router]);

  if (orderNumber) {
    return <p aria-live="polite">{payhere ? "Order saved — opening PayHere to pay by card…" : "Order placed — opening your confirmation…"}</p>;
  }
  if (hydrated && items.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <p className="text-muted-foreground">Your cart is empty.</p>
        <Link href="/shop" className={cn(buttonVariants({ size: "lg" }), "mt-4 px-5")}>
          Browse the shop
        </Link>
      </div>
    );
  }
  if (!quote) return <CartSkeleton />;
  if (!quote.ok) return <p role="alert" className="text-destructive">{quote.error}</p>;

  const { plan } = quote;
  const submitError = submittedFor === itemsJson ? state?.error : undefined;
  const problems = plan.problems.length > 0 ? plan.problems : submittedFor === itemsJson ? (state?.problems ?? []) : [];
  const fieldDefaults: CheckoutDefaults = { ...defaults, ...state?.values };
  const blocked = loading || problems.length > 0 || plan.vendors.length === 0;
  const couponError = (!loading && quote.couponError) || couponNotice || undefined;
  // Only a coupon the server quoted goes with the order (it is re-checked when the order is placed).
  const couponToSend = plan.coupon?.code ?? "";

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // Submitted here, not by `action`: React resets the form after an action, so a refusal moved the
        // district to the first in the list while the fee stayed for the chosen one.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setSubmittedFor(itemsJson);
        startTransition(() => formAction(data));
      }}
      className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="checkoutKey" value={checkoutKey} />
      <input type="hidden" name="quotedTotalCents" value={plan.totalCents} />
      <input type="hidden" name="couponCode" value={couponToSend} />
      <div className="flex min-w-0 flex-col gap-8">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 font-heading text-lg font-semibold">Contact</legend>
          {!signedIn && (
            <p className="text-sm text-muted-foreground">
              Checking out as a guest.{" "}
              <Link href="/sign-in?callbackUrl=/checkout" className="text-neon-cyan hover:underline">
                Sign in
              </Link>{" "}
              to keep your orders in one place.
            </p>
          )}
          <Field name="fullName" label="Full name" defaults={fieldDefaults} autoComplete="name" required maxLength={80} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="phone" label="Mobile number" defaults={fieldDefaults} type="tel" autoComplete="tel" inputMode="tel" placeholder="0771234567" required hint="The shop calls this number to deliver." />
            <Field
              name="email"
              label={method === "PAYHERE" ? "Email" : "Email (optional)"}
              defaults={fieldDefaults}
              type="email"
              autoComplete="email"
              maxLength={254}
              required={method === "PAYHERE"}
              hint={method === "PAYHERE" ? "For order updates and your PayHere receipt." : "For order updates."}
            />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 font-heading text-lg font-semibold">Delivery address</legend>
          <Field name="line1" label="Address" defaults={fieldDefaults} autoComplete="address-line1" required maxLength={120} />
          <Field name="line2" label="Address line 2 (optional)" defaults={fieldDefaults} autoComplete="address-line2" maxLength={120} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="city" label="City" defaults={fieldDefaults} autoComplete="address-level2" required maxLength={60} />
            <div className="space-y-2">
              <Label htmlFor="district">District</Label>
              <DistrictSelect id="district" name="district" required value={district ?? ""} onChange={setDeliveryDistrict} />
            </div>
            <Field name="postalCode" label="Postal code (optional)" defaults={fieldDefaults} autoComplete="postal-code" inputMode="numeric" maxLength={5} />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-heading text-lg font-semibold">Payment</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm has-checked:border-neon-cyan">
            <input
              type="radio"
              name="paymentMethod"
              value="COD"
              checked={method === "COD"}
              onChange={() => setMethod("COD")}
              className="mt-1 accent-[var(--neon-cyan)]"
            />
            <span>
              <span className="font-medium">Cash on delivery</span>
              <span className="block text-muted-foreground">Pay in cash when your items arrive. Each shop delivers its own part and collects only that part, delivery fee included.</span>
            </span>
          </label>
          {cardAvailable && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm has-checked:border-neon-cyan">
              <input
                type="radio"
                name="paymentMethod"
                value="PAYHERE"
                checked={method === "PAYHERE"}
                onChange={() => setMethod("PAYHERE")}
                className="mt-1 accent-[var(--neon-cyan)]"
              />
              <span>
                <span className="font-medium">Card or online payment · PayHere</span>
                <span className="block text-muted-foreground">
                  Pay the full order now on PayHere&apos;s secure page. Card details never touch this site.
                </span>
              </span>
            </label>
          )}
        </fieldset>
      </div>

      <aside className="flex h-fit flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20">
        <h2 className="font-heading text-lg font-semibold">Your order</h2>
        <CartProblems problems={problems} />
        <CartLines plan={plan} editable={false} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="coupon">Coupon code</Label>
          {plan.coupon ? (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">
                <span className="font-mono text-neon-lime">{plan.coupon.code}</span> · {plan.coupon.label}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput("");
                }}
              >
                Remove
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                id="coupon"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault(); // Enter applies the code instead of placing the order
                  applyCoupon();
                }}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={20}
                aria-invalid={couponError ? true : undefined}
                aria-describedby={couponError ? "coupon-error" : undefined}
                className="font-mono uppercase"
              />
              <Button
                type="button"
                variant="outline"
                disabled={!couponInput.trim() || loading}
                onClick={applyCoupon}
              >
                Apply
              </Button>
            </div>
          )}
          {couponError && (
            <p id="coupon-error" role="alert" className="text-sm text-destructive">
              {couponError}
            </p>
          )}
        </div>
        {plan.problems.length > 0 ? (
          <p className="text-sm text-muted-foreground">Fix the items listed above to see your total.</p>
        ) : (
          <OrderTotals {...plan} couponCode={plan.coupon?.code} />
        )}
        {submitError && problems.length === 0 && submitError !== couponError && (
          <p role="alert" className="text-sm text-destructive">
            {submitError}
          </p>
        )}
        <Button type="submit" size="lg" disabled={blocked || pending} className="w-full shadow-glow-pink">
          {pending ? "Placing order…" : method === "PAYHERE" ? "Place order & pay" : "Place order"}
        </Button>
        <AgreeLine action="placing this order" returns />
        <Link href="/cart" className="text-center text-sm text-muted-foreground hover:text-neon-cyan">
          Edit cart
        </Link>
      </aside>
    </form>
  );
}
