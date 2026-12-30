import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * COD marketplace flows on a real Postgres database (T-37): checkout → delivery → cash → commission → settlement,
 * cancellation and returns, with real transactions, locks and constraints. Only the signed-in user, cookies and
 * Next.js runtime calls are replaced.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn(), connection: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
let recentOrders = "";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (recentOrders ? { value: recentOrders } : undefined), set: vi.fn() }) }));
type User = { id: string; name: string | null; email: string | null; role: "CUSTOMER" | "VENDOR" | "ADMIN" };
let user: User | null = null;
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => user,
  requireRole: async (roles: string[]) => {
    if (!user || !roles.includes(user.role)) throw new Error("FORBIDDEN");
    return user;
  },
}));

const { db } = await import("@/lib/db");
const { placeCodOrder, TotalChangedError, CheckoutError, quoteItems } = await import("@/lib/checkout/server");
const { updateVendorOrder, cancelMyOrderPart, adminCancelOrderPart } = await import("@/lib/orders/actions");
const finance = await import("@/lib/finance/actions");
const { vendorBalance } = await import("@/lib/finance/server");
const reports = await import("@/lib/finance/reports");
const { parsePeriod } = await import("@/lib/finance/period");
const returns = await import("@/lib/returns/actions");
const { updateProduct } = await import("@/lib/products/actions");
const { saveDeliverySettings } = await import("@/lib/delivery/actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const contact = { fullName: "Nimal", phone: "+94771234567", email: "n@example.com", line1: "12 Galle Rd", city: "Colombo", district: "Colombo" as const };

type Shop = { id: string; user: User; variantId: string };
let admin: User;
let a: Shop; // LKR 1,000 item, delivery 300 (Jaffna 700, free from 5,000)
let b: Shop; // LKR 500 item, delivery free

async function makeUser(email: string, role: User["role"]): Promise<User> {
  return db.user.create({ data: { email, role }, select: { id: true, name: true, email: true, role: true } });
}

async function makeShop(name: string, priceCents: number, fee: number | null): Promise<Shop> {
  const owner = await makeUser(`${name}@example.com`, "VENDOR");
  const plan = await db.plan.upsert({ where: { slug: "test" }, update: {}, create: { name: "Test", slug: "test", priceCents: 1000_00, maxProducts: 100 } });
  const category = await db.category.upsert({ where: { slug: "test" }, update: {}, create: { name: "Test", slug: "test" } });
  const vendor = await db.vendor.create({
    data: {
      userId: owner.id,
      shopName: name,
      slug: name,
      nicNumber: "901234567V",
      bankName: "Bank",
      bankBranch: "Colombo",
      bankAccountName: name,
      bankAccountNumber: "1",
      status: "APPROVED",
      deliveryFeeCents: fee,
      subscriptions: {
        create: { planId: plan.id, method: "BANK", status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) },
      },
      products: {
        create: { name: `${name} item`, slug: "item", priceCents, status: "ACTIVE", categoryId: category.id, variants: { create: { stock: 10 } } },
      },
    },
    select: { id: true, products: { select: { variants: { select: { id: true } } } } },
  });
  return { id: vendor.id, user: owner, variantId: vendor.products[0].variants[0].id };
}

beforeEach(async () => {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  admin = await makeUser("admin@example.com", "ADMIN");
  a = await makeShop("alpha", 1000_00, 300_00);
  b = await makeShop("beta", 500_00, 0);
  await db.vendor.update({
    where: { id: a.id },
    data: { freeDeliveryOverCents: 5000_00, deliveryRates: { create: { district: "Jaffna", feeCents: 700_00 } } },
  });
  user = admin;
  recentOrders = "";
  expect(await finance.savePlatformSettings(undefined, form({ commission: "10", returnWindowDays: "7" }))).toEqual({ ok: true });
});
afterAll(() => db.$disconnect());

async function order(lines: [Shop, number][], extra: Partial<Parameters<typeof placeCodOrder>[0]> = {}) {
  const placed = await placeCodOrder({
    items: lines.map(([s, quantity]) => ({ variantId: s.variantId, quantity })),
    contact,
    customerId: null,
    now: new Date(),
    ...extra,
  });
  recentOrders = placed.id;
  const full = await db.order.findUniqueOrThrow({ where: { id: placed.id }, include: { vendorOrders: { include: { items: true } } } });
  const part = (s: Shop) => full.vendorOrders.find((v) => v.vendorId === s.id)!;
  return { ...full, part };
}
const as = (who: User | null) => {
  user = who;
};
const step = (s: Shop, id: string, to: string, extra: Record<string, string> = {}) => {
  as(s.user);
  return updateVendorOrder(undefined, form({ id, to, ...extra }));
};
async function deliver(s: Shop, id: string, collector = "VENDOR") {
  expect(await step(s, id, "CONFIRMED")).toEqual({ ok: true });
  expect(await step(s, id, "SHIPPED", { courier: "Domex", collector })).toEqual({ ok: true });
  expect(await step(s, id, "DELIVERED")).toEqual({ ok: true });
}
const vendorCash = (s: Shop, id: string, amount: string, note = "") => {
  as(s.user);
  return finance.recordVendorCash(undefined, form({ id, amount, note }));
};
const adminCash = (id: string, collector: string, amount = "", note = "") => {
  as(admin);
  return finance.recordAdminCash(undefined, form({ id, collector, amount, note }));
};
const settle = (s: Shop, kind: string, amount: string, reference: string) => {
  as(admin);
  return finance.recordSettlement(undefined, form({ vendorId: s.id, kind, amount, reference, note: "" }));
};
const stock = async (s: Shop) => (await db.productVariant.findUniqueOrThrow({ where: { id: s.variantId } })).stock;
const status = async (id: string) => (await db.order.findUniqueOrThrow({ where: { id } })).paymentStatus;
const balance = (s: Shop) => vendorBalance(db, s.id);
const allMatches = async () => expect(await reports.ledgerMismatches()).toEqual([]);

