import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

/** "Sell with us" tells a shop to choose a plan only when it has none (DEF-021, TASK-077): the real page on a real Postgres database. */
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/auth", () => ({})); // Auth.js doesn't load outside Next
let userId: string;
vi.mock("@/lib/auth/guards", () => ({ getCurrentUser: async () => ({ id: userId, role: "VENDOR" }), requireUser: vi.fn(), requireRole: vi.fn() }));

const { db } = await import("@/lib/db");
const { default: BecomeAVendorPage } = await import("@/app/become-a-vendor/page");

const page = async () => {
  const stream = await renderToReadableStream(createElement(BecomeAVendorPage));
  await stream.allReady;
  return new Response(stream).text();
};
const days = (n: number) => new Date(Date.now() + n * 864e5);
let vendorId: string, planId: string;

beforeEach(async () => {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  userId = (await db.user.create({ data: { email: "shop@example.com", role: "VENDOR" } })).id;
  vendorId = (await db.vendor.create({ data: { userId, shopName: "Alpha", slug: "alpha", status: "APPROVED" } })).id;
  planId = (await db.plan.create({ data: { name: "Basic", slug: "basic", priceCents: 1000_00, maxProducts: 10 } })).id;
});

it.each([
  ["with a running plan", { status: "ACTIVE", currentPeriodEnd: days(20) }, true],
  ["without a plan", null, false],
  ["whose plan ran out long ago", { status: "ACTIVE", currentPeriodEnd: days(-60) }, false],
  ["whose first payment is still being checked", { status: "PENDING" }, false],
] as const)("a shop %s", async (_, subscription, active) => {
  if (subscription) await db.subscription.create({ data: { vendorId, planId, method: "BANK", ...subscription } });
  const html = await page();
  expect(html.includes("has an active plan")).toBe(active);
  expect(html.includes("choose a plan to start selling")).toBe(!active);
});
