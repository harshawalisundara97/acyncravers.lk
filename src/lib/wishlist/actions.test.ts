import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    product: { findFirst: vi.fn() },
    wishlistItem: { findUnique: vi.fn(), count: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  },
}));

const { requireUser } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { refresh } = await import("next/cache");
const { toggleWishlist } = await import("./actions");
const { MAX_WISHLIST_ITEMS } = await import("./rules");

const customer = { id: "u1", name: "Nimal Perera", email: "n@x.lk", role: "CUSTOMER" as const };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue(customer);
  vi.mocked(db.product.findFirst).mockResolvedValue({ id: "p1" } as never);
  vi.mocked(db.wishlistItem.findUnique).mockResolvedValue(null);
  vi.mocked(db.wishlistItem.count).mockResolvedValue(0);
});

describe("toggleWishlist", () => {
  it("requires sign-in", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("REDIRECT:/sign-in"));
    await expect(toggleWishlist(undefined, form({ productId: "p1", intent: "add" }))).rejects.toThrow("REDIRECT");
    expect(db.wishlistItem.upsert).not.toHaveBeenCalled();
    expect(db.wishlistItem.deleteMany).not.toHaveBeenCalled();
  });

  it("saves a visible product for the signed-in user", async () => {
    expect(await toggleWishlist(undefined, form({ productId: "p1", intent: "add" }))).toEqual({ saved: true });
    expect(db.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: "p1", status: "ACTIVE", hiddenAt: null }) }),
    );
    expect(db.wishlistItem.upsert).toHaveBeenCalledWith({
      where: { userId_productId: { userId: "u1", productId: "p1" } },
      create: { userId: "u1", productId: "p1" },
      update: {},
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("refuses a product that is not on the storefront", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValueOnce(null);
    expect((await toggleWishlist(undefined, form({ productId: "p9", intent: "add" })))?.error).toMatch(/no longer available/);
    expect(db.wishlistItem.upsert).not.toHaveBeenCalled();
  });

  it("refuses a new item when the wishlist is full", async () => {
    vi.mocked(db.wishlistItem.count).mockResolvedValueOnce(MAX_WISHLIST_ITEMS);
    expect((await toggleWishlist(undefined, form({ productId: "p1", intent: "add" })))?.error).toMatch(/full/);
    expect(db.wishlistItem.upsert).not.toHaveBeenCalled();
  });

  it("treats saving an already-saved product as done, even when full", async () => {
    vi.mocked(db.wishlistItem.findUnique).mockResolvedValueOnce({ id: "w1" } as never);
    vi.mocked(db.wishlistItem.count).mockResolvedValueOnce(MAX_WISHLIST_ITEMS);
    expect(await toggleWishlist(undefined, form({ productId: "p1", intent: "add" }))).toEqual({ saved: true });
    expect(db.wishlistItem.upsert).not.toHaveBeenCalled();
  });

  it("removes only the user's own item, even if the product is gone from the storefront", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(null);
    expect(await toggleWishlist(undefined, form({ productId: "p1", intent: "remove" }))).toEqual({ saved: false });
    expect(db.wishlistItem.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", productId: "p1" } });
    expect(db.product.findFirst).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("validates input before touching the database", async () => {
    expect((await toggleWishlist(undefined, form({ productId: "p1", intent: "steal" })))?.error).toBeTruthy();
    expect((await toggleWishlist(undefined, form({ intent: "add" })))?.error).toBeTruthy();
    expect(db.product.findFirst).not.toHaveBeenCalled();
    expect(db.wishlistItem.deleteMany).not.toHaveBeenCalled();
  });
});
