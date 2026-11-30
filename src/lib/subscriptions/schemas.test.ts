import { describe, expect, it } from "vitest";
import { planSchema, rejectPaymentSchema } from "./schemas";

const base = { name: "Basic", slug: "basic", price: "1500", maxProducts: "20", featuredSlots: "0", sortOrder: "1", isActive: "on" };

describe("planSchema", () => {
  it("converts the LKR price to integer cents", () => {
    expect(planSchema.parse(base)).toEqual({
      name: "Basic",
      slug: "basic",
      price: 150000,
      maxProducts: 20,
      featuredSlots: 0,
      sortOrder: 1,
      isActive: true,
    });
    expect(planSchema.parse({ ...base, price: "1499.99" }).price).toBe(149999);
  });
  it("treats a missing checkbox as inactive", () => {
    expect(planSchema.parse({ ...base, isActive: null }).isActive).toBe(false);
  });
  it("rejects bad prices, slugs and counts", () => {
    expect(planSchema.safeParse({ ...base, price: "-1" }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, price: "12.345" }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, slug: "Bad Slug" }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, maxProducts: "-5" }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, maxProducts: "2.5" }).success).toBe(false);
  });
});

describe("rejectPaymentSchema", () => {
  it("requires a reason", () => {
    expect(rejectPaymentSchema.safeParse({ id: "p1", reason: "  " }).success).toBe(false);
    expect(rejectPaymentSchema.safeParse({ id: "p1", reason: "Amount does not match" }).success).toBe(true);
  });
});