describe("repeated checkouts", () => {
  const checkoutKey = "0123456789abcdef0123456789abcdef";

  it("says whether a repeat asked for something other than the order already placed", async () => {
    type Input = Parameters<typeof placeCodOrder>[0];
    const place = (extra: Partial<Input> = {}) =>
      placeCodOrder({ items: [{ variantId: a.variantId, quantity: 1 }], contact, customerId: null, now: new Date(), checkoutKey, ...extra });
    const first = await place();
    expect(first).toMatchObject({ repeated: false, changed: false });
    expect(await place()).toMatchObject({ id: first.id, repeated: true, changed: false });
    const patches: Partial<Input["contact"]>[] = [
      { fullName: "Kamal" },
      { phone: "+94770000009" },
      { email: "other@example.test" },
      { line1: "99 New Road" },
      { line2: "Flat 2" },
      { city: "Elsewhere" },
      { district: "Jaffna" },
      { postalCode: "40000" },
    ];
    const others: Partial<Input>[] = [...patches.map((p) => ({ contact: { ...contact, ...p } })), { paymentMethod: "PAYHERE" }, { couponCode: "ANY10" }];
    for (const other of others) {
      expect(await place(other), JSON.stringify(other)).toMatchObject({ id: first.id, changed: true });
    }
    expect(await db.order.count()).toBe(1);
  });

  it("does not call a signed-in customer's repeat changed because of the email, which orders don't store for them", async () => {
    const buyer = await makeUser("buyer@example.com", "CUSTOMER");
    const repeat = () => placeCodOrder({ items: [{ variantId: a.variantId, quantity: 1 }], contact, customerId: buyer.id, now: new Date(), checkoutKey });
    await repeat();
    expect(await repeat()).toMatchObject({ repeated: true, changed: false });
  });

  it("the same checkout sent five times at once places one order and takes stock once", async () => {
    const tries = await Promise.all(Array.from({ length: 5 }, () => order([[a, 2]], { checkoutKey })));
    expect(new Set(tries.map((o) => o.id)).size).toBe(1);
    expect(await db.order.count()).toBe(1);
    expect(await stock(a)).toBe(8);
  });

  it("a late repeat still gets its order when the last item is gone and the price has changed", async () => {
    await db.productVariant.update({ where: { id: a.variantId }, data: { stock: 1 } });
    const first = await order([[a, 1]], { checkoutKey, expectedTotalCents: 1300_00 });
    await db.product.updateMany({ where: { vendorId: a.id }, data: { priceCents: 2000_00 } });
    expect((await order([[a, 1]], { checkoutKey, expectedTotalCents: 1300_00 })).id).toBe(first.id);
    expect(await stock(a)).toBe(0);
  });

  it("another cart, and another customer with the same key, get their own orders", async () => {
    const buyer = await makeUser("buyer@example.com", "CUSTOMER");
    const guest = await order([[a, 1]], { checkoutKey });
    const other = await order([[a, 1]], { checkoutKey: "f".repeat(32) });
    const signedIn = await order([[a, 1]], { checkoutKey, customerId: buyer.id });
    expect(new Set([guest.id, other.id, signedIn.id]).size).toBe(3);
    expect(await stock(a)).toBe(7);
  });
});

describe("editing a product while it sells", () => {
  const edit = async (stockNow: string, stockWas: string, description = "New words") => {
    as(a.user);
    const p = await db.product.findFirstOrThrow({ where: { vendorId: a.id } });
    const fd = form({ id: p.id, name: p.name, description, categoryId: p.categoryId, price: "1000", status: "ACTIVE", images: "[]" });
    fd.set("variants", JSON.stringify([{ id: a.variantId, stock: stockNow, stockWas }]));
    return updateProduct(undefined, fd);
  };

  it("saving other details keeps the stock that is left", async () => {
    await order([[a, 2]]);
    expect(await edit("10", "10")).toBeUndefined();
    expect(await stock(a)).toBe(8);
    expect(await db.product.findFirstOrThrow({ where: { vendorId: a.id } })).toMatchObject({ description: "New words" });
  });

  it("a new stock number is refused if some sold meanwhile, saving nothing, then accepted", async () => {
    await order([[a, 2]]);
    expect(await edit("20", "10")).toMatchObject({ currentStock: { [a.variantId]: 8 } });
    expect(await stock(a)).toBe(8);
    expect((await db.product.findFirstOrThrow({ where: { vendorId: a.id } })).description).toBeNull();
    expect(await edit("20", "8")).toBeUndefined();
    expect(await stock(a)).toBe(20);
  });
});

