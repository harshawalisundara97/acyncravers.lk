import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const tx = {
  productVariant: { findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
  order: { create: vi.fn() },
  coupon: { findUnique: vi.fn(), updateMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    productVariant: { findMany: vi.fn() },
    coupon: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { db } = await import("@/lib/db");
const { CheckoutError, CouponError, PaymentError, placeCodOrder, quoteItems, quoteWithCoupon } = await import("./server");

const now = new Date("2026-11-25T10:00:00Z");
const contact = { fullName: "Nimal", phone: "+94771234567", email: "n@x.lk", line1: "12 Galle Rd", city: "Colombo", district: "Colombo" as const };

function row(id: string, vendorId: string, stock: number, priceCents: number | null = null) {
  return {
    id,
    size: null,
    colour: null,
    priceCents,
    stock,
    product: {
      id: `p-${id}`,
      name: `Product ${id}`,
      slug: `p-${id}`,
      priceCents: 500_00,
      images: [{ url: `https://img/${id}.jpg` }],
      vendor: { id: vendorId, shopName: `Shop ${vendorId}`, slug: `shop-${vendorId}` },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  tx.productVariant.findMany.mockResolvedValue([row("b", "v2", 5, 300_00), row("a", "v1", 3)]);
  tx.productVariant.updateMany.mockResolvedValue({ count: 1 });
  tx.order.create.mockResolvedValue({ id: "o1", orderNumber: "ACR-261125-AAAAAA" });
  tx.coupon.updateMany.mockResolvedValue({ count: 1 });
});

function coupon(over: Record<string, unknown> = {}) {
  return {
    id: "c1",
    code: "GLOW10",
    vendorId: "v1",
    type: "PERCENT",
    value: 10,
    expiresAt: null,
    usageLimit: 5,
    usedCount: 4,
    isActive: true,
    ...over,
  };
}

const items = [
  { variantId: "a", quantity: 2 },
  { variantId: "b", quantity: 1 },
];

describe("placeCodOrder", () => {
  it("creates one Order with one VendorOrder per vendor and decrements stock conditionally", async () => {
    const order = await placeCodOrder({ items, contact, customerId: null, now });
    expect(order.orderNumber).toBe("ACR-261125-AAAAAA");

    // Visibility is re-checked when loading variants inside the transaction.
    const where = tx.productVariant.findMany.mock.calls[0][0].where;
    expect(where.id).toEqual({ in: ["a", "b"] });
    expect(where.product.status).toBe("ACTIVE");

    expect(tx.productVariant.updateMany.mock.calls.map((c) => c[0].where.id)).toEqual(["a", "b"]);
    expect(tx.productVariant.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "a", stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });

    const data = tx.order.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      customerId: null,
      guestEmail: "n@x.lk",
      guestPhone: "+94771234567",
      paymentMethod: "COD",
      subtotalCents: 1300_00,
      shippingCents: 0,
      totalCents: 1300_00,
    });
    expect(data.orderNumber).toMatch(/^ACR-261125-[2-9A-HJ-NP-Z]{6}$/);
    expect(data.vendorOrders.create).toHaveLength(2);
    expect(data.vendorOrders.create.map((v: { vendorId: string; subtotalCents: number }) => [v.vendorId, v.subtotalCents])).toEqual([
      ["v1", 1000_00],
      ["v2", 300_00],
    ]);
    expect(data.vendorOrders.create[0].items.create[0]).toMatchObject({
      productId: "p-a",
      variantId: "a",
      productName: "Product a",
      unitPriceCents: 500_00,
      quantity: 2,
    });
  });

  it("links signed-in customers and stores no guest contact", async () => {
    await placeCodOrder({ items, contact, customerId: "u1", now });
    expect(tx.order.create.mock.calls[0][0].data).toMatchObject({ customerId: "u1", guestEmail: null, guestPhone: null });
  });

  it("refuses before writing when a line is short or hidden", async () => {
    tx.productVariant.findMany.mockResolvedValue([row("a", "v1", 1)]);
    const error = await placeCodOrder({ items, contact, customerId: null, now }).catch((e) => e);
    expect(error).toBeInstanceOf(CheckoutError);
    expect(error.problems.map((p: { kind: string }) => p.kind)).toEqual(["insufficient", "unavailable"]);
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("loses a stock race cleanly: the conditional decrement fails and nothing is created", async () => {
    // Another checkout took the last units of "b" between the read and the update.
    tx.productVariant.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    tx.productVariant.findUnique.mockResolvedValue({ stock: 0 });
    const error = await placeCodOrder({ items, contact, customerId: null, now }).catch((e) => e);
    expect(error).toBeInstanceOf(CheckoutError);
    expect(error.problems).toEqual([{ variantId: "b", kind: "insufficient", available: 0, productName: "Product b" }]);
    expect(tx.order.create).not.toHaveBeenCalled(); // throwing rolls back the earlier decrement of "a"
  });

  it("retries on an order-number collision", async () => {
    tx.order.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    const order = await placeCodOrder({ items, contact, customerId: null, now });
    expect(order.id).toBe("o1");
    expect(db.$transaction).toHaveBeenCalledTimes(2);
  });
});

describe("placeCodOrder — PayHere card", () => {
  it("stores an unpaid PAYHERE order and holds its stock like COD", async () => {
    await placeCodOrder({ items, contact, customerId: null, now, paymentMethod: "PAYHERE" });
    expect(tx.order.create.mock.calls[0][0].data).toMatchObject({ paymentMethod: "PAYHERE", paymentStatus: "PENDING", totalCents: 1300_00 });
    expect(tx.productVariant.updateMany).toHaveBeenCalledTimes(2);
    // The action needs these to build the PayHere form.
    expect(tx.order.create.mock.calls[0][0].select).toMatchObject({ totalCents: true, shippingName: true, shippingPhone: true });
  });

  it("refuses card payment for a fully discounted order before writing", async () => {
    tx.coupon.findUnique.mockResolvedValue(coupon({ vendorId: null, type: "FIXED", value: 5000_00, usageLimit: null }));
    const error = await placeCodOrder({ items, contact, customerId: null, now, couponCode: "GLOW10", paymentMethod: "PAYHERE" }).catch((e) => e);
    expect(error).toBeInstanceOf(PaymentError);
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();
  });
});

describe("placeCodOrder with a coupon", () => {
  it("applies a shop coupon to that shop's part only and claims one use inside the transaction", async () => {
    tx.coupon.findUnique.mockResolvedValue(coupon());
    await placeCodOrder({ items, contact, customerId: null, now, couponCode: "GLOW10" });

    expect(tx.coupon.findUnique.mock.calls[0][0].where).toEqual({ code: "GLOW10" });
    expect(tx.coupon.updateMany).toHaveBeenCalledWith({
      where: { id: "c1", isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], usedCount: { lt: 5 } },
      data: { usedCount: { increment: 1 } },
    });
    const data = tx.order.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ couponId: "c1", couponCode: "GLOW10", subtotalCents: 1300_00, discountCents: 100_00, totalCents: 1200_00 });
    expect(data.vendorOrders.create.map((v: { vendorId: string; discountCents: number }) => [v.vendorId, v.discountCents])).toEqual([
      ["v1", 100_00],
      ["v2", 0],
    ]);
  });

  it("spreads an admin fixed coupon over every shop part by subtotal", async () => {
    tx.coupon.findUnique.mockResolvedValue(coupon({ vendorId: null, type: "FIXED", value: 130_00, usageLimit: null }));
    await placeCodOrder({ items, contact, customerId: null, now, couponCode: "GLOW10" });
    // No limit → no usedCount condition.
    expect(tx.coupon.updateMany.mock.calls[0][0].where).not.toHaveProperty("usedCount");
    const data = tx.order.create.mock.calls[0][0].data;
    expect(data.discountCents).toBe(130_00);
    expect(data.vendorOrders.create.map((v: { discountCents: number }) => v.discountCents)).toEqual([100_00, 30_00]);
  });

  it.each([
    ["unknown", null, /isn't valid/],
    ["expired", coupon({ expiresAt: new Date("2026-11-25T09:59:59Z") }), /expired/],
    ["deactivated", coupon({ isActive: false }), /no longer active/],
    ["used up", coupon({ usedCount: 5 }), /fully used/],
    ["for a shop not in the cart", coupon({ vendorId: "v9" }), /shop that isn't in your cart/],
  ])("refuses the whole order for a %s coupon (nothing written)", async (_label, row, message) => {
    tx.coupon.findUnique.mockResolvedValue(row);
    const error = await placeCodOrder({ items, contact, customerId: null, now, couponCode: "GLOW10" }).catch((e) => e);
    expect(error).toBeInstanceOf(CouponError);
    expect(error.message).toMatch(message);
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
    expect(tx.coupon.updateMany).not.toHaveBeenCalled();
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it("loses the race for the last use cleanly: the conditional claim fails and no order is created", async () => {
    tx.coupon.findUnique.mockResolvedValue(coupon());
    tx.coupon.updateMany.mockResolvedValue({ count: 0 }); // another buyer took use 5 of 5 first
    const error = await placeCodOrder({ items, contact, customerId: null, now, couponCode: "GLOW10" }).catch((e) => e);
    expect(error).toBeInstanceOf(CouponError);
    expect(error.message).toMatch(/just been used up/);
    expect(tx.order.create).not.toHaveBeenCalled(); // throwing rolls back the stock decrements
  });

  it("places a normal order without touching coupons when no code is given", async () => {
    await placeCodOrder({ items, contact, customerId: null, now });
    expect(tx.coupon.findUnique).not.toHaveBeenCalled();
    expect(tx.order.create.mock.calls[0][0].data).toMatchObject({ couponId: null, couponCode: null, discountCents: 0 });
  });
});

describe("quoteWithCoupon", () => {
  beforeEach(() => {
    vi.mocked(db.productVariant.findMany).mockResolvedValue([row("a", "v1", 3)] as never);
  });

  it("returns the discounted plan for a usable coupon", async () => {
    vi.mocked(db.coupon.findUnique).mockResolvedValue(coupon() as never);
    const { plan, couponError } = await quoteWithCoupon([{ variantId: "a", quantity: 2 }], "GLOW10", now);
    expect(couponError).toBeUndefined();
    expect(plan).toMatchObject({ subtotalCents: 1000_00, discountCents: 100_00, totalCents: 900_00, coupon: { code: "GLOW10", label: "10% off" } });
    expect(plan.vendors[0].discountCents).toBe(100_00);
  });

  it("returns the plain plan and a message for an unusable code", async () => {
    vi.mocked(db.coupon.findUnique).mockResolvedValue(null);
    const { plan, couponError } = await quoteWithCoupon([{ variantId: "a", quantity: 2 }], "NOPE1", now);
    expect(couponError).toMatch(/isn't valid/);
    expect(plan).toMatchObject({ discountCents: 0, totalCents: 1000_00, coupon: null });
  });
});

describe("quoteItems", () => {
  it("prices from the database and maps the cover image", async () => {
    vi.mocked(db.productVariant.findMany).mockResolvedValue([row("a", "v1", 3)] as never);
    const plan = await quoteItems([{ variantId: "a", quantity: 1 }], now);
    expect(plan.totalCents).toBe(500_00);
    expect(plan.vendors[0].lines[0].imageUrl).toBe("https://img/a.jpg");
  });
});
