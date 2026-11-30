import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));
const tx = {
  coupon: { create: vi.fn(), updateMany: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    coupon: { create: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { refresh } = await import("next/cache");
const { createAdminCoupon, createVendorCoupon, setAdminCouponActive, setVendorCouponActive } = await import("./actions");

const admin = { id: "a1", name: "Admin", email: "admin@x.lk", role: "ADMIN" as const };
const vendorUser = { id: "u2", name: "Shop", email: "shop@x.lk", role: "VENDOR" as const };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const valid = { code: "glow10", type: "PERCENT", value: "10", expiresOn: "", usageLimit: "50" };

beforeEach(() => {
  vi.clearAllMocks();
  tx.coupon.create.mockResolvedValue({ id: "c1" });
  tx.coupon.updateMany.mockResolvedValue({ count: 1 });
  vi.mocked(db.coupon.updateMany).mockResolvedValue({ count: 1 });
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED" } as never);
});

describe("admin coupons", () => {
  beforeEach(() => vi.mocked(requireRole).mockResolvedValue(admin));

  it("needs ADMIN", async () => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(createAdminCoupon(undefined, form(valid))).rejects.toThrow("REDIRECT");
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    expect(tx.coupon.create).not.toHaveBeenCalled();
  });

  it("creates a platform-wide coupon and audits it in the same transaction", async () => {
    expect(await createAdminCoupon(undefined, form(valid))).toEqual({ ok: true });
    expect(tx.coupon.create).toHaveBeenCalledWith({
      data: { code: "GLOW10", type: "PERCENT", value: 10, expiresAt: null, usageLimit: 50, vendorId: null },
      select: { id: true },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: "a1", action: "coupon.create", targetType: "Coupon", targetId: "c1", note: "GLOW10" }),
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps what was typed on invalid input, a past expiry or a taken code", async () => {
    const bad = await createAdminCoupon(undefined, form({ ...valid, value: "150" }));
    expect(bad).toMatchObject({ error: expect.stringMatching(/1 to 100/), values: { code: "glow10", value: "150" } });
    expect((await createAdminCoupon(undefined, form({ ...valid, expiresOn: "2020-01-01" })))?.error).toMatch(/today or later/);
    expect(tx.coupon.create).not.toHaveBeenCalled();

    tx.coupon.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    expect(await createAdminCoupon(undefined, form(valid))).toMatchObject({ error: expect.stringMatching(/already taken/), values: { code: "glow10" } });
  });

  it("switches any coupon off/on with an audit row, refusing no-op changes", async () => {
    expect(await setAdminCouponActive(undefined, form({ id: "c1", active: "false" }))).toEqual({ ok: true });
    expect(tx.coupon.updateMany).toHaveBeenCalledWith({ where: { id: "c1", isActive: true }, data: { isActive: false } });
    expect(tx.adminAuditLog.create.mock.calls[0][0].data).toMatchObject({ action: "coupon.disable", targetId: "c1" });

    tx.coupon.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await setAdminCouponActive(undefined, form({ id: "c1", active: "true" })))?.error).toMatch(/already active/);
    expect(tx.adminAuditLog.create).toHaveBeenCalledTimes(1);
  });
});

describe("vendor coupons", () => {
  beforeEach(() => vi.mocked(requireRole).mockResolvedValue(vendorUser));

  it("creates a coupon for the vendor's own shop only", async () => {
    expect(await createVendorCoupon(undefined, form({ ...valid, type: "FIXED", value: "250", vendorId: "v-other" }))).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"]);
    expect(db.vendor.findUnique).toHaveBeenCalledWith({ where: { userId: "u2" }, select: { id: true, status: true } });
    expect(db.coupon.create).toHaveBeenCalledWith({
      data: { code: "GLOW10", type: "FIXED", value: 250_00, expiresAt: null, usageLimit: 50, vendorId: "v1" },
      select: { id: true },
    });
  });

  it("refuses shops that aren't approved", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "PENDING" } as never);
    expect((await createVendorCoupon(undefined, form(valid)))?.error).toMatch(/approved/);
    expect((await setVendorCouponActive(undefined, form({ id: "c1", active: "false" })))?.error).toMatch(/approved/);
    expect(db.coupon.create).not.toHaveBeenCalled();
    expect(db.coupon.updateMany).not.toHaveBeenCalled();
  });

  it("only toggles the vendor's own coupons", async () => {
    expect(await setVendorCouponActive(undefined, form({ id: "c1", active: "false" }))).toEqual({ ok: true });
    expect(db.coupon.updateMany).toHaveBeenCalledWith({ where: { id: "c1", vendorId: "v1", isActive: true }, data: { isActive: false } });

    vi.mocked(db.coupon.updateMany).mockResolvedValueOnce({ count: 0 }); // another shop's or an admin coupon
    expect((await setVendorCouponActive(undefined, form({ id: "c-admin", active: "false" })))?.error).toMatch(/not found/);
  });
});