describe("delivery fee and commission at checkout", () => {
  it("charges each shop's fee for the district, and fixes commission on the items only", async () => {
    const o = await order([[a, 2], [b, 1]]);
    expect(o).toMatchObject({ subtotalCents: 2500_00, shippingCents: 300_00, totalCents: 2800_00, paymentStatus: "PENDING" });
    expect(o.part(a)).toMatchObject({ shippingCents: 300_00, commissionBps: 1000, commissionCents: 200_00 });
    expect(o.part(b)).toMatchObject({ shippingCents: 0, commissionBps: 1000, commissionCents: 50_00 });
    const jaffna = await order([[a, 1]], { contact: { ...contact, district: "Jaffna" } });
    expect(jaffna.shippingCents).toBe(700_00);
    expect((await order([[a, 5]])).shippingCents).toBe(0);
    await allMatches();
  });

  it("refuses the order when the total changed since the customer saw it", async () => {
    const plan = await quoteItems([{ variantId: a.variantId, quantity: 1 }], new Date(), "Colombo");
    expect(plan.totalCents).toBe(1300_00);
    as(a.user);
    expect(await saveDeliverySettings(undefined, form({ fee: "450", freeOver: "", "district:Kandy": "500" }))).toEqual({ ok: true });
    await expect(order([[a, 1]], { expectedTotalCents: plan.totalCents })).rejects.toBeInstanceOf(TotalChangedError);
    expect(await stock(a)).toBe(10);
    expect((await order([[a, 1]], { expectedTotalCents: 1450_00 })).totalCents).toBe(1450_00);
  });

  it("a shop without a delivery fee can't take orders", async () => {
    await db.vendor.update({ where: { id: b.id }, data: { deliveryFeeCents: null } });
    await expect(order([[a, 1], [b, 1]])).rejects.toBeInstanceOf(CheckoutError);
    expect(await db.order.count()).toBe(0);
    expect(await stock(a)).toBe(10);
  });

  it("uses a shop's own rate, and a later rate change never touches placed orders", async () => {
    as(admin);
    await finance.saveVendorRate(undefined, form({ vendorId: a.id, commission: "5" }));
    const o = await order([[a, 1]]);
    await finance.saveVendorRate(undefined, form({ vendorId: a.id, commission: "" }));
    await deliver(a, o.part(a).id);
    expect(await balance(a)).toBe(-50_00);
    expect((await order([[a, 1]])).part(a).commissionBps).toBe(1000);
  });

  it("takes commission after the coupon share", async () => {
    await db.coupon.create({ data: { code: "TEN", type: "PERCENT", value: 10 } });
    const o = await order([[a, 1]], { couponCode: "TEN" });
    expect(o.part(a)).toMatchObject({ discountCents: 100_00, commissionCents: 90_00 });
    expect(o.totalCents).toBe(1200_00);
  });
});

