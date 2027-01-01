"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useCart } from "@/lib/cart/use-cart";
import { setDeliveryDistrict, useDeliveryDistrict } from "@/lib/delivery/use-district";
import { cn } from "@/lib/utils";
import { DistrictSelect } from "./district-select";
import { CartLines, OrderTotals } from "./cart-lines";
import { CartProblems } from "./cart-problems";
import { useCartQuote } from "./use-cart-quote";

export function CartView() {
  const { items, hydrated } = useCart();
  const district = useDeliveryDistrict();
  const { quote, loading } = useCartQuote(items, hydrated, null, district);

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
  const canCheckout = !loading && plan.problems.length === 0 && plan.vendors.length > 0;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]" aria-busy={loading}>
      <div className="flex min-w-0 flex-col gap-6">
        <CartProblems problems={plan.problems} />
        <CartLines plan={plan} editable />
      </div>
      <aside className="flex h-fit flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20">
        <h2 className="font-heading text-lg font-semibold">Summary</h2>
        <div className="space-y-2">
          <Label htmlFor="cart-district">Deliver to</Label>
          <DistrictSelect id="cart-district" value={district ?? ""} onChange={setDeliveryDistrict} />
        </div>
        {plan.problems.length > 0 ? (
          <p className="text-sm text-muted-foreground">Fix the items listed above to see your total.</p>
        ) : (
          <OrderTotals {...plan} />
        )}
        {plan.vendors.length > 1 && (
          <p className="text-xs text-muted-foreground">Your order is split between {plan.vendors.length} shops; each ships its items separately.</p>
        )}
        <Link
          href="/checkout"
          aria-disabled={!canCheckout}
          className={cn(buttonVariants({ size: "lg" }), "w-full shadow-glow-pink", !canCheckout && "pointer-events-none opacity-50")}
        >
          Checkout
        </Link>
      </aside>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading cart">
      <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
      <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
    </div>
  );
}
