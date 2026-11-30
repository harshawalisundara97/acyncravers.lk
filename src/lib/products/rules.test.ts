import { describe, expect, it } from "vitest";
import {
  capFeaturedPerShop,
  cloudinaryImageUrl,
  featureError,
  featuredAllowance,
  limitError,
  nextFreeSlug,
  productFeatureError,
  productSlugBase,
} from "./rules";

describe("featuredAllowance", () => {
  it("counts free and over-limit slots; no live plan is 0", () => {
    expect(featuredAllowance(2, 1)).toEqual({ max: 2, used: 1, remaining: 1, over: 0 });
    expect(featuredAllowance(2, 3)).toEqual({ max: 2, used: 3, remaining: 0, over: 1 });
    expect(featuredAllowance(null, 1)).toEqual({ max: 0, used: 1, remaining: 0, over: 1 });
  });
});

describe("featureError", () => {
  const active = { status: "ACTIVE" as const, hiddenAt: null, isFeatured: false };
  it("allows an active, unhidden product with a free slot", () =>
    expect(featureError(active, featuredAllowance(2, 1))).toBeNull());
  it("explains product-level refusals first", () => {
    expect(featureError(null, featuredAllowance(2, 0))).toBe("Unknown product.");
    expect(productFeatureError({ ...active, status: "DRAFT" })).toMatch(/Only active/);
    expect(productFeatureError({ ...active, status: "ARCHIVED" })).toMatch(/Only active/);
    expect(featureError({ ...active, hiddenAt: new Date() }, featuredAllowance(2, 0))).toMatch(/Hidden/);
    expect(featureError({ ...active, isFeatured: true }, featuredAllowance(0, 1))).toMatch(/already featured/);
  });
  it("refuses with no slots or a full plan", () => {
    expect(featureError(active, featuredAllowance(null, 0))).toMatch(/no featured slots/);
    expect(featureError(active, featuredAllowance(1, 1))).toMatch(/allows 1 featured product\. /);
    expect(featureError(active, featuredAllowance(6, 6))).toMatch(/allows 6 featured products/);
  });
});

describe("capFeaturedPerShop", () => {
  const at = (d: number) => new Date(Date.UTC(2026, 10, d));
  it("keeps each shop's earliest featured products up to its slots, in input order", () => {
    const items = [
      { id: "a3", vendorId: "a", featuredAt: at(3), slots: 2 },
      { id: "b1", vendorId: "b", featuredAt: at(4), slots: 6 },
      { id: "a2", vendorId: "a", featuredAt: at(2), slots: 2 },
      { id: "a1", vendorId: "a", featuredAt: at(1), slots: 2 },
      { id: "c1", vendorId: "c", featuredAt: at(1), slots: 0 },
      { id: "b0", vendorId: "b", featuredAt: null, slots: 6 },
    ];
    expect(capFeaturedPerShop(items).map((i) => i.id)).toEqual(["b1", "a2", "a1", "b0"]);
  });
});

describe("productSlugBase", () => {
  it("slugifies the name", () => expect(productSlugBase("Neon LED Tee!")).toBe("neon-led-tee"));
  it("falls back to 'product' for non-ASCII names", () => expect(productSlugBase("ටී ෂර්ට්")).toBe("product"));
  it("keeps a real 'shop' slug", () => expect(productSlugBase("Shop")).toBe("shop"));
});

describe("nextFreeSlug", () => {
  it("returns the base when free", () => expect(nextFreeSlug("tee", ["tee-shirt"])).toBe("tee"));
  it("appends the first free number", () => expect(nextFreeSlug("tee", ["tee", "tee-2", "tee-4"])).toBe("tee-3"));
});

describe("limitError", () => {
  it("blocks without a live plan", () => expect(limitError({ max: 0, used: 0, remaining: 0 })).toMatch(/active plan/));
  it("blocks when the plan is full", () => expect(limitError({ max: 20, used: 20, remaining: 0 })).toMatch(/allows 20/));
  it("allows with a free slot", () => expect(limitError({ max: 20, used: 19, remaining: 1 })).toBeNull());
});

describe("cloudinaryImageUrl", () => {
  it("builds the public delivery URL", () =>
    expect(cloudinaryImageUrl("demo", { publicId: "acyncravers/products/u1/a", version: 7, format: "png" })).toBe(
      "https://res.cloudinary.com/demo/image/upload/v7/acyncravers/products/u1/a.png",
    ));
});
