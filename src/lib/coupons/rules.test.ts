import { describe, expect, it } from "vitest";
import { applyCoupon, buildOrderPlan, type PricedVariant } from "@/lib/checkout/rules";
import {
  allocateDiscount,
  couponStatus,
  couponUnusableReason,
  couponValueLabel,
  discountOn,
  expiryFromDate,
  splitFixed,
  type CouponRow,
} from "./rules";
import { couponCodeSchema, couponSchema } from "./schemas";

const now = new Date("2026-11-27T10:00:00Z");

function coupon(over: Partial<CouponRow> = {}): CouponRow {
  return {
    id: "c1",
    code: "GLOW10",
    vendorId: null,
    type: "PERCENT",
    value: 10,
    expiresAt: null,
    usageLimit: null,
    usedCount: 0,
    isActive: true,
    ...over,
  };
}

describe("discountOn", () => {
  it("rounds percent down to the cent and caps fixed at the subtotal", () => {
    expect(discountOn("PERCENT", 15, 333_33)).toBe(49_99); // 4999.95 cents → 4999
    expect(discountOn("PERCENT", 100, 500_00)).toBe(500_00);
    expect(discountOn("FIXED", 700_00, 500_00)).toBe(500_00);
    expect(discountOn("FIXED", 200_00, 500_00)).toBe(200_00);
    expect(discountOn("FIXED", 200_00, 0)).toBe(0);
  });
});

describe("splitFixed", () => {
  it("splits by subtotal and always adds up exactly", () => {
    expect(splitFixed(100_00, [1000_00, 300_00])).toEqual([76_92, 23_08]);
    const cases: [number, number[]][] = [
      [1, [1, 1, 1]],
      [100, [333, 333, 334]],
      [999_99, [123_45, 678_90, 1_00]],
      [10_00, [1, 1]], // more than the cart: capped at the total
    ];
    for (const [amount, subs] of cases) {
      const shares = splitFixed(amount, subs);
      const total = subs.reduce((s, n) => s + n, 0);
      expect(shares.reduce((s, n) => s + n, 0)).toBe(Math.min(amount, total));
      shares.forEach((share, i) => {
        expect(Number.isInteger(share)).toBe(true);
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(subs[i]);
      });
    }
  });
});

describe("allocateDiscount", () => {
  const parts = [
    { vendorId: "v1", subtotalCents: 1000_00 },
    { vendorId: "v2", subtotalCents: 300_00 },
  ];

  it("gives a shop coupon only to that shop's part", () => {
    expect(allocateDiscount(coupon({ vendorId: "v2", type: "FIXED", value: 500_00 }), parts)).toEqual([0, 300_00]);
    expect(allocateDiscount(coupon({ vendorId: "v9" }), parts)).toBeNull();
  });

  it("spreads an admin coupon over every part", () => {
    expect(allocateDiscount(coupon(), parts)).toEqual([100_00, 30_00]);
    expect(allocateDiscount(coupon({ type: "FIXED", value: 130_00 }), parts)).toEqual([100_00, 30_00]);
    expect(allocateDiscount(coupon(), [])).toBeNull();
  });
});

describe("coupon usability", () => {
  it("reports inactive, expired and used-up coupons", () => {
    expect(couponUnusableReason(coupon(), now)).toBeNull();
    expect(couponUnusableReason(coupon({ isActive: false }), now)).toMatch(/no longer active/);
    expect(couponUnusableReason(coupon({ expiresAt: now }), now)).toMatch(/expired/);
    expect(couponUnusableReason(coupon({ expiresAt: new Date(now.getTime() + 1) }), now)).toBeNull();
    expect(couponUnusableReason(coupon({ usageLimit: 3, usedCount: 3 }), now)).toMatch(/fully used/);
    expect(couponStatus(coupon({ usageLimit: 3, usedCount: 2 }), now)).toBe("active");
  });

  it("labels values", () => {
    expect(couponValueLabel("PERCENT", 15)).toBe("15% off");
    expect(couponValueLabel("FIXED", 500_00)).toBe("LKR 500.00 off");
  });
});

