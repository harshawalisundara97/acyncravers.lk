import { z } from "zod";

/**
 * Cart contents kept in the browser (localStorage): only variant ids and quantities.
 * Prices, names and stock are always re-read on the server (`quoteCart`, `placeCodOrder`).
 */

export const MAX_LINE_QUANTITY = 20;
export const MAX_CART_LINES = 50;

export const cartItemSchema = z.object({
  variantId: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const cartItemsSchema = z
  .array(cartItemSchema)
  .min(1, { error: "Your cart is empty." })
  .max(MAX_CART_LINES, { error: `A cart can hold up to ${MAX_CART_LINES} items.` });

const clampQuantity = (q: number) => Math.min(MAX_LINE_QUANTITY, Math.max(0, Math.floor(q)));

/** Add `quantity` of a variant, merging with an existing line (capped per line). */
export function addItem(items: CartItem[], variantId: string, quantity: number): CartItem[] {
  const existing = items.find((i) => i.variantId === variantId);
  if (existing) return setQuantity(items, variantId, existing.quantity + quantity);
  const q = clampQuantity(quantity);
  if (q === 0 || items.length >= MAX_CART_LINES) return items;
  return [...items, { variantId, quantity: q }];
}

/** Set a line's quantity; 0 removes it. */
export function setQuantity(items: CartItem[], variantId: string, quantity: number): CartItem[] {
  const q = clampQuantity(quantity);
  if (q === 0) return removeItem(items, variantId);
  return items.map((i) => (i.variantId === variantId ? { ...i, quantity: q } : i));
}

export function removeItem(items: CartItem[], variantId: string): CartItem[] {
  return items.filter((i) => i.variantId !== variantId);
}

export function itemCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0);
}

/** Parse stored JSON leniently: drop invalid lines, merge duplicates. Never throws. */
export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  let items: CartItem[] = [];
  for (const entry of data) {
    const parsed = cartItemSchema.safeParse(entry);
    if (parsed.success) items = addItem(items, parsed.data.variantId, parsed.data.quantity);
  }
  return items;
}
