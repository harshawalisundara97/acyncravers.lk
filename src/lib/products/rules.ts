import type { ProductAllowance } from "@/lib/subscriptions/rules";
import { slugify } from "@/lib/vendors/application";

/** URL slug for a product name (falls back to "product" when nothing ASCII is left). */
export function productSlugBase(name: string): string {
  const slug = slugify(name);
  return slug === "shop" && !/shop/i.test(name) ? "product" : slug;
}

/** `base`, or `base-2`, `base-3`… — the first one not in `taken` (slugs are unique per vendor). */
export function nextFreeSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * Creating or restoring a product or rental needs a free listing slot on the live plan
 * (products + rentals share `maxProducts`; archived ones don't count).
 */
export function limitError(allowance: ProductAllowance): string | null {
  if (allowance.max === 0) return "You need an active plan to add products or rentals.";
  if (allowance.remaining <= 0) {
    return `Your plan allows ${allowance.max} listings (products and rentals together). Archive one or upgrade your plan to add more.`;
  }
  return null;
}

// ---------- Featured slots (T-19) ----------

export type FeaturedAllowance = { max: number; used: number; remaining: number; over: number };

/** Featured slots on the live plan (`null` = no live plan → 0) vs. products currently featured. */
export function featuredAllowance(slots: number | null, used: number): FeaturedAllowance {
  const max = Math.max(0, slots ?? 0);
  return { max, used, remaining: Math.max(0, max - used), over: Math.max(0, used - max) };
}

type FeatureCandidate = { status: "DRAFT" | "ACTIVE" | "ARCHIVED"; hiddenAt: Date | null; isFeatured: boolean };

/** Why this product can't be featured (product-level reasons only), or `null`. */
export function productFeatureError(product: FeatureCandidate): string | null {
  if (product.isFeatured) return "This product is already featured.";
  if (product.hiddenAt) return "Hidden by the admin team, so it can't be featured.";
  if (product.status !== "ACTIVE") return "Only active products can be featured.";
  return null;
}

/** Why featuring is refused: unknown product, product state, or no free slot on the plan. */
export function featureError(product: FeatureCandidate | null, allowance: FeaturedAllowance): string | null {
  if (!product) return "Unknown product.";
  const productError = productFeatureError(product);
  if (productError) return productError;
  if (allowance.max === 0) return "Your current plan has no featured slots. Upgrade your plan to feature products.";
  if (allowance.remaining <= 0) {
    return `Your plan allows ${allowance.max} featured ${allowance.max === 1 ? "product" : "products"}. Unfeature one first.`;
  }
  return null;
}

/**
 * Keeps at most `slots` featured products per shop — the earliest featured ones — so a shop on a
 * smaller plan than when it featured never shows more than it pays for. Input order is preserved.
 */
export function capFeaturedPerShop<T extends { vendorId: string; featuredAt: Date | null; slots: number }>(items: T[]): T[] {
  const byEarliest = [...items].sort(
    (a, b) => (a.featuredAt?.getTime() ?? Infinity) - (b.featuredAt?.getTime() ?? Infinity),
  );
  const used = new Map<string, number>();
  const kept = new Set<T>();
  for (const item of byEarliest) {
    const n = used.get(item.vendorId) ?? 0;
    if (n >= item.slots) continue;
    used.set(item.vendorId, n + 1);
    kept.add(item);
  }
  return items.filter((item) => kept.has(item));
}

/** Public delivery URL of an image uploaded to Cloudinary (built server-side, never taken from the client). */
export function cloudinaryImageUrl(cloudName: string, img: { publicId: string; version: number | string; format: string }): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/v${img.version}/${img.publicId}.${img.format}`;
}
