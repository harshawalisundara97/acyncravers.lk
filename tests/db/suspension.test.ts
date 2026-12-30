import { beforeEach, describe, expect, it, vi } from "vitest";

/** Suspending a shop and hiding a rental (MP-03) on a real Postgres database, with work still open. */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn(), connection: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: vi.fn() }) }));
vi.mock("@/auth", () => ({ unstable_update: vi.fn() }));
type User = { id: string; name: string | null; email: string | null; role: "CUSTOMER" | "VENDOR" | "ADMIN" };
let user: User;
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => user,
  requireUser: async () => user,
  requireRole: async (roles: string[]) => {
    if (!roles.includes(user.role)) throw new Error("FORBIDDEN");
    return user;
  },
}));

const { db } = await import("@/lib/db");
const { placeCodOrder, CheckoutError, quoteItems } = await import("@/lib/checkout/server");
const { updateVendorOrder } = await import("@/lib/orders/actions");
const { vendorBalance } = await import("@/lib/finance/server");
const { suspendVendor, restoreVendor } = await import("@/lib/vendors/actions");
const { hideRental, unhideRental } = await import("@/lib/admin/actions");
const bookings = await import("@/lib/bookings/actions");
const { visibleProductWhere, visibleVendorWhere } = await import("@/lib/subscriptions/rules");
const { visibleRentalWhere } = await import("@/lib/rentals/rules");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const day = (n: number) => new Date(new Date(Date.now() + n * 864e5).toISOString().slice(0, 10));
const contact = { fullName: "Nimal", phone: "+94771234567", email: "n@example.com", line1: "12 Galle Rd", city: "Colombo", district: "Colombo" as const };
const select = { id: true, name: true, email: true, role: true } as const;

let admin: User, owner: User, customer: User;
let shopId: string, variantId: string, rentalId: string;

beforeEach(async () => {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  admin = await db.user.create({ data: { email: "admin@example.com", role: "ADMIN" }, select });
  owner = await db.user.create({ data: { email: "shop@example.com", role: "VENDOR" }, select });
  customer = await db.user.create({ data: { email: "c@example.com", role: "CUSTOMER" }, select });
  const plan = await db.plan.create({ data: { name: "Test", slug: "test", priceCents: 1000_00, maxProducts: 100 } });
  const category = await db.category.create({ data: { name: "Test", slug: "test" } });
  const shop = await db.vendor.create({
    data: {
      userId: owner.id,
      shopName: "Alpha",
      slug: "alpha",
      status: "APPROVED",
      deliveryFeeCents: 0,
      subscriptions: { create: { planId: plan.id, method: "BANK", status: "ACTIVE", currentPeriodEnd: day(30) } },
      products: { create: { name: "Item", slug: "item", priceCents: 1000_00, status: "ACTIVE", categoryId: category.id, variants: { create: { stock: 10 } } } },
      rentalItems: { create: { name: "Fog machine", slug: "fog", dailyPriceCents: 500_00, quantity: 5, status: "ACTIVE" } },
    },
    select: { id: true, products: { select: { variants: { select: { id: true } } } }, rentalItems: { select: { id: true } } },
  });
  shopId = shop.id;
  variantId = shop.products[0].variants[0].id;
  rentalId = shop.rentalItems[0].id;
  user = admin;
});

const order = async () => {
  const items = [{ variantId, quantity: 1 }];
  const quote = await quoteItems(items, new Date(), contact.district);
  return placeCodOrder({ items, contact, customerId: null, now: new Date(), expectedTotalCents: quote.totalCents });
};
const visible = async () => {
  const now = new Date();
  return [
    await db.vendor.count({ where: visibleVendorWhere(now) }),
    await db.product.count({ where: visibleProductWhere(now) }),
    await db.rentalItem.count({ where: visibleRentalWhere(now) }),
  ];
};
const quotedAt = new Date("2026-12-20T00:00:00Z");
const booking = (number: string, status: "REQUESTED" | "QUOTED" | "CONFIRMED") =>
  db.rentalBooking.create({
    data: {
      bookingNumber: number, rentalItemId: rentalId, vendorId: shopId, customerId: customer.id, rentalName: "Fog machine", dailyPriceCents: 500_00,
      quantity: 1, startDate: day(status === "CONFIRMED" ? 0 : 5), endDate: day(6), days: 2, estimateCents: 1000_00, contactName: "Nimal", contactPhone: contact.phone,
      status, ...(status !== "REQUESTED" && { quotedAt, finalPriceCents: 1000_00, depositCents: 0 }),
    },
  });
