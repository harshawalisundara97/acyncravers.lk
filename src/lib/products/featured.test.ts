import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/subscriptions/server", () => ({ getProductAllowance: vi.fn(), getFeaturedSlots: vi.fn() }));

const tx = {
  $queryRaw: vi.fn(),
  product: { findFirst: vi.fn(), count: vi.fn(), update: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    product: { updateMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { getFeaturedSlots } = await import("@/lib/subscriptions/server");
const { db } = await import("@/lib/db");
const { refresh } = await import("next/cache");
const { setProductFeatured } = await import("./actions");

const vendorUser = { id: "u1", name: "V", email: "v@x.lk", role: "VENDOR" as const };
const active = { status: "ACTIVE", hiddenAt: null, isFeatured: false };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const feature = () => setProductFeatured(undefined, form({ id: "p1", featured: "true" }));
const unfeature = () => setProductFeatured(undefined, form({ id: "p1", featured: "false" }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED" } as never);
  vi.mocked(getFeaturedSlots).mockResolvedValue(2);
  tx.product.findFirst.mockResolvedValue(active);
  tx.product.count.mockResolvedValue(1);
  vi.mocked(db.product.updateMany).mockResolvedValue({ count: 1 });
});

describe("setProductFeatured — feature", () => {
  it("needs VENDOR and an approved shop", async () => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(feature()).rejects.toThrow("REDIRECT");
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/products");

    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ id: "v1", status: "PENDING" } as never);
    expect((await feature())?.error).toMatch(/approved vendors/);
    expect(tx.product.update).not.toHaveBeenCalled();
  });

  it("rejects invalid input", async () => {
    expect((await setProductFeatured(undefined, form({ id: "p1", featured: "yes" })))?.error).toBe("Unknown product.");
    expect((await setProductFeatured(undefined, form({ featured: "true" })))?.error).toBe("Unknown product.");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("locks the vendor row, counts and features own product inside one transaction", async () => {
    expect(await feature()).toEqual({ ok: true });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [sql, vendorId] = tx.$queryRaw.mock.calls[0];
    expect(sql.join("?")).toMatch(/FROM "Vendor" WHERE id = \? FOR UPDATE/);
    expect(vendorId).toBe("v1");
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.product.count.mock.invocationCallOrder[0]);
    expect(tx.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "p1", vendorId: "v1" } }));
    expect(tx.product.count).toHaveBeenCalledWith({ where: { vendorId: "v1", isFeatured: true } });
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { isFeatured: true, featuredAt: expect.any(Date) },
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("refuses when every slot is used", async () => {
    tx.product.count.mockResolvedValue(2);
    expect((await feature())?.error).toMatch(/allows 2 featured products/);
    expect(tx.product.update).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuses with no live plan / a plan without slots", async () => {
    vi.mocked(getFeaturedSlots).mockResolvedValue(0);
    tx.product.count.mockResolvedValue(0);
    expect((await feature())?.error).toMatch(/no featured slots/);
    expect(tx.product.update).not.toHaveBeenCalled();
  });

  it("refuses another shop's, draft, hidden or already featured products", async () => {
    tx.product.findFirst.mockResolvedValueOnce(null);
    expect((await feature())?.error).toBe("Unknown product.");
    tx.product.findFirst.mockResolvedValueOnce({ ...active, status: "DRAFT" });
    expect((await feature())?.error).toMatch(/Only active/);
    tx.product.findFirst.mockResolvedValueOnce({ ...active, hiddenAt: new Date() });
    expect((await feature())?.error).toMatch(/Hidden by the admin/);
    tx.product.findFirst.mockResolvedValueOnce({ ...active, isFeatured: true });
    expect((await feature())?.error).toMatch(/already featured/);
    expect(tx.product.update).not.toHaveBeenCalled();
  });
});

describe("setProductFeatured — unfeature", () => {
  it("clears the flag on the vendor's own featured product, whatever the plan", async () => {
    vi.mocked(getFeaturedSlots).mockResolvedValue(0);
    expect(await unfeature()).toEqual({ ok: true });
    expect(db.product.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", vendorId: "v1", isFeatured: true },
      data: { isFeatured: false, featuredAt: null },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("reports when nothing changed (not owned or not featured)", async () => {
    vi.mocked(db.product.updateMany).mockResolvedValue({ count: 0 });
    expect((await unfeature())?.error).toMatch(/not featured/);
    expect(refresh).not.toHaveBeenCalled();
  });
});
