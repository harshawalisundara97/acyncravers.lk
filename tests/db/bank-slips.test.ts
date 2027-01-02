import { createHash } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

/** One bank slip waits for approval at a time, even when several are sent together (TASK-072), on a real Postgres database. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: async () => false })); // would ask Cloudinary
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
type User = { id: string; name: string | null; email: string | null; role: "CUSTOMER" | "VENDOR" | "ADMIN" };
let user: User;
vi.mock("@/lib/auth/guards", () => ({
  requireRole: async (roles: string[]) => {
    if (!roles.includes(user.role)) throw new Error("FORBIDDEN");
    return user;
  },
}));

const { db } = await import("@/lib/db");
const { rejectPayment, submitBankSlip } = await import("@/lib/subscriptions/actions");

const select = { id: true, name: true, email: true, role: true } as const;
const WAITING = { error: "A payment slip is already waiting for review." };
let owner: User, admin: User;
let vendorId: string, planId: string;

/** A genuinely signed slip, different for each `n`. */
const slip = (n: number) => {
  const publicId = `acyncravers/payment-slips/${owner.id}/slip${n}`;
  const signature = createHash("sha1").update(`public_id=${publicId}&version=1secret`).digest("hex");
  const fd = new FormData();
  fd.set("planId", planId);
  fd.set("slip", JSON.stringify({ publicId, version: 1, format: "jpg", signature }));
  return fd;
};
const sendTogether = (count: number) => Promise.all(Array.from({ length: count }, (_, n) => submitBankSlip(undefined, slip(n))));

beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", "secret");
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  admin = await db.user.create({ data: { email: "admin@example.com", role: "ADMIN" }, select });
  owner = await db.user.create({ data: { email: "shop@example.com", role: "VENDOR" }, select });
  user = owner;
  planId = (await db.plan.create({ data: { name: "Test", slug: "test", priceCents: 1000_00, maxProducts: 100 } })).id;
  vendorId = (await db.vendor.create({ data: { userId: owner.id, shopName: "Alpha", slug: "alpha", status: "APPROVED" } })).id;
});

const days = (n: number) => new Date(Date.now() + n * 864e5);
it.each([
  ["a first plan", null, 1],
  ["a renewal", { status: "ACTIVE", currentPeriodEnd: days(5) }, 1],
  ["a plan not paid yet", { status: "PENDING" }, 1],
  ["a plan that ran out", { status: "ACTIVE", currentPeriodEnd: days(-10) }, 2],
] as const)("saves one of several slips sent together for %s", async (_, before, subscriptions) => {
  if (before) await db.subscription.create({ data: { vendorId, planId, method: "BANK", ...before } });
  const results = await sendTogether(5);
  expect(results.filter((r) => r?.ok)).toHaveLength(1);
  expect(results.filter((r) => r?.error)).toEqual(Array(4).fill(WAITING));
  expect(await db.subscriptionPayment.count({ where: { status: "PENDING" } })).toBe(1);
  expect(await db.subscription.count()).toBe(subscriptions);
});

it("takes a new slip once the waiting one is rejected", async () => {
  expect(await submitBankSlip(undefined, slip(1))).toEqual({ ok: true });
  expect(await submitBankSlip(undefined, slip(2))).toEqual(WAITING);
  const waiting = await db.subscriptionPayment.findFirstOrThrow();
  const reject = new FormData();
  reject.set("id", waiting.id);
  reject.set("reason", "Wrong amount");
  user = admin;
  expect(await rejectPayment(undefined, reject)).toEqual({ ok: true });
  user = owner;
  expect(await submitBankSlip(undefined, slip(2))).toEqual({ ok: true });
  expect(await db.subscriptionPayment.count({ where: { status: "PENDING" } })).toBe(1);
  expect(await db.subscription.count()).toBe(1);
});
