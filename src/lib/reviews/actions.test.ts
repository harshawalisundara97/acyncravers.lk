import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    product: { findFirst: vi.fn() },
    orderItem: { findFirst: vi.fn() },
    review: { upsert: vi.fn() },
  },
}));

const { requireUser } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { refresh } = await import("next/cache");
const { submitReview } = await import("./actions");

const customer = { id: "u1", name: "Nimal Perera", email: "n@x.lk", role: "CUSTOMER" as const };
const product = { id: "p1", vendorId: "v1", vendor: { userId: "vendor-user" } };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue(customer);
  vi.mocked(db.product.findFirst).mockResolvedValue(product as never);
  vi.mocked(db.orderItem.findFirst).mockResolvedValue({ id: "oi1" } as never);
});

describe("submitReview", () => {
  it("requires sign-in", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("REDIRECT:/sign-in"));
    await expect(submitReview(undefined, form({ productId: "p1", rating: "5" }))).rejects.toThrow("REDIRECT");
    expect(db.review.upsert).not.toHaveBeenCalled();
  });

  it("creates or updates the verified buyer's review (one per product), keeping any admin hide", async () => {
    expect(await submitReview(undefined, form({ productId: "p1", rating: "4", comment: " Bright! " }))).toEqual({ ok: true });
    expect(db.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: "p1", status: "ACTIVE", hiddenAt: null }) }),
    );
    expect(db.orderItem.findFirst).toHaveBeenCalledWith({
      where: { productId: "p1", vendorOrder: { status: "DELIVERED", order: { customerId: "u1" } } },
      select: { id: true },
    });
    expect(db.review.upsert).toHaveBeenCalledWith({
      where: { productId_customerId: { productId: "p1", customerId: "u1" } },
      create: { productId: "p1", vendorId: "v1", customerId: "u1", rating: 4, comment: "Bright!" },
      update: { rating: 4, comment: "Bright!" },
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("refuses a buyer without a delivered order item", async () => {
    vi.mocked(db.orderItem.findFirst).mockResolvedValueOnce(null);
    expect((await submitReview(undefined, form({ productId: "p1", rating: "5" })))?.error).toMatch(/received this product/);
    expect(db.review.upsert).not.toHaveBeenCalled();
  });

  it("refuses the product's own vendor", async () => {
    vi.mocked(requireUser).mockResolvedValueOnce({ ...customer, id: "vendor-user", role: "VENDOR" });
    expect((await submitReview(undefined, form({ productId: "p1", rating: "5" })))?.error).toMatch(/own product/);
    expect(db.review.upsert).not.toHaveBeenCalled();
  });

  it("refuses a product that is no longer on the storefront", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValueOnce(null);
    expect((await submitReview(undefined, form({ productId: "p1", rating: "5" })))?.error).toMatch(/no longer available/);
    expect(db.review.upsert).not.toHaveBeenCalled();
  });

  it("validates the rating before touching the database", async () => {
    expect((await submitReview(undefined, form({ productId: "p1", rating: "9" })))?.error).toMatch(/1 to 5 stars/);
    expect(db.product.findFirst).not.toHaveBeenCalled();
  });
});