describe("launch commission (5%) and who pays for coupons", () => {
  const coupon = (code: string, vendorId: string | null, value = 10) => db.coupon.create({ data: { code, vendorId, type: "PERCENT", value } });
  const refund = async (id: string, item: string, qty: number, amount: string) => {
    as(null);
    expect(await returns.requestReturn(undefined, form({ vendorOrderId: id, reason: "DAMAGED", details: "It does not light up.", [`qty:${item}`]: String(qty) }))).toEqual({ ok: true });
    const r = await db.returnRequest.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
    as(a.user);
    const steps: Record<string, string>[] = [{ step: "APPROVE", amount, note: "Agreed" }, { step: "RECEIVE" }, { step: "REFUND", method: "CASH", reference: "By hand" }];
    for (const s of steps) {
      expect(await returns.vendorReturnStep(undefined, form({ id: r.id, ...s }))).toEqual({ ok: true });
    }
  };
  beforeEach(() => db.platformSettings.deleteMany()); // a new site: nothing saved yet

  it("charges 5% before an admin saves anything, and the database has the same default", async () => {
    const o = await order([[a, 1]]);
    expect(o.part(a)).toMatchObject({ commissionBps: 500, commissionCents: 50_00, platformDiscountCents: 0 });
    expect(await db.platformSettings.create({ data: { id: "platform" } })).toMatchObject({ commissionBps: 500, returnWindowDays: 7 });
  });

  it("an admin's new rate is for new orders only: placed orders and past entries stay", async () => {
    const before = await order([[a, 1]]);
    const delivered = await order([[a, 1]]);
    await deliver(a, delivered.part(a).id);
    const entries = await db.vendorLedgerEntry.findMany();
    as(admin);
    await finance.savePlatformSettings(undefined, form({ commission: "8", returnWindowDays: "7" }));
    await deliver(a, before.part(a).id);
    expect(await balance(a)).toBe(-100_00); // 5% + 5%
    expect(await db.vendorLedgerEntry.findMany({ where: { id: { in: entries.map((e) => e.id) } } })).toEqual(entries);
    expect((await order([[a, 1]])).part(a).commissionCents).toBe(80_00);
  });

  it("platform coupon: the shop gets the discount back; a shop's own coupon is its own cost", async () => {
    await coupon("SITE", null);
    await coupon("ALPHA", a.id);
    const site = await order([[a, 1], [b, 1]], { couponCode: "SITE" });
    expect(site.part(a)).toMatchObject({ discountCents: 100_00, platformDiscountCents: 100_00, commissionCents: 45_00 });
    expect(site.part(b)).toMatchObject({ discountCents: 50_00, platformDiscountCents: 50_00, commissionCents: 22_50 });
    await deliver(a, site.part(a).id);
    expect(await balance(a)).toBe(55_00); // +100 coupon − 45 commission
    const own = await order([[a, 1]], { couponCode: "ALPHA" });
    expect(own.part(a)).toMatchObject({ discountCents: 100_00, platformDiscountCents: 0, commissionCents: 45_00 });
    await deliver(a, own.part(a).id);
    expect(await balance(a)).toBe(10_00);
    const [row] = await reports.shopReport(parsePeriod(undefined, undefined, new Date()), a.id);
    expect(row).toMatchObject({ commissionCents: 90_00, couponCreditCents: 100_00 });
    await allMatches();
  });

  it("cancelled orders: no commission and no coupon money", async () => {
    await coupon("SITE", null);
    const o = await order([[a, 1]], { couponCode: "SITE" });
    await step(a, o.part(a).id, "CONFIRMED");
    await step(a, o.part(a).id, "SHIPPED", { courier: "Domex", collector: "VENDOR" });
    as(admin);
    expect(await adminCancelOrderPart(undefined, form({ id: o.part(a).id, reason: "Customer refused" }))).toEqual({ ok: true });
    expect(await db.vendorLedgerEntry.count()).toBe(0);
    await allMatches();
  });

  it("refunds undo commission and coupon money in proportion, and completely in the end", async () => {
    await coupon("SITE", null);
    const o = await order([[a, 2]], { couponCode: "SITE" }); // items 2,000 − 200, delivery 300
    const { id, items } = o.part(a);
    await deliver(a, id);
    await vendorCash(a, id, "2100");
    expect(await balance(a)).toBe(110_00); // +200 − 90
    await refund(id, items[0].id, 1, "900");
    expect(await balance(a)).toBe(55_00);
    await refund(id, items[0].id, 1, "900");
    expect(await balance(a)).toBe(0);
    await allMatches();
  });

  it("paid short and fully refunded: nothing is left; a later cash correction adds entries, never edits", async () => {
    const o = await order([[a, 1]]);
    const { id, items } = o.part(a);
    await deliver(a, id);
    await vendorCash(a, id, "400", "Paid short");
    await refund(id, items[0].id, 1, "400");
    expect(await status(o.id)).toBe("REFUNDED");
    expect(await balance(a)).toBe(0);
    await allMatches();
    const entries = await db.vendorLedgerEntry.findMany({ orderBy: { id: "asc" } });
    expect(await adminCash(id, "VENDOR", "1300", "Customer had paid in full")).toEqual({ ok: true });
    expect(await balance(a)).toBe(-30_00); // 5% of the 600 not refunded
    expect(await db.vendorLedgerEntry.findMany({ where: { id: { in: entries.map((e) => e.id) } }, orderBy: { id: "asc" } })).toEqual(entries);
    await allMatches();
  });
});

