import { describe, expect, it } from "vitest";
import { buildOrderPlan, formatOrderNumber, problemMessage, type PricedVariant } from "./rules";

function variant(id: string, vendor: string, patch: Partial<PricedVariant> = {}, base = 1000_00): PricedVariant {
  return {
    id,
    size: null,
    colour: null,
    priceCents: null,
    stock: 10,
    product: {
      id: `p-${id}`,
      name: `Product ${id}`,
      slug: `product-${id}`,
      priceCents: base,
      imageUrl: null,
      vendor: { id: vendor, shopName: `Shop ${vendor}`, slug: `shop-${vendor}` },
    },
    ...patch,
  };
}

describe("buildOrderPlan", () => {
  it("splits a multi-vendor cart into one group per vendor with integer-cent totals", () => {
    const variants = [
      variant("a", "v1"),
      variant("b", "v1", { priceCents: 250_50, size: "M" }),
      variant("c", "v2", {}, 199_99),
    ];
    const plan = buildOrderPlan(
      [
        { variantId: "a", quantity: 2 },
        { variantId: "c", quantity: 3 },
        { variantId: "b", quantity: 1 },
      ],
      variants,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.vendors.map((g) => g.vendorId)).toEqual(["v1", "v2"]);
    expect(plan.vendors[0].lines.map((l) => [l.variantId, l.unitPriceCents, l.lineTotalCents])).toEqual([
      ["a", 1000_00, 2000_00],
      ["b", 250_50, 250_50],
    ]);
    expect(plan.vendors[0].lines[1].variantLabel).toBe("M");
    expect(plan.vendors[0].subtotalCents).toBe(2250_50);
    expect(plan.vendors[1].subtotalCents).toBe(599_97);
    expect(plan.subtotalCents).toBe(2850_47);
    expect(plan.totalCents).toBe(plan.subtotalCents + plan.shippingCents);
    expect(plan.discountCents).toBe(0);
    expect(plan.coupon).toBeNull();
    expect(plan.itemCount).toBe(6);
    for (const n of [plan.subtotalCents, plan.totalCents, ...plan.vendors.map((g) => g.subtotalCents)]) {
      expect(Number.isInteger(n)).toBe(true);
    }
  });

  it("reports unavailable and short lines and leaves them out of totals", () => {
    const plan = buildOrderPlan(
      [
        { variantId: "gone", quantity: 1 },
        { variantId: "low", quantity: 5 },
        { variantId: "none", quantity: 1 },
        { variantId: "ok", quantity: 1 },
      ],
      [variant("low", "v1", { stock: 2 }), variant("none", "v1", { stock: 0 }), variant("ok", "v2")],
    );
    expect(plan.problems).toEqual([
      { variantId: "gone", kind: "unavailable" },
      { variantId: "low", kind: "insufficient", available: 2, productName: "Product low" },
      { variantId: "none", kind: "insufficient", available: 0, productName: "Product none" },
    ]);
    expect(plan.vendors.map((g) => g.vendorId)).toEqual(["v2"]);
    expect(plan.subtotalCents).toBe(1000_00);
  });

  it("uses the server price, never anything from the cart", () => {
    const plan = buildOrderPlan([{ variantId: "a", quantity: 1, priceCents: 1 } as never], [variant("a", "v1")]);
    expect(plan.totalCents).toBe(1000_00);
  });
});

describe("problemMessage", () => {
  it("describes the first problem", () => {
    expect(problemMessage([])).toBeNull();
    expect(problemMessage([{ variantId: "x", kind: "unavailable" }])).toMatch(/no longer available/);
    expect(problemMessage([{ variantId: "x", kind: "insufficient", available: 0, productName: "Tee" }])).toMatch(/Tee is out of stock/);
    expect(
      problemMessage([
        { variantId: "x", kind: "insufficient", available: 2, productName: "Tee" },
        { variantId: "y", kind: "unavailable" },
      ]),
    ).toBe("Only 2 of Tee left (and 1 more item). Review your cart.");
  });
});

describe("formatOrderNumber", () => {
  it("formats date + 6 unambiguous characters", () => {
    const n = formatOrderNumber(new Date("2026-11-25T10:00:00Z"), new Uint8Array([0, 1, 2, 31, 32, 255]));
    expect(n).toBe("ACR-261125-234Z2Z");
    expect(n).toMatch(/^ACR-\d{6}-[2-9A-HJ-NP-Z]{6}$/);
  });
});
