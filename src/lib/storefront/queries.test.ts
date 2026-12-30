import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/db", () => ({
  db: {
    product: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    vendor: { findMany: vi.fn(), findFirst: vi.fn() },
    category: { findMany: vi.fn(), findUnique: vi.fn() },
    wishlistItem: { findMany: vi.fn() },
    rentalItem: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  },
}));

const { db } = await import("@/lib/db");
const { visibleProductWhere, visibleVendorWhere } = await import("@/lib/subscriptions/rules");
const { connection } = await import("next/server");
const {
  getFilterOptions,
  getHomeProducts,
  getShopRentals,
  getVisibleProduct,
  getVisibleRental,
  getVisibleVendor,
  getWishlist,
  listProducts,
  listRentals,
} = await import("./queries");

const now = new Date("2026-11-25T12:00:00Z");
// Paid periods must end after now − 3 days grace.
const liveCutoff = new Date("2026-11-22T12:00:00Z");
const liveSubscription = { status: { in: ["ACTIVE", "PAST_DUE"] }, currentPeriodEnd: { gt: liveCutoff } };
// Approved with a live subscription, or a platform demo shop (browsable, never purchasable).
const visibleVendor = {
  status: "APPROVED",
  OR: [{ isDemo: true }, { subscriptions: { some: liveSubscription } }],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(db.product.findMany).mockResolvedValue([]);
  vi.mocked(db.vendor.findMany).mockResolvedValue([]);
  vi.mocked(db.category.findMany).mockResolvedValue([]);
});

describe("listProducts", () => {
  it("only queries ACTIVE products of approved vendors with a live subscription", async () => {
    vi.mocked(db.product.count).mockResolvedValue(30);
    await listProducts({ sort: "newest", page: 2 }, now);
    const expected = { status: "ACTIVE", hiddenAt: null, vendor: visibleVendor };
    expect(db.product.count).toHaveBeenCalledWith({ where: expected });
    const args = vi.mocked(db.product.findMany).mock.calls[0][0];
    expect(args?.where).toEqual(expected);
    expect(args).toMatchObject({ skip: 24, take: 24 });
  });

  it("keeps visibility when narrowing to one shop", async () => {
    vi.mocked(db.product.count).mockResolvedValue(0);
    await listProducts({ sort: "newest", page: 1, vendor: "neon-hub" }, now);
    expect(vi.mocked(db.product.count).mock.calls[0][0]?.where).toMatchObject({
      status: "ACTIVE",
      vendor: { ...visibleVendor, slug: "neon-hub" },
    });
  });
});

describe("getHomeProducts", () => {
  it("uses the visibility filter for featured and newest rows", async () => {
    await getHomeProducts(now);
    const [featured, newest] = vi.mocked(db.product.findMany).mock.calls.map((c) => c[0]?.where);
    expect(featured).toEqual({ ...visibleProductWhere(now), isFeatured: true });
    expect(newest).toEqual(visibleProductWhere(now));
    const featuredArgs = vi.mocked(db.product.findMany).mock.calls[0][0] as { select: { vendor: { select: { subscriptions: unknown } } } };
    expect(featuredArgs.select.vendor.select.subscriptions).toMatchObject({ where: liveSubscription, take: 1 });
  });

  it("caps featured products at each shop's live slots and returns card data only", async () => {
    const card = (id: string, vendorId: string, day: number, slots: number) => ({
      id,
      name: id,
      slug: id,
      priceCents: 1000,
      vendorId,
      featuredAt: new Date(Date.UTC(2026, 10, day)),
      vendor: { shopName: vendorId, slug: vendorId, subscriptions: [{ plan: { featuredSlots: slots } }] },
      images: [],
      variants: [],
    });
    vi.mocked(db.product.findMany).mockResolvedValueOnce([
      card("a3", "shop-a", 3, 2),
      card("b1", "shop-b", 2, 6),
      card("a2", "shop-a", 2, 2),
      card("a1", "shop-a", 1, 2),
    ] as never);
    const { featured } = await getHomeProducts(now);
    expect(featured.map((p) => p.id)).toEqual(["b1", "a2", "a1"]);
    expect(featured[0]).toEqual({ id: "b1", name: "b1", slug: "b1", priceCents: 1000, vendor: { shopName: "shop-b", slug: "shop-b", isDemo: undefined }, images: [], variants: [] });
  });
});

