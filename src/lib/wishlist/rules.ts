/** Most products one account can keep saved. */
export const MAX_WISHLIST_ITEMS = 100;

export function wishlistFull(count: number): boolean {
  return count >= MAX_WISHLIST_ITEMS;
}

export type WishlistEntry<P> =
  | { productId: string; savedAt: Date; available: true; product: P }
  | { productId: string; savedAt: Date; available: false; name: string };

/**
 * Joins the user's saved items (newest first) with the products that are on the storefront
 * right now. Anything not in `visible` (draft, archived, hidden, lapsed shop) becomes an
 * unavailable entry with its name only — never a link or a price.
 */
export function wishlistEntries<P extends { id: string }>(
  items: { productId: string; createdAt: Date; product: { name: string } }[],
  visible: P[],
): WishlistEntry<P>[] {
  const byId = new Map(visible.map((p) => [p.id, p]));
  return items.map((item) => {
    const product = byId.get(item.productId);
    return product
      ? { productId: item.productId, savedAt: item.createdAt, available: true, product }
      : { productId: item.productId, savedAt: item.createdAt, available: false, name: item.product.name };
  });
}

/** "3 saved items" */
export function savedCountLabel(count: number): string {
  return `${count} saved ${count === 1 ? "item" : "items"}`;
}
