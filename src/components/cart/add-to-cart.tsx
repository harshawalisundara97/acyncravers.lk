"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_LINE_QUANTITY } from "@/lib/cart/cart";
import { cartActions, useCart } from "@/lib/cart/use-cart";
import { QuantityInput } from "./quantity-input";

/** Quantity + "Add to cart" for one variant. Stock is re-checked on the server at checkout. */
export function AddToCart({ variantId, stock }: { variantId: string; stock: number }) {
  const { items } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [addedFor, setAddedFor] = useState<string | null>(null);
  const inCart = items.find((i) => i.variantId === variantId)?.quantity ?? 0;
  const room = Math.max(0, Math.min(stock, MAX_LINE_QUANTITY) - inCart);
  const qty = Math.min(quantity, Math.max(1, room));

  if (stock <= 0) {
    return (
      <Button size="lg" disabled className="self-start px-5">
        <ShoppingBag data-icon="inline-start" />
        Add to cart
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <QuantityInput value={qty} max={Math.max(1, room)} onChange={setQuantity} label="Quantity" />
        <Button
          size="lg"
          className="px-5 shadow-glow-pink"
          disabled={room === 0}
          onClick={() => {
            cartActions.add(variantId, qty);
            setAddedFor(variantId);
            setQuantity(1);
          }}
        >
          <ShoppingBag data-icon="inline-start" />
          Add to cart
        </Button>
      </div>
      <p className="min-h-5 text-sm" aria-live="polite">
        {addedFor === variantId ? (
          <span className="inline-flex items-center gap-1.5 text-primary">
            <Check className="size-4" /> Added to cart ·{" "}
            <Link href="/cart" className="text-neon-cyan hover:underline">
              View cart
            </Link>
          </span>
        ) : room === 0 && inCart > 0 ? (
          <span className="text-muted-foreground">You have the most you can order of this option in your cart.</span>
        ) : null}
      </p>
    </div>
  );
}
