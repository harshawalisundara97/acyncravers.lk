import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Plan checkouts by card that meet another checkout, a bank slip or a payment (TASK-078), on a real Postgres database. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: async () => false })); // would ask Cloudinary
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const owner = { id: "", name: "Nimal Perera", email: "shop@example.com", role: "VENDOR" as const };
vi.mock("@/lib/auth/guards", () => ({ requireRole: async () => owner }));

const { db } = await import("@/lib/db");
const { startPayhereCheckout, submitBankSlip } = await import("@/lib/subscriptions/actions");
const { subscriptionIdFromOrderId } = await import("@/lib/subscriptions/payhere");
const { applyPayhereNotify } = await import("@/lib/subscriptions/payhere-notify");

let vendorId: string, basic: string, pro: string;

const payByCard = (planId: string) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ planId, phone: "0771234567", address: "12 Galle Road", city: "Colombo" })) fd.set(k, v);
  return startPayhereCheckout(fd);
};
const sendSlip = (planId: string) => {
  const publicId = `acyncravers/payment-slips/${owner.id}/slip`;
  const signature = createHash("sha1").update(`public_id=${publicId}&version=1secret`).digest("hex");
  const fd = new FormData();
  fd.set("planId", planId);
  fd.set("slip", JSON.stringify({ publicId, version: 1, format: "jpg", signature }));
  return submitBankSlip(undefined, fd);
};

beforeEach(async () => {
  for (const [k, v] of Object.entries({
    CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "123", CLOUDINARY_API_SECRET: "secret",
    PAYHERE_MERCHANT_ID: "1211149", PAYHERE_MERCHANT_SECRET: "sandbox-secret", PAYHERE_MODE: "", PAYHERE_SANDBOX_CHECKOUT: "true", VERCEL_ENV: "",
  })) vi.stubEnv(k, v);
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  owner.id = (await db.user.create({ data: { email: owner.email, role: "VENDOR" } })).id;
  vendorId = (await db.vendor.create({ data: { userId: owner.id, shopName: "Alpha", slug: "alpha", status: "APPROVED" } })).id;
  basic = (await db.plan.create({ data: { name: "Basic", slug: "basic", priceCents: 1000_00, maxProducts: 10 } })).id;
  pro = (await db.plan.create({ data: { name: "Pro", slug: "pro", priceCents: 3000_00, maxProducts: 100 } })).id;
});

it.each([
  ["a first plan", null, 1],
  ["a plan that ran out", { status: "ACTIVE", currentPeriodEnd: new Date(Date.now() - 10 * 864e5) }, 2],
] as const)("card checkouts started together for %s share one unpaid subscription", async (_, before, subscriptions) => {
  if (before) await db.subscription.create({ data: { vendorId, planId: basic, method: "BANK", ...before } });
  const results = await Promise.all(Array.from({ length: 5 }, () => payByCard(basic)));
  const ids = results.map((r) => (r.ok ? subscriptionIdFromOrderId(r.fields.order_id) : r.error));
  const unpaid = await db.subscription.findMany({ where: { status: "PENDING" } });
  expect(unpaid).toHaveLength(1);
  expect(new Set(ids)).toEqual(new Set([unpaid[0].id]));
  expect(await db.subscription.count()).toBe(subscriptions);
});

it("a card checkout never changes the plan of a slip sent at the same moment", async () => {
  for (let round = 0; round < 10; round++) {
    await db.subscription.deleteMany();
    if (round % 2) await db.subscription.create({ data: { vendorId, planId: pro, method: "PAYHERE" } });
    const [slip] = await Promise.all([sendSlip(basic), payByCard(pro)]);
    expect(slip).toEqual({ ok: true });
    const subs = await db.subscription.findMany({ select: { planId: true, method: true, payments: { select: { amountCents: true } } } });
    expect(subs).toEqual([{ planId: basic, method: "BANK", payments: [{ amountCents: 1000_00 }] }]);
  }
});

describe("a card payment confirmed in the middle of", () => {
  it.each([["another card checkout", payByCard], ["sending a slip", sendSlip]] as const)("%s keeps the plan that was paid", async (_, act) => {
    const sub = await db.subscription.create({ data: { vendorId, planId: basic, method: "PAYHERE" } });
    const paid = { status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 864e5), payhereSubId: "420" } as const;
    let acting: ReturnType<typeof act>;
    await db.$transaction(async (tx) => {
      await tx.subscription.update({ where: { id: sub.id }, data: paid }); // the notification, not committed yet
      acting = act(pro);
      await new Promise((resolve) => setTimeout(resolve, 500)); // it has read the unpaid plan by now
    });
    const result = await acting!;
    expect(await db.subscription.findMany()).toEqual([expect.objectContaining({ ...paid, id: sub.id, planId: basic, method: "PAYHERE" })]);
    expect(await db.subscriptionPayment.count()).toBe(0);
    expect(result).toEqual({ error: "Renew your current plan; plan changes are not available yet." });
  });
});

it("a payment and new checkouts arriving together leave one paid plan", async () => {
  for (let round = 0; round < 10; round++) {
    await db.subscription.deleteMany();
    const first = await payByCard(basic);
    if (!first.ok) throw new Error(first.error);
    const notice = {
      order_id: first.fields.order_id, status_code: "2", message_type: "AUTHORIZATION_SUCCESS", payhere_currency: "LKR",
      payhere_amount: "1000.00", payment_id: `pay${round}`, subscription_id: `42${round}`,
    };
    const [outcome] = await Promise.all([applyPayhereNotify(notice, new Date()), payByCard(basic), payByCard(basic)]);
    expect(outcome).toBe("activated");
    expect(await db.subscription.findMany({ select: { status: true, planId: true, payhereSubId: true, _count: { select: { payments: true } } } })).toEqual([
      { status: "ACTIVE", planId: basic, payhereSubId: `42${round}`, _count: { payments: 1 } },
    ]);
  }
});
