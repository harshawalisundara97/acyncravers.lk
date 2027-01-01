import { z } from "zod";
import { matchEveryWord } from "@/lib/search";
import { visibleProductWhere, visibleVendorWhere } from "@/lib/subscriptions/rules";

/** Products per storefront page. */
export const PAGE_SIZE = 24;
/** Highest page number accepted from the URL (keeps `skip` bounded). */
const MAX_PAGE = 500;

export const SORTS = {
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  name: "Name",
} as const;
export type Sort = keyof typeof SORTS;

export type StorefrontFilters = {
  q?: string;
  category?: string;
  vendor?: string;
  /** Inclusive bounds in LKR cents. */
  minCents?: number;
  maxCents?: number;
  sort: Sort;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,80}$/);
/** Whole or decimal LKR in the URL (e.g. "1500" or "1500.50") → integer cents. */
const lkr = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,2})?$/)
  .transform((s) => Math.round(Number(s) * 100));
const page = z.coerce.number().int().min(1).max(MAX_PAGE);

function pick<T>(schema: z.ZodType<T>, value: string | undefined): T | undefined {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Reads storefront filters from search params. Invalid values are dropped (not errors) so a
 * hand-edited URL still shows results; min/max are swapped when reversed.
 */
export function parseStorefrontFilters(raw: RawParams): StorefrontFilters {
  const q = first(raw.q)?.trim().slice(0, 100) || undefined;
  let minCents = pick(lkr, first(raw.min));
  let maxCents = pick(lkr, first(raw.max));
  if (minCents !== undefined && maxCents !== undefined && minCents > maxCents) {
    [minCents, maxCents] = [maxCents, minCents];
  }
  const sortRaw = first(raw.sort);
  const sort: Sort = sortRaw && Object.hasOwn(SORTS, sortRaw) ? (sortRaw as Sort) : "newest";
  return {
    q,
    category: pick(slug, first(raw.category)),
    vendor: pick(slug, first(raw.vendor)),
    minCents,
    maxCents,
    sort,
    page: pick(page, first(raw.page)) ?? 1,
  };
}

/**
 * Prisma `where` for a storefront listing: always limited to publicly visible products
 * (ACTIVE, from an APPROVED vendor with a live subscription), then narrowed by the filters.
 * A category filter also matches its sub-categories. The price filter matches when any
 * purchasable option (variant override, or the base price for variants without one) is in range.
 */
export function productListWhere(filters: StorefrontFilters, now: Date) {
  const and: object[] = [];
  if (filters.q) {
    and.push(...matchEveryWord<object>(filters.q, (contains) => [{ name: contains }, { description: contains }, { vendor: { shopName: contains } }]));
  }
  if (filters.category) {
    and.push({ category: { OR: [{ slug: filters.category }, { parent: { slug: filters.category } }] } });
  }
  if (filters.minCents !== undefined || filters.maxCents !== undefined) {
    const range = {
      ...(filters.minCents !== undefined && { gte: filters.minCents }),
      ...(filters.maxCents !== undefined && { lte: filters.maxCents }),
    };
    and.push({
      OR: [
        { priceCents: range, variants: { some: { priceCents: null } } },
        { variants: { some: { priceCents: range } } },
      ],
    });
  }
  return {
    ...visibleProductWhere(now),
    vendor: { ...visibleVendorWhere(now), ...(filters.vendor && { slug: filters.vendor }) },
    ...(and.length > 0 && { AND: and }),
  };
}

/** Sort order for a listing (price sorts use the product's base price). Ties break on id for stable paging. */
export function productListOrderBy(sort: Sort) {
  const primary = {
    newest: { createdAt: "desc" as const },
    "price-asc": { priceCents: "asc" as const },
    "price-desc": { priceCents: "desc" as const },
    name: { name: "asc" as const },
  }[sort];
  return [primary, { id: "asc" as const }];
}

/** Prisma `where` for one publicly visible product, addressed by vendor slug + product slug. */
export function visibleProductBySlugWhere(vendorSlug: string, productSlug: string, now: Date) {
  return { ...visibleProductWhere(now), slug: productSlug, vendor: { ...visibleVendorWhere(now), slug: vendorSlug } };
}

/** Variant price, falling back to the product's base price (integer LKR cents). */
export function effectivePriceCents(basePriceCents: number, variant: { priceCents: number | null }): number {
  return variant.priceCents ?? basePriceCents;
}

/** Lowest and highest price across a product's variants (base price when it has none). */
export function priceRange(basePriceCents: number, variants: { priceCents: number | null }[]) {
  if (variants.length === 0) return { min: basePriceCents, max: basePriceCents };
  const prices = variants.map((v) => effectivePriceCents(basePriceCents, v));
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** "M / Black", "M", "Black" or "Standard" for a variant without options. */
export function variantLabel(v: { size: string | null; colour: string | null }): string {
  return [v.size, v.colour].filter(Boolean).join(" / ") || "Standard";
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** Cents → the LKR value used in a price URL param / input ("1500" or "1500.5"). */
export function centsToLkrParam(cents: number): string {
  return String(cents / 100);
}

/**
 * Listing URL that keeps the current filters, with overrides applied (`undefined` removes a key).
 * Defaults (sort=newest, page=1) are left out to keep URLs short.
 */
export function storefrontHref(
  basePath: string,
  filters: StorefrontFilters,
  overrides: Partial<StorefrontFilters> = {},
): string {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.category) params.set("category", f.category);
  if (f.vendor) params.set("vendor", f.vendor);
  if (f.minCents !== undefined) params.set("min", centsToLkrParam(f.minCents));
  if (f.maxCents !== undefined) params.set("max", centsToLkrParam(f.maxCents));
  if (f.sort && f.sort !== "newest") params.set("sort", f.sort);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Plain-text summary for meta descriptions (≤ 160 chars, whitespace collapsed). */
export function metaDescription(text: string | null | undefined, fallback: string): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length <= 160 ? clean : `${clean.slice(0, 159).trimEnd()}…`;
}
