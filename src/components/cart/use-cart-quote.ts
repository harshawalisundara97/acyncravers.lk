"use client";

import { useEffect, useState } from "react";
import type { CartItem } from "@/lib/cart/cart";
import { quoteCart, type QuoteResult } from "@/lib/checkout/actions";

/** Server-priced view of the browser cart (and optional coupon); re-fetched whenever either changes. */
export function useCartQuote(items: CartItem[], hydrated: boolean, couponCode: string | null = null) {
  const [result, setResult] = useState<{ key: string; quote: QuoteResult } | null>(null);
  const key = JSON.stringify([items, couponCode]);

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    const [cart, code] = JSON.parse(key) as [CartItem[], string | null];
    quoteCart(cart, code)
      .then((quote) => active && setResult({ key, quote }))
      .catch(() => active && setResult({ key, quote: { ok: false, error: "Could not load your cart. Try again." } }));
    return () => {
      active = false;
    };
  }, [key, hydrated]);

  const current = result?.key === key ? result.quote : null;
  return { quote: current ?? result?.quote ?? null, loading: !hydrated || current === null };
}