describe("who holds the cash", () => {
  it("shop collects: the platform is only owed commission, and holds nothing", async () => {
    const o = await order([[a, 1]]);
    const id = o.part(a).id;
    expect((await vendorCash(a, id, "1300"))?.error).toMatch(/delivered first/);
    await deliver(a, id);
    expect(await balance(a)).toBe(-100_00);
    expect(await status(o.id)).toBe("PENDING"); // delivered is not the same as paid
    expect(await vendorCash(a, id, "1300")).toEqual({ ok: true });
    expect(await status(o.id)).toBe("PAID");
    expect(await balance(a)).toBe(-100_00);
    expect(await db.vendorLedgerEntry.count({ where: { type: "COD_RECEIVED" } })).toBe(0);
    expect((await vendorCash(a, id, "1300"))?.error).toMatch(/already recorded/);
    await allMatches();
  });

  it("platform collects: nothing is credited until an admin records the money, then it is paid out", async () => {
    const o = await order([[a, 1]]);
    const id = o.part(a).id;
    expect(await adminCash(id, "PLATFORM")).toEqual({ ok: true });
    await step(a, id, "CONFIRMED");
    // The shop can't move the cash back to itself.
    await step(a, id, "SHIPPED", { courier: "Platform courier", collector: "VENDOR" });
    await step(a, id, "DELIVERED");
    expect((await db.vendorOrder.findUniqueOrThrow({ where: { id } })).codCollector).toBe("PLATFORM");
    expect(await balance(a)).toBe(-100_00); // commission only, cash not received yet
    expect((await vendorCash(a, id, "1300"))?.error).toMatch(/acyncravers.lk collects/);
    expect(await adminCash(id, "PLATFORM", "1300")).toEqual({ ok: true });
    expect(await balance(a)).toBe(1200_00);
    expect(await status(o.id)).toBe("PAID");

    expect((await settle(a, "PAYOUT", "1200.01", "BOC-1"))?.error).toMatch(/more than/);
    expect(await settle(a, "PAYOUT", "1200", "BOC-1")).toEqual({ ok: true });
    expect(await balance(a)).toBe(0);
    await allMatches();
  });

  it("short cash needs a reason and keeps the order unpaid; a correction posts only the difference", async () => {
    const o = await order([[a, 1]]);
    const id = o.part(a).id;
    await deliver(a, id, "VENDOR_COURIER");
    expect((await vendorCash(a, id, "1300.01"))?.error).toMatch(/Enter that or less/);
    expect((await vendorCash(a, id, "1000"))?.error).toMatch(/note/);
    expect(await vendorCash(a, id, "1000", "Customer paid short")).toEqual({ ok: true });
    expect(await status(o.id)).toBe("PENDING");
    expect((await adminCash(id, "PLATFORM", "1300"))?.error).toMatch(/correction/);
    expect(await adminCash(id, "PLATFORM", "1300", "Courier paid the platform")).toEqual({ ok: true });
    expect(await balance(a)).toBe(1200_00);
    expect(await adminCash(id, "PLATFORM", "1250", "Bank fee")).toEqual({ ok: true });
    expect(await balance(a)).toBe(1150_00);
    expect(await adminCash(id, "VENDOR", "1300", "It was the shop after all")).toEqual({ ok: true });
    expect(await balance(a)).toBe(-100_00);
    expect(await status(o.id)).toBe("PAID");
    await allMatches();
  });

  it("an order with two shops is paid only when both parts are", async () => {
    const o = await order([[a, 1], [b, 1]]);
    await deliver(a, o.part(a).id);
    await vendorCash(a, o.part(a).id, "1300");
    expect(await status(o.id)).toBe("PENDING");
    await deliver(b, o.part(b).id);
    await vendorCash(b, o.part(b).id, "500");
    expect(await status(o.id)).toBe("PAID");
    expect([await balance(a), await balance(b)]).toEqual([-100_00, -50_00]);
  });

  it("other shops can't see or record another shop's cash", async () => {
    const o = await order([[a, 1]]);
    await deliver(a, o.part(a).id);
    expect((await vendorCash(b, o.part(a).id, "1300"))?.error).toBe("Unknown order.");
    as(a.user);
    await expect(finance.recordAdminCash(undefined, form({ id: o.part(a).id, collector: "PLATFORM", amount: "1300" }))).rejects.toThrow("FORBIDDEN");
    await expect(settleAs(a.user)).rejects.toThrow("FORBIDDEN");
  });
  const settleAs = (who: User) => {
    as(who);
    return finance.recordSettlement(undefined, form({ vendorId: a.id, kind: "PAYOUT", amount: "1", reference: "x-1" }));
  };
});

describe("ledger and settlement", () => {
  async function owing() {
    const o = await order([[a, 1]]);
    await deliver(a, o.part(a).id);
    await vendorCash(a, o.part(a).id, "1300");
    return o;
  }

  it("records the shop paying its commission, once per reference", async () => {
    await owing();
    expect((await settle(a, "PAYOUT", "10", "REF-1"))?.error).toMatch(/Nothing is owed/);
    expect((await settle(a, "VENDOR_PAYMENT", "100.01", "REF-1"))?.error).toMatch(/more than/);
    expect(await settle(a, "VENDOR_PAYMENT", "60", "REF-1")).toEqual({ ok: true });
    expect((await settle(a, "VENDOR_PAYMENT", "40", "ref-1"))?.error).toMatch(/already recorded/);
    expect(await settle(a, "VENDOR_PAYMENT", "40", "REF-2")).toEqual({ ok: true });
    expect(await balance(a)).toBe(0);
    expect(await db.adminAuditLog.count({ where: { action: "finance.vendorPayment" } })).toBe(2);
  });

  it("two admins paying out at once can't overpay", async () => {
    const o = await order([[a, 1]]);
    await adminCash(o.part(a).id, "PLATFORM");
    await deliver(a, o.part(a).id, "VENDOR");
    await adminCash(o.part(a).id, "PLATFORM", "1300");
    const results = await Promise.all([settle(a, "PAYOUT", "1200", "P-1"), settle(a, "PAYOUT", "1200", "P-2")]);
    expect(results.filter((r) => r?.ok)).toHaveLength(1);
    expect(await balance(a)).toBe(0);
  });

  it("the database refuses to change or delete ledger entries", async () => {
    await owing();
    await expect(db.vendorLedgerEntry.updateMany({ data: { amountCents: 1 } })).rejects.toThrow();
    await expect(db.vendorLedgerEntry.deleteMany({})).rejects.toThrow();
    expect(await balance(a)).toBe(-100_00);
  });

  it("an adjustment needs a reason and can't be posted twice by a double click", async () => {
    as(admin);
    const base = { vendorId: a.id, direction: "CREDIT", amount: "50", formKey: "8c1e6b1a-6b56-4a7e-9f0a-0d5c0f7f9a11" };
    expect((await finance.recordAdjustment(undefined, form({ ...base, note: "" })))?.error).toMatch(/Explain/);
    const results = await Promise.all([1, 2].map(() => finance.recordAdjustment(undefined, form({ ...base, note: "Coupon funded by us" }))));
    expect(results.filter((r) => r?.ok)).toHaveLength(1);
    expect(await balance(a)).toBe(50_00);
  });

  it("delivering twice at once charges commission once", async () => {
    const o = await order([[a, 1]]);
    const id = o.part(a).id;
    await step(a, id, "CONFIRMED");
    await step(a, id, "SHIPPED", { courier: "Domex", collector: "VENDOR" });
    const results = await Promise.all([step(a, id, "DELIVERED"), step(a, id, "DELIVERED")]);
    expect(results.filter((r) => r?.ok)).toHaveLength(1);
    expect(await balance(a)).toBe(-100_00);
  });
});

