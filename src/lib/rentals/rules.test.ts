import { describe, expect, it } from "vitest";
import { visibleVendorWhere } from "@/lib/subscriptions/rules";
import {
  parseRentalFilters,
  rentalHref,
  rentalListWhere,
  rentalPageCount,
  rentalSlugBase,
  rentalsHref,
  visibleRentalBySlugWhere,
  visibleRentalWhere,
} from "./rules";

const now = new Date("2026-11-27T10:00:00Z");

describe("visibleRentalWhere", () => {
  it("only ACTIVE rentals of visible shops", () => {
    expect(visibleRentalWhere(now)).toEqual({ status: "ACTIVE", hiddenAt: null, vendor: { ...visibleVendorWhere(now), isDemo: false } });
  });

  it("keeps visibility when looking up by slugs", () => {
    expect(visibleRentalBySlugWhere("neon-hub", "par-lights", now)).toEqual({
      status: "ACTIVE",
      hiddenAt: null,
      slug: "par-lights",
      vendor: { ...visibleVendorWhere(now), isDemo: false, slug: "neon-hub" },
    });
  });
});

describe("rentalListWhere", () => {
  it("is the visibility filter without a search", () => {
    expect(rentalListWhere({ page: 1 }, now)).toEqual(visibleRentalWhere(now));
  });

  it("adds a case-insensitive search on name, description and shop", () => {
    const where = rentalListWhere({ q: "LED", page: 1 }, now);
    expect(where).toMatchObject(visibleRentalWhere(now));
    expect(where).toHaveProperty("AND", [
      {
        OR: [
          { name: { contains: "LED", mode: "insensitive" } },
          { description: { contains: "LED", mode: "insensitive" } },
          { vendor: { shopName: { contains: "LED", mode: "insensitive" } } },
        ],
      },
    ]);
  });
});

describe("parseRentalFilters", () => {
  it("reads q and page", () => expect(parseRentalFilters({ q: " fog ", page: "3" })).toEqual({ q: "fog", page: 3 }));
  it("drops bad values", () => {
    expect(parseRentalFilters({ q: "  ", page: "-1" })).toEqual({ q: undefined, page: 1 });
    expect(parseRentalFilters({ page: "9999" }).page).toBe(1);
    expect(parseRentalFilters({ page: "1.5" }).page).toBe(1);
    expect(parseRentalFilters({ q: ["a", "b"] }).q).toBe("a");
  });
  it("caps the search length", () => expect(parseRentalFilters({ q: "x".repeat(200) }).q).toHaveLength(100));
});

describe("links and slugs", () => {
  it("builds rental and listing URLs", () => {
    expect(rentalHref({ slug: "par-lights", vendor: { slug: "neon-hub" } })).toBe("/rentals/neon-hub/par-lights");
    expect(rentalsHref({ page: 1 })).toBe("/rentals");
    expect(rentalsHref({ q: "fog machine", page: 1 }, 2)).toBe("/rentals?q=fog+machine&page=2");
  });
  it("counts pages", () => {
    expect(rentalPageCount(0)).toBe(1);
    expect(rentalPageCount(25)).toBe(2);
  });
  it("slugifies names, falling back to 'rental'", () => {
    expect(rentalSlugBase("LED Par Lights x4")).toBe("led-par-lights-x4");
    expect(rentalSlugBase("සිංහල")).toBe("rental");
  });
});
