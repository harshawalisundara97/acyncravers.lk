import { beforeAll, describe, expect, it, vi } from "vitest";

/** Storefront search on a real Postgres database: every word must match, in any order (defect 7). */
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const { db } = await import("@/lib/db");
const { productListWhere } = await import("@/lib/storefront/catalog");
const { rentalListWhere } = await import("@/lib/rentals/rules");
const { listSitemapPaths } = await import("@/lib/storefront/queries");
const { postListWhere } = await import("@/lib/lost-found/rules");

const now = new Date();

beforeAll(async () => {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);

  const category = await db.category.create({ data: { name: "Bags", slug: "bags" } });
  const plan = await db.plan.create({ data: { name: "Test", slug: "test", priceCents: 1000_00, maxProducts: 100 } });
  const owner = await db.user.create({ data: { email: "shop@example.com", role: "VENDOR" } });
  await db.vendor.create({
    data: {
      userId: owner.id,
      shopName: "Glow District",
      slug: "glow-district",
      status: "APPROVED",
      subscriptions: { create: { planId: plan.id, method: "BANK", status: "ACTIVE", currentPeriodEnd: new Date(now.getTime() + 30 * 864e5) } },
      products: {
        create: [
          { name: "Holographic Festival Backpack", slug: "backpack", description: "Shiny and roomy.", priceCents: 100, status: "ACTIVE", categoryId: category.id },
          { name: "Plain Backpack", slug: "plain", description: "Black canvas.", priceCents: 100, status: "ACTIVE", categoryId: category.id },
          { name: "Holographic Draft Backpack", slug: "draft", priceCents: 100, status: "DRAFT", categoryId: category.id },
        ],
      },
      rentalItems: { create: { name: "Smoke Machine", slug: "smoke", description: "Thick white fog.", dailyPriceCents: 100, quantity: 1, status: "ACTIVE" } },
    },
  });
  const demo = await db.user.create({ data: { email: "demo@example.com", role: "VENDOR" } });
  await db.vendor.create({
    data: {
      userId: demo.id, shopName: "Demo", slug: "demo", status: "APPROVED", isDemo: true,
      products: { create: { name: "Showpiece", slug: "showpiece", priceCents: 100, status: "ACTIVE", categoryId: category.id } },
    },
  });
  await db.lostFoundPost.create({
    data: {
      userId: owner.id, kind: "LOST", category: "KEYS_ID", title: "Silver house keys", description: "On a red ribbon.",
      eventName: "NYE Beach", happenedOn: now, contactPhone: "+94771234567",
    },
  });
});

const products = async (q: string) =>
  (await db.product.findMany({ where: productListWhere({ q, sort: "newest", page: 1 }, now), select: { slug: true } })).map((p) => p.slug).sort();

describe("product search", () => {
  it.each(["holographic backpack", "backpack holographic", "  BACKPACK   festival ", "Holographic Festival Backpack"])("finds the product for %j", async (q) => {
    expect(await products(q)).toEqual(["backpack"]);
  });

  it("matches words across name, description and shop, and still needs all of them", async () => {
    expect(await products("roomy backpack glow")).toEqual(["backpack"]);
    expect(await products("backpack")).toEqual(["backpack", "plain"]);
    expect(await products("backpack umbrella")).toEqual([]);
  });
});

it("rentals and Lost & Found search the same way", async () => {
  expect(await db.rentalItem.count({ where: rentalListWhere({ q: "fog machine", page: 1 }, now) })).toBe(1);
  expect(await db.rentalItem.count({ where: rentalListWhere({ q: "fog laser", page: 1 }, now) })).toBe(0);
  expect(await db.lostFoundPost.count({ where: postListWhere({ q: "keys silver ribbon", page: 1 }, now) })).toBe(1);
  expect(await db.lostFoundPost.count({ where: postListWhere({ q: "keys gold", page: 1 }, now) })).toBe(0);
});

it("the sitemap lists public pages only: no drafts, no demo shops", async () => {
  const paths = (await listSitemapPaths(now)).map((p) => p.path);
  expect(paths.sort()).toEqual(
    ["/categories/bags", "/shop/glow-district", "/shop/glow-district/backpack", "/shop/glow-district/plain", "/rentals/glow-district/smoke"].sort(),
  );
});
