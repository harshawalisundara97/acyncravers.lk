import { describe, expect, it } from "vitest";
import { MAX_WISHLIST_ITEMS, savedCountLabel, wishlistEntries, wishlistFull } from "./rules";

describe("wishlistFull", () => {
  it("allows saving until the cap is reached", () => {
    expect(wishlistFull(MAX_WISHLIST_ITEMS - 1)).toBe(false);
    expect(wishlistFull(MAX_WISHLIST_ITEMS)).toBe(true);
  });
});

describe("wishlistEntries", () => {
  const a = new Date("2026-11-27T10:00:00Z");
  const b = new Date("2026-11-26T10:00:00Z");
  const items = [
    { productId: "p1", createdAt: a, product: { name: "Glow stick" } },
    { productId: "p2", createdAt: b, product: { name: "Archived hat" } },
  ];

  it("keeps saved order and marks products off the storefront as unavailable (name only)", () => {
    const visible = [{ id: "p1", name: "Glow stick", priceCents: 50000 }];
    expect(wishlistEntries(items, visible)).toEqual([
      { productId: "p1", savedAt: a, available: true, product: visible[0] },
      { productId: "p2", savedAt: b, available: false, name: "Archived hat" },
    ]);
  });

  it("treats every item as unavailable when nothing is visible", () => {
    expect(wishlistEntries(items, []).every((e) => !e.available)).toBe(true);
  });
});

describe("savedCountLabel", () => {
  it("pluralises", () => {
    expect(savedCountLabel(1)).toBe("1 saved item");
    expect(savedCountLabel(3)).toBe("3 saved items");
  });
});
