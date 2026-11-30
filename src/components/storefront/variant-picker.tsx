"use client";

import { useState } from "react";
import { AddToCart } from "@/components/cart/add-to-cart";
import { effectivePriceCents, variantLabel } from "@/lib/storefront/catalog";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

type Variant = { id: string; size: string | null; colour: string | null; priceCents: number | null; stock: number };

/**
 * Option picker for a product's variants: shows the chosen option's price and stock.
 * Starts on the first option in stock.
 */
export function VariantPicker({ basePriceCents, variants }: { basePriceCents: number; variants: Variant[] }) {
  const [selectedId, setSelectedId] = useState(() => (variants.find((v) => v.stock > 0) ?? variants[0])?.id);
  const selected = variants.find((v) => v.id === selectedId) ?? variants[0];
  const price = selected ? effectivePriceCents(basePriceCents, selected) : basePriceCents;
  const showOptions = variants.length > 1 || (selected && (selected.size || selected.colour));

  return (
    <div className="flex flex-col gap-5">
      <p className="font-heading text-2xl font-bold text-neon-lime" aria-live="polite">
        {formatLkr(price)}
      </p>

      {showOptions && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Option</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const active = v.id === selected?.id;
              return (
                <label
                  key={v.id}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-2 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    active ? "border-neon-cyan text-neon-cyan" : "border-border hover:border-neon-cyan/60",
                    v.stock === 0 && "text-muted-foreground line-through",
                  )}
                >
                  <input
                    type="radio"
                    name="variant"
                    value={v.id}
                    checked={active}
                    onChange={() => setSelectedId(v.id)}
                    className="sr-only"
                  />
                  {variantLabel(v)}
                  {v.stock === 0 && <span className="sr-only"> (sold out)</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <p className={cn("text-sm", selected && selected.stock > 0 ? "text-primary" : "text-destructive")} aria-live="polite">
        {selected && selected.stock > 0
          ? selected.stock <= 5
            ? `Only ${selected.stock} left`
            : "In stock"
          : "Sold out"}
      </p>

      {selected && <AddToCart key={selected.id} variantId={selected.id} stock={selected.stock} />}
    </div>
  );
}
