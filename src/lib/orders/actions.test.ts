import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
const jar = { get: vi.fn(), set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => jar), headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })) }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn(), getCurrentUser: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));
vi.mock("@/lib/notifications/notify", () => ({ notifyOrderShipped: vi.fn(), notifyOrderCancelled: vi.fn() }));
vi.mock("@/lib/rate-limit/server", () => ({ takeAttempt: vi.fn() }));
vi.mock("@/lib/finance/server", () => ({ lockOrder: vi.fn(), onPartDelivered: vi.fn(), syncCodPaymentStatus: vi.fn() }));

const tx = {
  vendorOrder: { updateMany: vi.fn(), count: vi.fn() },
  orderItem: { findMany: vi.fn() },
  productVariant: { updateMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendorOrder: { findFirst: vi.fn() },
    order: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { refresh } = await import("next/cache");
const { db } = await import("@/lib/db");
const { notifyOrderShipped } = await import("@/lib/notifications/notify");
const { takeAttempt } = await import("@/lib/rate-limit/server");
const giveBack = vi.fn(async () => {});
const { updateVendorOrder, trackOrder } = await import("./actions");

const ORDER_ID = "cmvo0000000000000001";
const vendorUser = { id: "u1", name: "V", email: "v@x.lk", role: "VENDOR" as const };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

function existing(status: string, items: { variantId: string | null; quantity: number }[] = [{ variantId: "var1", quantity: 2 }]) {
  vi.mocked(db.vendorOrder.findFirst).mockResolvedValue({ id: ORDER_ID, status, orderId: "o1", codCollector: null, order: { paymentMethod: "COD" } } as never);
  tx.orderItem.findMany.mockResolvedValue(items);
  tx.vendorOrder.count.mockResolvedValue(1);
}

async function redirectsTo(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return (e as { url?: string }).url;
  }
  return undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(tx.vendorOrder.updateMany).mockResolvedValue({ count: 1 } as never);
  jar.get.mockReturnValue(undefined);
});

