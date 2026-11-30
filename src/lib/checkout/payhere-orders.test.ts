import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const tx = {
  $queryRaw: vi.fn(),
  order: { findUnique: vi.fn(), update: vi.fn() },
  vendorOrder: { updateMany: vi.fn() },
  productVariant: { updateMany: vi.fn() },
  coupon: { updateMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    order: { findMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { db } = await import("@/lib/db");
const { applyOrderPayhereNotify, expireUnpaidOrders, releaseUnpaidOrder } = await import("./payhere-orders");

const now = new Date("2026-11-30T10:00:00Z");
const ORDER_ID = "cmorder000001";
const paidFields = {
  order_id: `ORD-${ORDER_ID}-abc`,
  status_code: "2",
  payhere_currency: "LKR",
  payhere_amount: "2500.00",
  payment_id: "320025023469",
};
const orderRow = (over: object = {}) => ({
  id: ORDER_ID,
  orderNumber: "ACR-261130-AAAAAA",
  paymentMethod: "PAYHERE",
  paymentStatus: "PENDING",
  payhereRef: null,
  totalCents: 250000,
  couponId: "cp1",
  vendorOrders: [
    { id: "vo1", status: "PENDING", items: [{ variantId: "va", quantity: 2 }, { variantId: "vb", quantity: 1 }] },
    { id: "vo2", status: "PENDING", items: [{ variantId: "va", quantity: 1 }, { variantId: null, quantity: 4 }] },
  ],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  tx.order.findUnique.mockResolvedValue(orderRow());
});

describe("applyOrderPayhereNotify — payment", () => {
  it("marks the order PAID with the PayHere payment id, after locking the row", async () => {
    expect(await applyOrderPayhereNotify(paidFields, now)).toEqual({ outcome: "paid", orderId: ORDER_ID });
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.order.update).toHaveBeenCalledWith({ where: { id: ORDER_ID }, data: { paymentStatus: "PAID", payhereRef: "320025023469" } });
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
  });

  it("is idempotent for a repeated notification", async () => {
    tx.order.findUnique.mockResolvedValue(orderRow({ paymentStatus: "PAID", payhereRef: "320025023469" }));
    expect((await applyOrderPayhereNotify(paidFields, now)).outcome).toBe("duplicate");
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it("treats a concurrent duplicate (unique payhereRef) as a duplicate", async () => {
    tx.order.update.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
    expect((await applyOrderPayhereNotify(paidFields, now)).outcome).toBe("duplicate");
  });

  it("does not mark paid when the amount differs from the order total", async () => {
    expect((await applyOrderPayhereNotify({ ...paidFields, payhere_amount: "2499.00" }, now)).outcome).toBe("ignored");
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it("records a late payment for an already-released order and flags it for a refund", async () => {
    tx.order.findUnique.mockResolvedValue(orderRow({ paymentStatus: "FAILED" }));
    expect((await applyOrderPayhereNotify(paidFields, now)).outcome).toBe("paid-late");
    expect(tx.order.update).toHaveBeenCalledWith(expect.objectContaining({ data: { paymentStatus: "PAID", payhereRef: "320025023469" } }));
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/refund/));
  });

  it("ignores COD orders, unknown orders, pending status and subscription ids", async () => {
    tx.order.findUnique.mockResolvedValue(orderRow({ paymentMethod: "COD" }));
    expect((await applyOrderPayhereNotify(paidFields, now)).outcome).toBe("ignored");
    tx.order.findUnique.mockResolvedValue(null);
    expect((await applyOrderPayhereNotify(paidFields, now)).outcome).toBe("ignored");
    expect((await applyOrderPayhereNotify({ ...paidFields, status_code: "0" }, now)).outcome).toBe("ignored");
    expect((await applyOrderPayhereNotify({ ...paidFields, order_id: "SUB-cmsub000000001-abc" }, now)).outcome).toBe("ignored");
    expect(tx.order.update).not.toHaveBeenCalled();
  });
});

describe("release (failed / cancelled / expired)", () => {
  it("a failed payment cancels every shop part and gives stock and the coupon use back", async () => {
    expect(await applyOrderPayhereNotify({ ...paidFields, status_code: "-2" }, now)).toEqual({ outcome: "released", orderId: ORDER_ID });
    expect(tx.order.update).toHaveBeenCalledWith({ where: { id: ORDER_ID }, data: { paymentStatus: "FAILED" } });
    expect(tx.vendorOrder.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["vo1", "vo2"] } },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith({ where: { id: "va" }, data: { stock: { increment: 3 } } });
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith({ where: { id: "vb" }, data: { stock: { increment: 1 } } });
    expect(tx.productVariant.updateMany).toHaveBeenCalledTimes(2);
    expect(tx.coupon.updateMany).toHaveBeenCalledWith({ where: { id: "cp1", usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  });

  it("never releases a paid order (a late cancel notify changes nothing)", async () => {
    tx.order.findUnique.mockResolvedValue(orderRow({ paymentStatus: "PAID" }));
    expect((await applyOrderPayhereNotify({ ...paidFields, status_code: "-1" }, now)).outcome).toBe("ignored");
    expect(await releaseUnpaidOrder(ORDER_ID, now)).toBe(false);
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
  });

  it("never releases a COD order", async () => {
    tx.order.findUnique.mockResolvedValue(orderRow({ paymentMethod: "COD" }));
    expect(await releaseUnpaidOrder(ORDER_ID, now)).toBe(false);
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
  });

  it("expires card orders unpaid for over an hour", async () => {
    vi.mocked(db.order.findMany).mockResolvedValue([{ id: ORDER_ID }, { id: "cmorder000002" }] as never);
    tx.order.findUnique.mockResolvedValueOnce(orderRow()).mockResolvedValueOnce(orderRow({ paymentStatus: "PAID" }));
    expect(await expireUnpaidOrders(now)).toBe(1);
    expect(vi.mocked(db.order.findMany).mock.calls[0][0]).toMatchObject({
      where: { paymentMethod: "PAYHERE", paymentStatus: "PENDING", createdAt: { lt: new Date("2026-11-30T09:00:00Z") } },
    });
  });
});
