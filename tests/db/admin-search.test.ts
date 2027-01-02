import { createElement, type ComponentType } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

/** Admin lists find words in any order (TASK-075): the real pages on a real Postgres database. */
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({})); // Auth.js doesn't load outside Next
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn(async () => ({ id: "admin", role: "ADMIN" })) }));

const { db } = await import("@/lib/db");

type Page = ComponentType<{ searchParams: Promise<Record<string, string>> }>;
const pages = {
  products: (await import("@/app/admin/products/page")).default,
  rentals: (await import("@/app/admin/rentals/page")).default,
  "lost-found": (await import("@/app/admin/lost-found/page")).default,
  users: (await import("@/app/admin/users/page")).default,
  orders: (await import("@/app/admin/orders/page")).default,
  reviews: (await import("@/app/admin/reviews/page")).default,
} as unknown as Record<string, Page>;

/** The page as the admin sees it after searching for `q`. */
async function search(list: string, q: string, extra: Record<string, string> = {}) {
  const stream = await renderToReadableStream(createElement(pages[list], { searchParams: Promise.resolve({ q, ...extra }) }));
  await stream.allReady;
  return new Response(stream).text();
}

beforeAll(async () => {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  const category = await db.category.create({ data: { name: "Glow", slug: "glow" } });
  const owner = await db.user.create({ data: { email: "shop@example.com", role: "VENDOR" } });
  const customer = await db.user.create({ data: { email: "nimal@example.com", name: "Nimal Kumara Perera", phone: "+94771234567" } });
  const vendor = await db.vendor.create({ data: { userId: owner.id, shopName: "Alpha Lights", slug: "alpha", status: "APPROVED" } });
  const product = await db.product.create({
    data: { vendorId: vendor.id, categoryId: category.id, name: "Neon Glow Stick", slug: "stick", priceCents: 100, status: "ACTIVE" },
  });
  await db.rentalItem.create({ data: { vendorId: vendor.id, name: "Thick Smoke Machine", slug: "smoke", description: "Fog.", dailyPriceCents: 100, quantity: 1 } });
  await db.lostFoundPost.create({
    data: {
      userId: customer.id, kind: "LOST", category: "KEYS_ID", title: "Silver house keys", description: "On a red ribbon.",
      eventName: "NYE Beach", happenedOn: new Date(), contactPhone: "+94771234567",
    },
  });
  await db.order.create({
    data: {
      orderNumber: "ACR-270102-ABCDEF", shippingName: "Nimal Kumara Perera", shippingPhone: "+94771234567", shippingLine1: "1 Galle Road",
      shippingCity: "Colombo", shippingDistrict: "Colombo", paymentMethod: "COD", subtotalCents: 100, totalCents: 100,
      vendorOrders: {
        create: { vendorId: vendor.id, subtotalCents: 100, items: { create: { productId: product.id, productName: "Neon Glow Stick", unitPriceCents: 100, quantity: 1 } } },
      },
    },
  });
  await db.review.create({
    data: { productId: product.id, vendorId: vendor.id, customerId: customer.id, rating: 5, comment: "Really bright all night." },
  });
});

describe.each([
  // list, text that shows the record was found, words out of order, words from different fields
  ["products", "Neon Glow Stick", "stick neon", "alpha stick"],
  ["rentals", "Thick Smoke Machine", "machine thick", "alpha smoke"],
  ["lost-found", "Silver house keys", "keys silver", "ribbon nye nimal@example.com"],
  ["users", "nimal@example.com", "perera nimal", "perera 7712345"],
  ["orders", "ACR-270102-ABCDEF", "perera nimal", "perera abcdef 7712345"],
  ["reviews", "Really bright all night.", "night bright", "stick alpha bright nimal@example.com"],
])("admin %s", (list, found, reordered, acrossFields) => {
  it.each([reordered, acrossFields, `  ${reordered.toUpperCase()}  `])("finds the record for %j", async (q) => {
    expect(await search(list, q)).toContain(found);
  });

  it("still needs every word", async () => {
    expect(await search(list, `${reordered} umbrella`)).not.toContain(found);
  });
});

describe.each([["users", "nimal@example.com"], ["orders", "ACR-270102-ABCDEF"]])("a phone number in admin %s (TASK-079)", (list, found) => {
  it.each(["0771234567", "077 123 4567", "077-123-4567", "94771234567", "+94771234567", "+94 77 123 4567", "perera 0771234567", "0771234", "1234567"])(
    "is found when typed as %j",
    async (q) => {
      expect(await search(list, q)).toContain(found);
    },
  );

  it.each(["0771234568", "077 123 4568", "0711234567"])("is not found for another number, %j", async (q) => {
    expect(await search(list, q)).not.toContain(found);
  });
});

it("keeps the other filters while searching", async () => {
  expect(await search("products", "stick neon", { hidden: "1" })).not.toContain("Neon Glow Stick");
  expect(await search("users", "perera nimal", { role: "VENDOR" })).not.toContain("nimal@example.com");
});