describe("getFilterOptions", () => {
  it("lists only public shops", async () => {
    await getFilterOptions(now);
    expect(vi.mocked(db.vendor.findMany).mock.calls[0][0]?.where).toEqual(visibleVendorWhere(now));
  });
});

describe("single shop / product lookups", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  it("finds a shop only while it is visible, at request time", async () => {
    vi.mocked(db.vendor.findFirst).mockResolvedValue(null);
    expect(await getVisibleVendor("closed-shop")).toBeNull();
    expect(connection).toHaveBeenCalled();
    expect(vi.mocked(db.vendor.findFirst).mock.calls[0][0]?.where).toEqual({ ...visibleVendor, slug: "closed-shop" });
  });

  it("finds a product by vendor slug + product slug with full visibility", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(null);
    expect(await getVisibleProduct("neon-hub", "glow-stick")).toBeNull();
    expect(vi.mocked(db.product.findFirst).mock.calls[0][0]?.where).toEqual({
      status: "ACTIVE",
      hiddenAt: null,
      slug: "glow-stick",
      vendor: { ...visibleVendor, slug: "neon-hub" },
    });
  });
});

describe("getWishlist", () => {
  it("skips the product query when nothing is saved", async () => {
    vi.mocked(db.wishlistItem.findMany).mockResolvedValue([]);
    expect(await getWishlist("u1", now)).toEqual([]);
    expect(db.product.findMany).not.toHaveBeenCalled();
  });

  it("loads only the user's items and card data only for visible products", async () => {
    const saved = new Date("2026-11-24T10:00:00Z");
    vi.mocked(db.wishlistItem.findMany).mockResolvedValue([
      { productId: "p1", createdAt: saved, product: { name: "Glow stick" } },
      { productId: "p2", createdAt: saved, product: { name: "Hidden hat" } },
    ] as never);
    vi.mocked(db.product.findMany).mockResolvedValue([{ id: "p1", name: "Glow stick" }] as never);

    const entries = await getWishlist("u1", now);
    expect(vi.mocked(db.wishlistItem.findMany).mock.calls[0][0]?.where).toEqual({ userId: "u1" });
    expect(vi.mocked(db.product.findMany).mock.calls[0][0]?.where).toEqual({
      ...visibleProductWhere(now),
      id: { in: ["p1", "p2"] },
    });
    expect(entries.map((e) => e.available)).toEqual([true, false]);
  });
});

describe("rentals", () => {
  const visibleRental = { status: "ACTIVE", hiddenAt: null, vendor: { ...visibleVendor, isDemo: false } };

  it("lists only ACTIVE rentals of visible shops, paged", async () => {
    vi.mocked(db.rentalItem.count).mockResolvedValue(30);
    vi.mocked(db.rentalItem.findMany).mockResolvedValue([]);
    await listRentals({ page: 2 }, now);
    expect(db.rentalItem.count).toHaveBeenCalledWith({ where: visibleRental });
    expect(vi.mocked(db.rentalItem.findMany).mock.calls[0][0]).toMatchObject({ where: visibleRental, skip: 24, take: 24 });
  });

  it("keeps visibility for a shop's rentals and a rental page lookup", async () => {
    vi.mocked(db.rentalItem.findMany).mockResolvedValue([]);
    await getShopRentals("v1", now);
    expect(vi.mocked(db.rentalItem.findMany).mock.calls[0][0]?.where).toEqual({ ...visibleRental, vendorId: "v1" });

    vi.useFakeTimers({ now });
    try {
      vi.mocked(db.rentalItem.findFirst).mockResolvedValue(null);
      expect(await getVisibleRental("neon-hub", "fog")).toBeNull();
      expect(connection).toHaveBeenCalled();
      expect(vi.mocked(db.rentalItem.findFirst).mock.calls[0][0]?.where).toEqual({
        status: "ACTIVE",
        hiddenAt: null,
        slug: "fog",
        vendor: { ...visibleVendor, isDemo: false, slug: "neon-hub" },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
