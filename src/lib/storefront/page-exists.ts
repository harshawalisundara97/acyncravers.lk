import { db } from "@/lib/db";
import { visibleEventWhere } from "@/lib/events/rules";
import { visibleRentalBySlugWhere } from "@/lib/rentals/rules";
import { visibleVendorWhere } from "@/lib/subscriptions/rules";
import { visibleProductBySlugWhere } from "./catalog";

const select = { id: true } as const;

/** The public record a storefront address points at; undefined when the address is not one of these pages. */
function findRecord([section, first, second, ...rest]: string[], now: Date): PromiseLike<{ id: string } | null> | undefined {
  if (!first || rest.length > 0) return undefined;
  if (second) {
    if (section === "shop") return db.product.findFirst({ where: visibleProductBySlugWhere(first, second, now), select });
    if (section === "rentals") return db.rentalItem.findFirst({ where: visibleRentalBySlugWhere(first, second, now), select });
    return undefined;
  }
  if (section === "shop") return db.vendor.findFirst({ where: { ...visibleVendorWhere(now), slug: first }, select });
  if (section === "categories") return db.category.findUnique({ where: { slug: first }, select });
  if (section === "events") return db.event.findFirst({ where: { ...visibleEventWhere(), slug: first }, select });
  return undefined;
}

/**
 * Whether a shop, product, category, event or rental address has nothing public behind it. Used by `src/proxy.ts`
 * to answer 404: with Cache Components a page's 200 is sent before its own lookup runs (TASK-004).
 */
export async function isMissingStorefrontPage(pathname: string, now = new Date()): Promise<boolean> {
  try {
    const record = findRecord(pathname.split("/").filter(Boolean).map(decodeURIComponent), now);
    return record !== undefined && (await record) === null;
  } catch {
    // Malformed address or database trouble: let the page handle (and log) it.
    return false;
  }
}