describe("cancellation", () => {
  it("customer cancels one shop's part before shipping: stock is back, the other part goes on, no commission", async () => {
    const o = await order([[a, 2], [b, 1]]);
    expect(await stock(a)).toBe(8);
    as(null);
    expect(await cancelMyOrderPart(undefined, form({ id: o.part(a).id, reason: "Ordered twice" }))).toEqual({ ok: true });
    expect(await stock(a)).toBe(10);
    expect(await stock(b)).toBe(9);
    expect(await db.vendorOrder.findUniqueOrThrow({ where: { id: o.part(a).id } })).toMatchObject({ status: "CANCELLED", cancelledBy: "CUSTOMER", cancelReason: "Ordered twice" });
    await deliver(b, o.part(b).id);
    await vendorCash(b, o.part(b).id, "500");
    expect(await status(o.id)).toBe("PAID");
    expect(await balance(a)).toBe(0);
    await allMatches();
  });

  it("strangers can't cancel, and nobody can after shipping except when delivery failed", async () => {
    const o = await order([[a, 1]]);
    const id = o.part(a).id;
    as(null);
    recentOrders = "";
    expect((await cancelMyOrderPart(undefined, form({ id })))?.error).toBe("Unknown order.");
    recentOrders = o.id;
    await step(a, id, "CONFIRMED");
    await step(a, id, "SHIPPED", { courier: "Domex", collector: "VENDOR" });
    as(null);
    expect((await cancelMyOrderPart(undefined, form({ id })))?.error).toMatch(/already shipped/);
    expect((await step(a, id, "CANCELLED"))?.error).toMatch(/reason/);
    expect(await step(a, id, "CANCELLED", { reason: "Customer refused the parcel" })).toEqual({ ok: true });
    expect(await stock(a)).toBe(10);
    expect(await balance(a)).toBe(0);
    expect(await status(o.id)).toBe("PENDING");
  });

  it("gives the coupon use back once the whole order is cancelled", async () => {
    await db.coupon.create({ data: { code: "ONCE", type: "PERCENT", value: 10, usageLimit: 1 } });
    const o = await order([[a, 1], [b, 1]], { couponCode: "ONCE" });
    const used = async () => (await db.coupon.findUniqueOrThrow({ where: { code: "ONCE" } })).usedCount;
    as(admin);
    await adminCancelOrderPart(undefined, form({ id: o.part(a).id, reason: "Fraud check" }));
    expect(await used()).toBe(1);
    await adminCancelOrderPart(undefined, form({ id: o.part(b).id, reason: "Fraud check" }));
    expect(await used()).toBe(0);
    expect(await db.adminAuditLog.count({ where: { action: "order.cancelPart" } })).toBe(2);
  });

  it("customer cancelling while the shop ships: exactly one wins and stock stays right", async () => {
    for (let i = 0; i < 5; i++) {
      const before = await stock(a);
      const o = await order([[a, 1]], { contact: { ...contact, phone: `+9477000000${i}` } }); // one phone may only have 3 open orders
      const id = o.part(a).id;
      await step(a, id, "CONFIRMED");
      as(a.user); // the customer is identified by the order cookie
      const [cancel, ship] = await Promise.all([
        cancelMyOrderPart(undefined, form({ id })),
        updateVendorOrder(undefined, form({ id, to: "SHIPPED", courier: "Domex", collector: "VENDOR" })),
      ]);
      expect([cancel?.ok, ship?.ok].filter(Boolean)).toHaveLength(1);
      expect(await stock(a)).toBe(cancel?.ok ? before : before - 1);
    }
  });
});

