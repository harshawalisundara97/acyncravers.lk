import { describe, expect, it } from "vitest";
import {
  partTotalCents,
  VENDOR_ORDER_STATUSES,
  canTransition,
  formatOrderDate,
  parsePage,
  parseStatusFilter,
  phoneMatchesOrder,
  stockToRestore,
  transitionData,
  payableTotals,
} from "./rules";

describe("canTransition", () => {
  const allowed = [
    ["PENDING", "CONFIRMED"],
    ["PENDING", "CANCELLED"],
    ["CONFIRMED", "SHIPPED"],
    ["CONFIRMED", "CANCELLED"],
    ["SHIPPED", "DELIVERED"],
  ] as const;

  it("allows only the forward steps and cancelling before shipping", () => {
    for (const from of VENDOR_ORDER_STATUSES) {
      for (const to of VENDOR_ORDER_STATUSES) {
        const expected = allowed.some(([f, t]) => f === from && t === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected);
      }
    }
  });

  it("rejects jumps, going back, cancelling after shipping and leaving final states", () => {
    expect(canTransition("PENDING", "SHIPPED")).toBe(false);
    expect(canTransition("PENDING", "DELIVERED")).toBe(false);
    expect(canTransition("SHIPPED", "CONFIRMED")).toBe(false);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
  });
});

describe("transitionData", () => {
  const now = new Date("2026-11-26T10:00:00Z");

  it("records courier, tracking number and the step's timestamp", () => {
    expect(transitionData("SHIPPED", now, { courier: "Domex", trackingNumber: "DX1" })).toEqual({
      status: "SHIPPED",
      courier: "Domex",
      trackingNumber: "DX1",
      shippedAt: now,
    });
    expect(transitionData("SHIPPED", now, { courier: "Own delivery" })).toMatchObject({ trackingNumber: null });
    expect(transitionData("DELIVERED", now)).toEqual({ status: "DELIVERED", deliveredAt: now });
    expect(transitionData("CANCELLED", now)).toEqual({ status: "CANCELLED", cancelledAt: now });
    expect(transitionData("CONFIRMED", now)).toEqual({ status: "CONFIRMED" });
  });

  it("refuses to ship without a courier", () => {
    expect(() => transitionData("SHIPPED", now)).toThrow();
  });
});

describe("stockToRestore", () => {
  it("sums quantities per variant and skips deleted variants", () => {
    const restore = stockToRestore([
      { variantId: "a", quantity: 2 },
      { variantId: null, quantity: 5 },
      { variantId: "a", quantity: 1 },
      { variantId: "b", quantity: 4 },
    ]);
    expect([...restore]).toEqual([
      ["a", 3],
      ["b", 4],
    ]);
  });
});

describe("list params", () => {
  it("accepts only known statuses", () => {
    expect(parseStatusFilter("SHIPPED")).toBe("SHIPPED");
    expect(parseStatusFilter("shipped")).toBeUndefined();
    expect(parseStatusFilter(["SHIPPED"])).toBeUndefined();
    expect(parseStatusFilter(undefined)).toBeUndefined();
  });

  it("falls back to page 1 for junk", () => {
    expect(parsePage("3")).toBe(3);
    for (const bad of ["0", "-1", "1.5", "abc", "99999", undefined]) expect(parsePage(bad)).toBe(1);
  });
});

describe("phoneMatchesOrder", () => {
  it("matches the delivery phone or the guest phone, normalised", () => {
    const order = { shippingPhone: "+94771234567", guestPhone: "+94711111111" };
    expect(phoneMatchesOrder(order, "+94771234567")).toBe(true);
    expect(phoneMatchesOrder(order, "+94711111111")).toBe(true);
    expect(phoneMatchesOrder({ ...order, guestPhone: null }, "+94711111111")).toBe(false);
  });
});

describe("payableTotals", () => {
  it("drops cancelled shop parts from what is collected", () => {
    const order = { subtotalCents: 7500_00, shippingCents: 400_00, discountCents: 0, totalCents: 7900_00 };
    const parts = [
      { status: "DELIVERED" as const, subtotalCents: 5000_00, shippingCents: 300_00, discountCents: 0 },
      { status: "CANCELLED" as const, subtotalCents: 2500_00, shippingCents: 100_00, discountCents: 0 },
    ];
    expect(payableTotals(order, parts)).toEqual({ subtotalCents: 5000_00, shippingCents: 300_00, discountCents: 0, totalCents: 5300_00 });
    expect(payableTotals(order, [{ ...parts[0], status: "PENDING" }])).toEqual(order);
  });

  it("gives back a cancelled part's coupon share (it was never collected)", () => {
    // 10% coupon: 500 off shop A, 250 off shop B; B cancels → pay A's 5000 − 500.
    const order = { subtotalCents: 7500_00, shippingCents: 0, discountCents: 750_00, totalCents: 6750_00 };
    const parts = [
      { status: "SHIPPED" as const, subtotalCents: 5000_00, shippingCents: 0, discountCents: 500_00 },
      { status: "CANCELLED" as const, subtotalCents: 2500_00, shippingCents: 0, discountCents: 250_00 },
    ];
    expect(payableTotals(order, parts)).toEqual({ subtotalCents: 5000_00, shippingCents: 0, discountCents: 500_00, totalCents: 4500_00 });
    expect(partTotalCents(parts[0])).toBe(4500_00);
  });
});

describe("formatOrderDate", () => {
  it("uses Sri Lanka time", () => {
    // 20:00 UTC on the 25th is 01:30 on the 26th in Colombo (UTC+5:30); exact wording depends on ICU data.
    const text = formatOrderDate(new Date("2026-11-25T20:00:00Z"));
    expect(text).toMatch(/26/);
    expect(text).toMatch(/1:30/);
  });
});