describe("expiryFromDate", () => {
  it("is the end of that day in Sri Lanka time and rejects impossible dates", () => {
    expect(expiryFromDate("2026-12-31")?.toISOString()).toBe("2026-12-31T18:29:59.999Z");
    expect(expiryFromDate("2026-02-30")).toBeNull();
    expect(expiryFromDate("31/12/2026")).toBeNull();
  });
});

describe("couponSchema", () => {
  const base = { code: " glow-10 ", type: "PERCENT", value: "10", expiresOn: "", usageLimit: "" };

  it("normalises the code and converts values", () => {
    expect(couponSchema.parse(base)).toEqual({ code: "GLOW-10", type: "PERCENT", value: 10, expiresAt: null, usageLimit: null });
    expect(couponSchema.parse({ ...base, type: "FIXED", value: "499.50", usageLimit: "25", expiresOn: "2026-12-31" })).toMatchObject({
      value: 499_50,
      usageLimit: 25,
      expiresAt: new Date("2026-12-31T18:29:59.999Z"),
    });
  });

  it.each([
    [{ code: "ab" }, /3–20/],
    [{ code: "BAD CODE" }, /3–20/],
    [{ value: "0" }, /1 to 100/],
    [{ value: "101" }, /1 to 100/],
    [{ value: "12.5" }, /1 to 100/],
    [{ type: "FIXED", value: "0" }, /more than zero/],
    [{ type: "FIXED", value: "-5" }, /enter LKR/],
    [{ usageLimit: "0" }, /1–100,000/],
    [{ usageLimit: "2.5" }, /whole number/],
    [{ expiresOn: "2026-13-01" }, /valid expiry/],
    [{ type: "BOGO" }, /percent or fixed/],
  ])("rejects %o", (patch, message) => {
    const result = couponSchema.safeParse({ ...base, ...patch });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(message);
  });

  it("accepts customer codes case-insensitively", () => {
    expect(couponCodeSchema.parse("  summer-26 ")).toBe("SUMMER-26");
  });
});

describe("applyCoupon (checkout plan)", () => {
  function variant(id: string, vendorId: string, priceCents: number): PricedVariant {
    return {
      id,
      size: null,
      colour: null,
      priceCents: null,
      stock: 10,
      product: { id: `p-${id}`, name: id, slug: id, priceCents, imageUrl: null, vendor: { id: vendorId, shopName: vendorId, slug: vendorId } },
    };
  }
  const plan = buildOrderPlan(
    [
      { variantId: "a", quantity: 3 },
      { variantId: "b", quantity: 1 },
    ],
    [variant("a", "v1", 333_33), variant("b", "v2", 300_00)],
  );

  it("sets per-shop discounts and totals in integer cents (never touching shipping)", () => {
    const result = applyCoupon(plan, coupon({ value: 15 }), now);
    if (!result.ok) throw new Error(result.error);
    expect(result.plan.vendors.map((g) => g.discountCents)).toEqual([149_99, 45_00]);
    expect(result.plan.discountCents).toBe(194_99);
    expect(result.plan.totalCents).toBe(plan.subtotalCents + plan.shippingCents - 194_99);
    expect(result.plan.shippingCents).toBe(plan.shippingCents);
    expect(result.plan.coupon).toEqual({ code: "GLOW10", label: "15% off" });
  });

  it("refuses unusable or non-applicable coupons", () => {
    expect(applyCoupon(plan, coupon({ isActive: false }), now)).toEqual({ ok: false, error: "This coupon is no longer active." });
    expect(applyCoupon(plan, coupon({ vendorId: "v9" }), now)).toMatchObject({ ok: false, error: expect.stringMatching(/isn't in your cart/) });
  });
});