const request = () =>
  bookings.requestBooking(undefined, form({ rentalId, startDate: day(5).toISOString().slice(0, 10), endDate: day(6).toISOString().slice(0, 10), quantity: "1", contactName: "Nimal", contactPhone: "0771234567", location: "Colombo", note: "" }));
const accept = (bookingNumber: string) => bookings.acceptQuote(undefined, form({ bookingNumber, quotedAt: String(quotedAt.getTime()), depositMethod: "ON_DELIVERY" }));

describe("suspended shop", () => {
  it("is hidden and takes no new orders or bookings, then comes back when restored", async () => {
    expect(await visible()).toEqual([1, 1, 1]);
    const [asked, quoted] = [await booking("RNT-1", "REQUESTED"), await booking("RNT-2", "QUOTED")];
    expect(await suspendVendor(undefined, form({ vendorId: shopId, reason: "Selling fakes" }))).toEqual({ ok: true });
    expect(await visible()).toEqual([0, 0, 0]);
    // The customer had the total on screen before the shop was suspended.
    await expect(placeCodOrder({ items: [{ variantId, quantity: 1 }], contact, customerId: null, now: new Date(), expectedTotalCents: 1000_00 })).rejects.toThrow(CheckoutError);
    expect(await db.order.count()).toBe(0);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock).toBe(10);

    user = customer;
    expect((await request())?.error).toMatch(/no longer available/);
    expect((await accept("RNT-2"))?.error).toMatch(/isn't taking bookings/);
    user = owner;
    expect((await bookings.quoteBooking(undefined, form({ id: asked.id, finalPrice: "1000", deposit: "0" })))?.error).toMatch(/suspended/);
    expect(await bookings.declineBooking(undefined, form({ id: asked.id, reason: "Shop closed" }))).toEqual({ ok: true });

    user = admin;
    expect((await suspendVendor(undefined, form({ vendorId: shopId, reason: "Selling fakes" })))?.error).toMatch(/Only approved/);
    expect(await restoreVendor(undefined, form({ vendorId: shopId, reason: "Items removed" }))).toEqual({ ok: true });
    expect(await visible()).toEqual([1, 1, 1]);
    await order();
    user = customer;
    expect(await accept("RNT-2")).toEqual({ ok: true });
    expect((await db.rentalBooking.findUniqueOrThrow({ where: { id: quoted.id } })).status).toBe("CONFIRMED");
    expect((await db.adminAuditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => [a.action, a.note])).toEqual([
      ["vendor.suspend", "Selling fakes"],
      ["vendor.restore", "Items removed"],
    ]);
  });

  it("can still finish open orders and confirmed bookings, and owes the usual commission", async () => {
    await order();
    const confirmed = await booking("RNT-3", "CONFIRMED");
    await suspendVendor(undefined, form({ vendorId: shopId, reason: "Selling fakes" }));
    user = owner;
    const part = await db.vendorOrder.findFirstOrThrow({ where: { vendorId: shopId } });
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
      expect(await updateVendorOrder(undefined, form({ id: part.id, to: status, courier: "Domex", collector: "VENDOR" }))).toMatchObject({ ok: true });
    }
    expect(await bookings.completeBooking(undefined, form({ id: confirmed.id }))).toEqual({ ok: true });
    expect(await db.vendorLedgerEntry.count({ where: { vendorId: shopId } })).toBeGreaterThan(0);
    expect(await vendorBalance(db, shopId)).not.toBe(0);
  });

  it("only an admin can suspend, and a pending application can't be suspended", async () => {
    user = owner;
    await expect(suspendVendor(undefined, form({ vendorId: shopId, reason: "Selling fakes" }))).rejects.toThrow("FORBIDDEN");
    user = admin;
    await db.vendor.update({ where: { id: shopId }, data: { status: "PENDING" } });
    expect((await suspendVendor(undefined, form({ vendorId: shopId, reason: "Selling fakes" })))?.error).toMatch(/Only approved/);
  });
});

describe("hidden rental", () => {
  it("disappears and takes no bookings while the rest of the shop stays open", async () => {
    await booking("RNT-4", "QUOTED");
    expect(await hideRental(undefined, form({ id: rentalId, reason: "Unsafe wiring" }))).toEqual({ ok: true });
    expect(await visible()).toEqual([1, 1, 0]);
    user = customer;
    expect((await request())?.error).toMatch(/no longer available/);
    expect((await accept("RNT-4"))?.error).toMatch(/isn't taking bookings/);
    user = admin;
    expect(await unhideRental(undefined, form({ id: rentalId }))).toEqual({ ok: true });
    expect(await visible()).toEqual([1, 1, 1]);
  });
});