describe("returns and refunds", () => {
  async function delivered(quantity = 2, cash = true, collector: "VENDOR" | "PLATFORM" = "VENDOR") {
    const o = await order([[a, quantity]]);
    const part = o.part(a);
    if (collector === "PLATFORM") await adminCash(part.id, "PLATFORM");
    await deliver(a, part.id);
    if (cash) {
      const total = String((part.subtotalCents + part.shippingCents) / 100);
      expect(collector === "PLATFORM" ? await adminCash(part.id, "PLATFORM", total) : await vendorCash(a, part.id, total)).toEqual({ ok: true });
    }
    return { o, part, item: part.items[0].id };
  }
  const ask = (vendorOrderId: string, item: string, qty: number, reason = "DAMAGED") => {
    as(null);
    return returns.requestReturn(undefined, form({ vendorOrderId, reason, details: "The LED strip does not light up.", [`qty:${item}`]: String(qty) }));
  };
  const latest = () => db.returnRequest.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
  const vendorStep = (id: string, name: string, extra: Record<string, string> = {}, s = a) => {
    as(s.user);
    return returns.vendorReturnStep(undefined, form({ id, step: name, ...extra }));
  };
  const adminStep = (id: string, name: string, extra: Record<string, string> = {}) => {
    as(admin);
    return returns.adminReturnStep(undefined, form({ id, step: name, ...extra }));
  };
  const paid = { method: "BANK_TRANSFER", reference: "TRF-1" };

  it("full return for a shop fault: items and delivery back, commission given back, order refunded", async () => {
    const { o, part, item } = await delivered();
    expect(await ask(part.id, item, 2)).toEqual({ ok: true });
    const r = await latest();
    expect(r).toMatchObject({ itemsCents: 2000_00, requestedCents: 2300_00, type: "RETURN", status: "REQUESTED" });
    expect((await vendorStep(r.id, "REFUND", paid))?.error).toMatch(/moved on/);
    expect(await vendorStep(r.id, "APPROVE", { amount: "2300" })).toEqual({ ok: true });
    expect((await vendorStep(r.id, "REFUND", paid))?.error).toMatch(/moved on/);
    expect(await vendorStep(r.id, "RECEIVE", { restock: "on" })).toEqual({ ok: true });
    expect(await stock(a)).toBe(10);
    // The shop can't claim that the platform paid.
    expect(await vendorStep(r.id, "REFUND", { ...paid, payer: "PLATFORM" })).toEqual({ ok: true });
    expect(await latest()).toMatchObject({ status: "REFUNDED", refundPayer: "VENDOR", refundReference: "TRF-1" });
    expect(await balance(a)).toBe(0);
    expect(await status(o.id)).toBe("REFUNDED");
    await allMatches();
  });

  it("partial returns give commission back in proportion and never exceed what was bought", async () => {
    const { o, part, item } = await delivered(3);
    await ask(part.id, item, 1, "CHANGED_MIND");
    const first = await latest();
    expect(first.requestedCents).toBe(1000_00); // no delivery back for a change of mind
    await vendorStep(first.id, "APPROVE", { amount: "1000" });
    await vendorStep(first.id, "RECEIVE");
    expect(await stock(a)).toBe(7); // not restocked
    await vendorStep(first.id, "REFUND", paid);
    expect(await balance(a)).toBe(-200_00);
    expect(await status(o.id)).toBe("PAID");
    expect((await ask(part.id, item, 3))?.error).toMatch(/more than is left/);
    expect(await ask(part.id, item, 2)).toEqual({ ok: true });
    expect((await ask(part.id, item, 1))?.error).toMatch(/more than is left/);
    await allMatches();
  });

  it("asking twice at once creates one request", async () => {
    const { part, item } = await delivered(1);
    const results = await Promise.all([ask(part.id, item, 1), ask(part.id, item, 1)]);
    expect(results.filter((r) => r?.ok)).toHaveLength(1);
    expect(await db.returnRequest.count()).toBe(1);
  });

  it("refunding twice at once pays once", async () => {
    const { part, item } = await delivered(1);
    await ask(part.id, item, 1, "MISSING_ITEM");
    const r = await latest();
    await vendorStep(r.id, "APPROVE", { amount: "1000", note: "Item value" });
    const results = await Promise.all([vendorStep(r.id, "REFUND", paid), vendorStep(r.id, "REFUND", paid)]);
    expect(results.filter((x) => x?.ok)).toHaveLength(1);
    expect(await db.vendorLedgerEntry.count({ where: { type: "COMMISSION_REVERSAL" } })).toBe(1);
    await allMatches();
  });

  it("no refund before the cash is recorded, nor above it", async () => {
    const { part, item } = await delivered(1, false);
    await ask(part.id, item, 1, "MISSING_ITEM");
    const r = await latest();
    expect((await vendorStep(r.id, "APPROVE", { amount: "1300.01" }))?.error).toMatch(/at most/);
    expect((await vendorStep(r.id, "APPROVE", { amount: "900" }))?.error).toMatch(/note/);
    await vendorStep(r.id, "APPROVE", { amount: "1300" });
    expect((await vendorStep(r.id, "REFUND", paid))?.error).toMatch(/Record the cash/);
    await vendorCash(a, part.id, "1000", "Paid short");
    expect((await vendorStep(r.id, "REFUND", paid))?.error).toMatch(/left to refund/);
  });

  it("rejected → customer asks for a review → admin overturns and the platform refunds", async () => {
    const { o, part, item } = await delivered(1, true, "PLATFORM");
    expect(await balance(a)).toBe(1200_00);
    await ask(part.id, item, 1);
    const r = await latest();
    expect(await vendorStep(r.id, "REJECT", { note: "Looks used to us" })).toEqual({ ok: true });
    expect(await vendorStep(r.id, "APPROVE", { amount: "1300" })).toMatchObject({ error: expect.stringMatching(/moved on/) });
    as(null);
    expect(await returns.escalateReturn(undefined, form({ id: r.id, note: "It was broken in the box." }))).toEqual({ ok: true });
    expect((await returns.escalateReturn(undefined, form({ id: r.id, note: "Asking once again." })))?.error).toMatch(/once/);
    await adminStep(r.id, "APPROVE", { amount: "1300" });
    await adminStep(r.id, "RECEIVE");
    expect((await adminStep(r.id, "REFUND", paid))?.error).toMatch(/who paid/i);
    expect(await adminStep(r.id, "REFUND", { ...paid, payer: "PLATFORM" })).toEqual({ ok: true });
    expect(await balance(a)).toBe(0); // 1,300 cash − 100 commission + 100 back − 1,300 refund
    expect(await status(o.id)).toBe("REFUNDED");
    expect(await db.adminAuditLog.count({ where: { targetType: "ReturnRequest" } })).toBe(3);
    await allMatches();
  });

  it("is private to the customer and the shop, closes after the window, and can be withdrawn", async () => {
    const { part, item } = await delivered(1);
    const mine = recentOrders;
    recentOrders = "";
    expect((await ask(part.id, item, 1))?.error).toBe("Unknown order.");
    recentOrders = mine;
    await ask(part.id, item, 1);
    const r = await latest();
    expect((await vendorStep(r.id, "APPROVE", { amount: "1000" }, b))?.error).toBe("Unknown request.");
    as(null);
    expect(await returns.withdrawReturn(undefined, form({ id: r.id }))).toEqual({ ok: true });
    await db.vendorOrder.update({ where: { id: part.id }, data: { deliveredAt: new Date(Date.now() - 8 * 864e5) } });
    expect((await ask(part.id, item, 1))?.error).toMatch(/closed/);
  });
});

