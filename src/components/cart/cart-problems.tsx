"use client";

import { Button } from "@/components/ui/button";
import { cartActions } from "@/lib/cart/use-cart";
import type { CartProblem } from "@/lib/checkout/rules";

/** Lines that can't be bought as-is, with a one-click fix. */
export function CartProblems({ problems }: { problems: CartProblem[] }) {
  if (problems.length === 0) return null;
  return (
    <div role="alert" className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm">
      <p className="font-medium text-destructive">Some items need your attention before checkout:</p>
      <ul className="mt-2 flex flex-col gap-2">
        {problems.map((p) => (
          <li key={p.variantId} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {p.kind === "unavailable"
                ? "An item is no longer available."
                : p.available === 0
                  ? `${p.productName} is out of stock.`
                  : `Only ${p.available} of ${p.productName} left.`}
            </span>
            {p.kind === "insufficient" && p.available > 0 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => cartActions.setQuantity(p.variantId, p.available)}>
                Change to {p.available}
              </Button>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => cartActions.remove(p.variantId)}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
