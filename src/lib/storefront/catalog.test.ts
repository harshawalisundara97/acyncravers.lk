import { describe, expect, it } from "vitest";
import { visibleProductWhere, visibleVendorWhere } from "@/lib/subscriptions/rules";
import {
  metaDescription,
  pageCount,
  parseStorefrontFilters,
  priceRange,
  productListOrderBy,
  productListWhere,
  storefrontHref,
  variantLabel,
  visibleProductBySlugWhere,
  type StorefrontFilters,
} from "./catalog";

const now = new Date("2026-11-25T12:00:00Z");
const base: StorefrontFilters = { sort: "newest", page: 1 };

describe("parseStorefrontFilters", () => {
  it("defaults to newest, page 1, no filters", () => {
    expect(parseStorefrontFilters({})).toEqual({ sort: "newest", page: 1 });
  });

  it("reads all filters and converts LKR to integer cents", () => {
    expect(
      parseStorefrontFilters({ q: "  glow ", category: "T-Shirts", vendor: "neon-hub", min: "1500", max: "2500.50", sort: "price-asc", page: "3" }),
    ).toEqual({ q: "glow", category: "t-shirts", vendor: "neon-hub", minCents: 150000, maxCents: 250050, sort: "price-asc", page: 3 });
  });

  it("drops invalid values instead of failing", () => {
    expect(
      parseStorefrontFilters({ q: "   ", category: "../x", vendor: "a b", min: "-5", max: "abc", sort: "__proto__", page: "0" }),
    ).toEqual({ sort: "newest", page: 1 });
    expect(parseStorefrontFilters({ page: "99999" }).page).toBe(1);
    expect(parseStorefrontFilters({ sort: "toString" }).sort).toBe("newest");
  });

  it("swaps a reversed price range and uses the first of repeated params", () => {
    expect(parseStorefrontFilters({ min: "500", max: "100" })).toMatchObject({ minCents: 10000, maxCents: 50000 });
    expect(parseStorefrontFilters({ category: ["hand-fans", "t-shirts"] }).category).toBe("hand-fans");
  });

  it("caps the search text", () => {
    expect(parseStorefrontFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
  });
});

describe("productListWhere", () => {
  it("always restricts to visible products of visible vendors", () => {
    expect(productListWhere(base, now)).toEqual(visibleProductWhere(now));
  });

  it("keeps vendor visibility when filtering by shop", () => {
    const where = productListWhere({ ...base, vendor: "neon-hub" }, now);
    expect(where.status).toBe("ACTIVE");
    expect(where.vendor).toEqual({ ...visibleVendorWhere(now), slug: "neon-hub" });
  });

  it("adds search, category (incl. sub-categories) and price filters", () => {
    const where = productListWhere({ ...base, q: "led", category: "glow", minCents: 1000, maxCents: 5000 }, now);
    expect(where).toMatchObject(visibleProductWhere(now));
    const contains = { contains: "led", mode: "insensitive" };
    const range = { gte: 1000, lte: 5000 };
    expect(where.AND).toEqual([
      { OR: [{ name: contains }, { description: contains }, { vendor: { shopName: contains } }] },
      { category: { OR: [{ slug: "glow" }, { parent: { slug: "glow" } }] } },
      {
        OR: [
          { priceCents: range, variants: { some: { priceCents: null } } },
          { variants: { some: { priceCents: range } } },
        ],
      },
    ]);
  });

  it("supports a one-sided price range", () => {
    const where = productListWhere({ ...base, minCents: 1000 }, now);
    expect(where.AND).toEqual([
      {
        OR: [
          { priceCents: { gte: 1000 }, variants: { some: { priceCents: null } } },
          { variants: { some: { priceCents: { gte: 1000 } } } },
        ],
      },
    ]);
  });
});

describe("visibleProductBySlugWhere", () => {
  it("needs both slugs and full visibility", () => {
    expect(visibleProductBySlugWhere("neon-hub", "glow-stick", now)).toEqual({
      status: "ACTIVE",
      hiddenAt: null,
      slug: "glow-stick",
      vendor: { ...visibleVendorWhere(now), slug: "neon-hub" },
    });
  });
});

describe("productListOrderBy", () => {
  it("maps sorts and breaks ties on id", () => {
    expect(productListOrderBy("newest")).toEqual([{ createdAt: "desc" }, { id: "asc" }]);
    expect(productListOrderBy("price-asc")).toEqual([{ priceCents: "asc" }, { id: "asc" }]);
    expect(productListOrderBy("price-desc")).toEqual([{ priceCents: "desc" }, { id: "asc" }]);
    expect(productListOrderBy("name")).toEqual([{ name: "asc" }, { id: "asc" }]);
  });
});

describe("prices and labels", () => {
  it("uses variant overrides and the base price otherwise", () => {
    expect(priceRange(1000, [{ priceCents: null }, { priceCents: 1500 }, { priceCents: 800 }])).toEqual({ min: 800, max: 1500 });
    expect(priceRange(1000, [])).toEqual({ min: 1000, max: 1000 });
  });

  it("labels variants", () => {
    expect(variantLabel({ size: "M", colour: "Black" })).toBe("M / Black");
    expect(variantLabel({ size: null, colour: "Pink" })).toBe("Pink");
    expect(variantLabel({ size: null, colour: null })).toBe("Standard");
  });
});

describe("pagination and links", () => {
  it("counts pages (at least one)", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(24)).toBe(1);
    expect(pageCount(25)).toBe(2);
  });

  it("keeps filters in links and leaves out defaults", () => {
    const f: StorefrontFilters = { q: "glow & led", category: "t-shirts", minCents: 150050, sort: "price-asc", page: 2 };
    expect(storefrontHref("/shop", f, { page: 3 })).toBe("/shop?q=glow+%26+led&category=t-shirts&min=1500.5&sort=price-asc&page=3");
    expect(storefrontHref("/shop", f, { page: 1, sort: "newest", q: undefined, category: undefined, minCents: undefined })).toBe("/shop");
  });
});

describe("metaDescription", () => {
  it("collapses whitespace, truncates to 160 chars and falls back", () => {
    expect(metaDescription("  Bright\n\nglow  sticks ", "x")).toBe("Bright glow sticks");
    expect(metaDescription(null, "fallback")).toBe("fallback");
    const long = metaDescription("a".repeat(300), "x");
    expect(long).toHaveLength(160);
    expect(long.endsWith("…")).toBe(true);
  });
});
