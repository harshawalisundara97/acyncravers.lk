import { matchEveryWord } from "@/lib/search";
import { visibleVendorWhere } from "@/lib/subscriptions/rules";
import { slugify } from "@/lib/vendors/application";

/** Rentals per public listing page. */
export const RENTAL_PAGE_SIZE = 24;
/** Rentals shown on a shop page. */
export const SHOP_RENTALS_SHOWN = 8;
const MAX_PAGE = 500;

/** URL slug for a rental name (falls back to "rental" when nothing ASCII is left). */
export function rentalSlugBase(name: string): string {
  const slug = slugify(name);
  return slug === "shop" && !/shop/i.test(name) ? "rental" : slug;
}

/** Prisma `where` for publicly visible rentals: ACTIVE, not hidden by an admin, from an approved shop with a live subscription. */
export function visibleRentalWhere(now: Date) {
  // Demo shops (not real sellers) never show rentals, so nothing can be booked from them.
  return { status: "ACTIVE" as const, hiddenAt: null, vendor: { ...visibleVendorWhere(now), isDemo: false } };
}

export type RentalFilters = { q?: string; page: number };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** `?q=&page=` from the URL; bad values are dropped so a hand-edited URL still works. */
export function parseRentalFilters(raw: Record<string, string | string[] | undefined>): RentalFilters {
  const q = first(raw.q)?.trim().slice(0, 100) || undefined;
  const n = Number(first(raw.page));
  const page = Number.isInteger(n) && n >= 1 && n <= MAX_PAGE ? n : 1;
  return { q, page };
}

/** Public rental listing `where`: always visible rentals, narrowed by the search text. */
export function rentalListWhere(filters: RentalFilters, now: Date) {
  const where = visibleRentalWhere(now);
  if (!filters.q) return where;
  return { ...where, AND: matchEveryWord<object>(filters.q, (contains) => [{ name: contains }, { description: contains }, { vendor: { shopName: contains } }]) };
}

/** A visible rental by shop + rental slug. */
export function visibleRentalBySlugWhere(vendorSlug: string, rentalSlug: string, now: Date) {
  const where = visibleRentalWhere(now);
  return { ...where, slug: rentalSlug, vendor: { ...where.vendor, slug: vendorSlug } };
}

export function rentalPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / RENTAL_PAGE_SIZE));
}

/** `/rentals` URL keeping the search, with page 1 left out. */
export function rentalsHref(filters: RentalFilters, page = filters.page): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/rentals?${qs}` : "/rentals";
}

export function rentalHref(r: { slug: string; vendor: { slug: string } }): string {
  return `/rentals/${r.vendor.slug}/${r.slug}`;
}

/** "3 available" / "1 available". */
export function quantityLabel(quantity: number): string {
  return `${quantity} available`;
}