describe("updateVendorOrder", () => {
  it("requires the VENDOR role and only looks at the signed-in vendor's own orders", async () => {
    existing("PENDING");
    expect(await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CONFIRMED" }))).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/orders");
    expect(db.vendorOrder.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: ORDER_ID,
          vendor: { userId: "u1" },
          // unpaid card checkouts are invisible to shops
          order: { OR: [{ paymentMethod: "COD" }, { paymentStatus: { in: ["PAID", "REFUNDED"] } }] },
        },
      }),
    );
    expect(tx.vendorOrder.updateMany).toHaveBeenCalledWith({
      where: { id: ORDER_ID, status: "PENDING" },
      data: { status: "CONFIRMED" },
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("treats another vendor's order as unknown", async () => {
    vi.mocked(db.vendorOrder.findFirst).mockResolvedValue(null);
    expect(await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CONFIRMED" }))).toEqual({ error: "Unknown order." });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid status jumps", async () => {
    existing("PENDING");
    const shipped = await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", collector: "VENDOR", courier: "Domex" }));
    expect(shipped?.error).toMatch(/can't be shipped/);
    existing("DELIVERED");
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CANCELLED", reason: "Too late" })))?.error).toMatch(/can't be cancelled/);
    existing("DELIVERED");
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "DELIVERED" })))?.error).toBeDefined();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects unknown target statuses and bad ids before touching the DB", async () => {
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "PENDING" })))?.error).toBe("Unknown action.");
    expect((await updateVendorOrder(undefined, form({ id: "x'; drop", to: "CONFIRMED" })))?.error).toBe("Unknown order.");
    expect(db.vendorOrder.findFirst).not.toHaveBeenCalled();
  });

  it("ships with courier + tracking number and requires a courier", async () => {
    existing("CONFIRMED");
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", collector: "VENDOR", courier: "  " })))?.error).toMatch(/courier/i);
    const result = await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", collector: "VENDOR", courier: " Domex ", trackingNumber: "DX123" }));
    expect(result).toEqual({ ok: true });
    expect(tx.vendorOrder.updateMany).toHaveBeenCalledWith({
      where: { id: ORDER_ID, status: "CONFIRMED" },
      data: expect.objectContaining({ status: "SHIPPED", courier: "Domex", trackingNumber: "DX123", shippedAt: expect.any(Date) }),
    });
    expect(notifyOrderShipped).toHaveBeenCalledWith(ORDER_ID);
  });

  it("needs to know who collects the cash before a COD parcel ships", async () => {
    existing("CONFIRMED");
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", courier: "Domex" })))?.error).toMatch(/who collects/i);
    // A shop can never say that the platform has the money.
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", courier: "Domex", collector: "PLATFORM" })))?.error).toMatch(/who collects/i);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("notifies only when the shipment actually committed", async () => {
    existing("CONFIRMED");
    vi.mocked(tx.vendorOrder.updateMany).mockResolvedValueOnce({ count: 0 } as never);
    expect((await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "SHIPPED", collector: "VENDOR", courier: "Domex" })))?.error).toMatch(/updated elsewhere/);
    existing("PENDING");
    await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CONFIRMED" }));
    expect(notifyOrderShipped).not.toHaveBeenCalled();
  });

  it("restores stock when cancelling, in the same transaction", async () => {
    existing("CONFIRMED", [
      { variantId: "var1", quantity: 2 },
      { variantId: null, quantity: 1 },
      { variantId: "var1", quantity: 1 },
    ]);
    expect(await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CANCELLED", reason: "Out of stock" }))).toEqual({ ok: true });
    expect(tx.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith({ where: { id: "var1" }, data: { stock: { increment: 3 } } });
  });

  it("does nothing (and restores no stock) when the order changed meanwhile", async () => {
    existing("PENDING");
    vi.mocked(tx.vendorOrder.updateMany).mockResolvedValue({ count: 0 } as never);
    const result = await updateVendorOrder(undefined, form({ id: ORDER_ID, to: "CANCELLED", reason: "Out of stock" }));
    expect(result?.error).toMatch(/just updated/);
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("trackOrder", () => {
  beforeEach(() => {
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: true, giveBack });
  });

  it("refuses before looking the order up once over the limit", async () => {
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: false, giveBack });
    const state = await trackOrder(undefined, form({ orderNumber: order.orderNumber, phone: "0771234567" }));
    expect(state?.error).toMatch(/Too many attempts/);
    expect(takeAttempt).toHaveBeenCalledWith([["trackIp", "203.0.113.7"], ["trackOrder", order.orderNumber]]);
    expect(db.order.findUnique).not.toHaveBeenCalled();
  });

  const order = { id: "cmord000000000000001", orderNumber: "ACR-261126-7K3QXM", shippingPhone: "+94771234567", guestPhone: "+94771234567" };

  it("opens the order for a matching number + phone and remembers it in this browser", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(order as never);
    jar.get.mockReturnValue({ value: "cmold000000000000001" });
    const url = await redirectsTo(trackOrder(undefined, form({ orderNumber: " acr-261126-7k3qxm ", phone: "077 123 4567" })));
    expect(url).toBe("/orders/ACR-261126-7K3QXM");
    expect(giveBack).toHaveBeenCalledTimes(1);
    expect(db.order.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { orderNumber: "ACR-261126-7K3QXM" } }));
    expect(jar.set).toHaveBeenCalledWith(
      "acr_guest_orders",
      `${order.id}.cmold000000000000001`,
      expect.objectContaining({ httpOnly: true, path: "/" }),
    );
  });

  it("gives the same error for a wrong phone and an unknown order", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(order as never);
    const wrongPhone = await trackOrder(undefined, form({ orderNumber: order.orderNumber, phone: "0711111111" }));
    vi.mocked(db.order.findUnique).mockResolvedValue(null);
    const unknown = await trackOrder(undefined, form({ orderNumber: order.orderNumber, phone: "0771234567" }));
    expect(wrongPhone?.error).toBe(unknown?.error);
    expect(giveBack).not.toHaveBeenCalled();
    expect(wrongPhone?.values).toEqual({ orderNumber: order.orderNumber, phone: "0711111111" });
    expect(jar.set).not.toHaveBeenCalled();
  });

  it("validates the order number and phone before querying", async () => {
    expect((await trackOrder(undefined, form({ orderNumber: "12345", phone: "0771234567" })))?.error).toMatch(/order number/);
    expect((await trackOrder(undefined, form({ orderNumber: order.orderNumber, phone: "123" })))?.error).toMatch(/mobile/);
    expect(db.order.findUnique).not.toHaveBeenCalled();
  });
});
