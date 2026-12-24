import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));

const tx = {
  category: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  product: { updateMany: vi.fn() },
  review: { updateMany: vi.fn() },
  lostFoundPost: { updateMany: vi.fn() },
  order: { findUnique: vi.fn(), updateMany: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const actions = await import("./actions");

const admin = { id: "admin", name: "A", email: "a@x.lk", role: "ADMIN" as const };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

function audited(action: string, targetId: string, note?: string | null) {
  return {
    data: expect.objectContaining({ actorId: "admin", actorEmail: "a@x.lk", action, targetId, ...(note !== undefined ? { note } : {}) }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue(admin);
});

describe("admin-only", () => {
  const calls = [
    () => actions.createCategory(undefined, form({ name: "Lights" })),
    () => actions.updateCategory(undefined, form({ id: "c1", name: "Lights" })),
    () => actions.deleteCategory(undefined, form({ id: "c1" })),
    () => actions.hideProduct(undefined, form({ id: "p1", reason: "Counterfeit" })),
    () => actions.unhideProduct(undefined, form({ id: "p1" })),
    () => actions.markOrderPaid(undefined, form({ id: "o1" })),
    () => actions.hideReview(undefined, form({ id: "r1", reason: "Abusive language" })),
    () => actions.unhideReview(undefined, form({ id: "r1" })),
    () => actions.hideLostFoundPost(undefined, form({ id: "l1", reason: "Selling phones" })),
    () => actions.unhideLostFoundPost(undefined, form({ id: "l1" })),
  ];

  it.each(calls.map((call, i) => [i, call] as const))("action %i requires ADMIN and changes nothing otherwise", async (_i, call) => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(call()).rejects.toThrow("REDIRECT:/forbidden");
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("categories", () => {
  it("creates a category with a slug from the name and audits it", async () => {
    tx.category.create.mockResolvedValueOnce({ id: "c9" });
    expect(await actions.createCategory(undefined, form({ name: "Glow Sticks & Lights", sortOrder: "3" }))).toEqual({ ok: true });
    expect(tx.category.create).toHaveBeenCalledWith({
      data: { name: "Glow Sticks & Lights", slug: "glow-sticks-lights", parentId: null, sortOrder: 3 },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("category.create", "c9", "Glow Sticks & Lights"));
  });

  it("refuses a sub-category as parent", async () => {
    tx.category.findUnique.mockResolvedValueOnce({ id: "sub", parentId: "top" });
    const result = await actions.createCategory(undefined, form({ name: "Lights", parentId: "sub" }));
    expect(result?.error).toMatch(/two levels/);
    expect(tx.category.create).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("reports a duplicate slug", async () => {
    tx.category.create.mockRejectedValueOnce({ code: "P2002" });
    expect(await actions.createCategory(undefined, form({ name: "Lights" }))).toEqual({
      error: "Another category already uses this slug.",
    });
  });

  it("validates the name", async () => {
    expect((await actions.createCategory(undefined, form({ name: "" })))?.error).toBe("Name is required.");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("updates a category and refuses nesting one that has sub-categories", async () => {
    tx.category.findUnique
      .mockResolvedValueOnce({ id: "c1", _count: { children: 0 } })
      .mockResolvedValueOnce({ id: "top", parentId: null });
    expect(await actions.updateCategory(undefined, form({ id: "c1", name: "Lights", slug: "lights", parentId: "top" }))).toEqual({ ok: true });
    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { name: "Lights", slug: "lights", parentId: "top", sortOrder: 0 },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("category.update", "c1"));

    tx.category.findUnique
      .mockResolvedValueOnce({ id: "c1", _count: { children: 2 } })
      .mockResolvedValueOnce({ id: "top", parentId: null });
    expect((await actions.updateCategory(undefined, form({ id: "c1", name: "Lights", parentId: "top" })))?.error).toMatch(
      /sub-categories/,
    );
  });

  it("deletes only empty categories", async () => {
    tx.category.findUnique.mockResolvedValueOnce({ id: "c1", name: "Lights", _count: { products: 3, children: 0 } });
    expect((await actions.deleteCategory(undefined, form({ id: "c1" })))?.error).toMatch(/Products/);
    tx.category.findUnique.mockResolvedValueOnce({ id: "c1", name: "Lights", _count: { products: 0, children: 1 } });
    expect((await actions.deleteCategory(undefined, form({ id: "c1" })))?.error).toMatch(/sub-categories/);
    expect(tx.category.delete).not.toHaveBeenCalled();

    tx.category.findUnique.mockResolvedValueOnce({ id: "c1", name: "Lights", _count: { products: 0, children: 0 } });
    expect(await actions.deleteCategory(undefined, form({ id: "c1" }))).toEqual({ ok: true });
    expect(tx.category.delete).toHaveBeenCalledWith({ where: { id: "c1" } });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("category.delete", "c1", "Lights"));
  });
});

describe("product moderation", () => {
  it("hides a visible product with the reason and audits it", async () => {
    tx.product.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.hideProduct(undefined, form({ id: "p1", reason: "Counterfeit brand" }))).toEqual({ ok: true });
    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", hiddenAt: null },
      data: { hiddenAt: expect.any(Date), hiddenReason: "Counterfeit brand" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("product.hide", "p1", "Counterfeit brand"));
  });

  it("needs a reason and refuses an already-hidden product", async () => {
    expect((await actions.hideProduct(undefined, form({ id: "p1", reason: "bad" })))?.error).toMatch(/reason/);
    tx.product.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.hideProduct(undefined, form({ id: "p1", reason: "Counterfeit brand" })))?.error).toMatch(/already hidden/);
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("unhides a hidden product", async () => {
    tx.product.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.unhideProduct(undefined, form({ id: "p1" }))).toEqual({ ok: true });
    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", hiddenAt: { not: null } },
      data: { hiddenAt: null, hiddenReason: null },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("product.unhide", "p1", null));
  });
});

describe("review moderation", () => {
  it("hides a visible review with the reason and audits it in the same transaction", async () => {
    tx.review.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.hideReview(undefined, form({ id: "r1", reason: "Abusive language" }))).toEqual({ ok: true });
    expect(tx.review.updateMany).toHaveBeenCalledWith({
      where: { id: "r1", hiddenAt: null },
      data: { hiddenAt: expect.any(Date), hiddenReason: "Abusive language" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("review.hide", "r1", "Abusive language"));
    expect(tx.adminAuditLog.create.mock.calls[0][0].data.targetType).toBe("Review");
  });

  it("needs a reason and refuses an already-hidden review", async () => {
    expect((await actions.hideReview(undefined, form({ id: "r1", reason: "" })))?.error).toMatch(/reason/);
    expect(db.$transaction).not.toHaveBeenCalled();
    tx.review.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.hideReview(undefined, form({ id: "r1", reason: "Abusive language" })))?.error).toMatch(/already hidden/);
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("unhides a hidden review and refuses one that isn't hidden", async () => {
    tx.review.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.unhideReview(undefined, form({ id: "r1" }))).toEqual({ ok: true });
    expect(tx.review.updateMany).toHaveBeenCalledWith({
      where: { id: "r1", hiddenAt: { not: null } },
      data: { hiddenAt: null, hiddenReason: null },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("review.unhide", "r1", null));
    tx.review.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.unhideReview(undefined, form({ id: "r1" })))?.error).toMatch(/not hidden/);
  });
});

describe("Lost & Found moderation (T-23)", () => {
  it("hides a post with the reason and audits it in the same transaction", async () => {
    tx.lostFoundPost.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.hideLostFoundPost(undefined, form({ id: "l1", reason: "Selling phones" }))).toEqual({ ok: true });
    expect(tx.lostFoundPost.updateMany).toHaveBeenCalledWith({
      where: { id: "l1", hiddenAt: null },
      data: { hiddenAt: expect.any(Date), hiddenReason: "Selling phones" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("lostFound.hide", "l1", "Selling phones"));
    expect(tx.adminAuditLog.create.mock.calls[0][0].data.targetType).toBe("LostFoundPost");
  });

  it("needs a reason and refuses an already-hidden post", async () => {
    expect((await actions.hideLostFoundPost(undefined, form({ id: "l1", reason: "" })))?.error).toMatch(/reason/);
    expect(db.$transaction).not.toHaveBeenCalled();
    tx.lostFoundPost.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.hideLostFoundPost(undefined, form({ id: "l1", reason: "Selling phones" })))?.error).toMatch(/already hidden/);
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("unhides a hidden post and refuses one that isn't hidden", async () => {
    tx.lostFoundPost.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.unhideLostFoundPost(undefined, form({ id: "l1" }))).toEqual({ ok: true });
    expect(tx.lostFoundPost.updateMany).toHaveBeenCalledWith({
      where: { id: "l1", hiddenAt: { not: null } },
      data: { hiddenAt: null, hiddenReason: null },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("lostFound.unhide", "l1", null));
    tx.lostFoundPost.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.unhideLostFoundPost(undefined, form({ id: "l1" })))?.error).toMatch(/not hidden/);
  });
});

describe("markOrderPaid", () => {
  const order = {
    id: "o1",
    orderNumber: "ACR-261126-ABC123",
    paymentMethod: "COD",
    paymentStatus: "PENDING",
    vendorOrders: [{ status: "DELIVERED" }, { status: "CANCELLED" }],
  };

  it("marks a fully delivered COD order PAID and audits it", async () => {
    tx.order.findUnique.mockResolvedValueOnce(order);
    tx.order.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.markOrderPaid(undefined, form({ id: "o1" }))).toEqual({ ok: true });
    expect(tx.order.updateMany).toHaveBeenCalledWith({
      where: { id: "o1", paymentStatus: "PENDING" },
      data: { paymentStatus: "PAID" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(audited("order.markPaid", "o1", "ACR-261126-ABC123"));
  });

  it("refuses while a shop part is open", async () => {
    tx.order.findUnique.mockResolvedValueOnce({ ...order, vendorOrders: [{ status: "SHIPPED" }] });
    expect((await actions.markOrderPaid(undefined, form({ id: "o1" })))?.error).toMatch(/delivered yet|every shop/);
    expect(tx.order.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a second (concurrent) record", async () => {
    tx.order.findUnique.mockResolvedValueOnce(order);
    tx.order.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await actions.markOrderPaid(undefined, form({ id: "o1" })))?.error).toMatch(/already recorded/);
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("reports an unknown order", async () => {
    tx.order.findUnique.mockResolvedValueOnce(null);
    expect(await actions.markOrderPaid(undefined, form({ id: "zzz" }))).toEqual({ error: "Unknown order." });
  });
});