describe("reports and reconciliation", () => {
  it("adds up sales, cash, commission and balances per shop, and lists what to chase", async () => {
    const one = await order([[a, 1], [b, 1]]);
    await deliver(a, one.part(a).id);
    await vendorCash(a, one.part(a).id, "1300");
    await deliver(b, one.part(b).id, "VENDOR_COURIER"); // cash not recorded
    await settle(a, "VENDOR_PAYMENT", "30", "PART-1");
    const now = new Date();
    const period = parsePeriod(undefined, undefined, now);
    const rows = await reports.shopReport(period);
    expect(rows.map((r) => r.shopName)).toEqual(["alpha", "beta"]);
    expect(rows[0]).toMatchObject({ orders: 1, dueCents: 1300_00, deliveryCents: 300_00, shopCashCents: 1300_00, platformCashCents: 0, uncollectedCents: 0, commissionCents: 100_00, paidInCents: 30_00, balanceCents: -70_00 });
    expect(rows[1]).toMatchObject({ shopCashCents: 0, uncollectedCents: 500_00, commissionCents: 50_00, balanceCents: -50_00 });
    expect(await reports.shopReport(period, b.id)).toHaveLength(1);

    const check = await reports.reconciliation(now);
    expect(check.uncollected.map((p) => p.vendor.shopName)).toEqual(["beta"]);
    expect(check).toMatchObject({ uncollectedCount: 1, short: [], stale: [], mismatches: [] });
    expect(await reports.orderExportRows(period)).toHaveLength(2);
    expect(await reports.ledgerExportRows(period)).toHaveLength(3);
  });

  it("notices when an order and the ledger disagree", async () => {
    const o = await order([[a, 1]]);
    await deliver(a, o.part(a).id);
    await db.vendorOrder.update({ where: { id: o.part(a).id }, data: { commissionCents: 1 } });
    expect(await reports.ledgerMismatches()).toEqual([{ orderNumber: o.orderNumber, problem: expect.stringMatching(/Commission/) }]);
  });

  it("leaves orders from before the change alone", async () => {
    const o = await order([[a, 1]]);
    await db.vendorOrder.update({ where: { id: o.part(a).id }, data: { commissionBps: null, commissionCents: null, status: "DELIVERED", deliveredAt: new Date() } });
    await db.order.update({ where: { id: o.id }, data: { paymentStatus: "PAID" } });
    const check = await reports.reconciliation(new Date());
    expect(check).toMatchObject({ uncollectedCount: 0, mismatches: [] });
    expect(await balance(a)).toBe(0);
  });
});
