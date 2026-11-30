"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { itemCount } from "@/lib/cart/cart";
import { useCart } from "@/lib/cart/use-cart";

/** Header cart icon with the number of items in the browser cart. */
export function CartLink() {
  const { items } = useCart();
  const count = itemCount(items);
  return (
    <Link
      href="/cart"
      aria-label={count > 0 ? `Cart, ${count} item${count === 1 ? "" : "s"}` : "Cart"}
      className="relative rounded-md p-2 text-muted-foreground transition-colors hover:text-neon-cyan"
    >
      <ShoppingBag className="size-5" />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
