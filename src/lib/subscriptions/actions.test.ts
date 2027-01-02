import { beforeEach, describe, expect, it, vi } from "vitest";
import { signParams } from "@/lib/uploads/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: vi.fn(async () => false) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));

const tx = {
  $queryRaw: vi.fn(),
  subscription: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
  subscriptionPayment: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  plan: { create: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    plan: { findFirst: vi.fn() },
    subscription: { count: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { hasOversizedUpload } = await import("@/lib/uploads/stored-size");
const actions = await import("./actions");

const SECRET = "abcd";
const vendorUser = { id: "u1", name: "V", email: "v@x.lk", role: "VENDOR" as const };
const admin = { id: "admin", name: "A", email: "a@x.lk", role: "ADMIN" as const };
const plan = { id: "basic", priceCents: 150000, isActive: true, maxProducts: 20 };
const DAY = 24 * 60 * 60 * 1000;

function slip(publicId = "acyncravers/payment-slips/u1/slip") {
  return { publicId, version: 1, format: "jpg", signature: signParams({ public_id: publicId, version: 1 }, SECRET) };
}

function slipForm(s: object | null = slip(), planId = "basic") {
  const fd = new FormData();
  fd.set("planId", planId);
  fd.set("slip", s ? JSON.stringify(s) : "");
  return fd;
}

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED" } as never);
  vi.mocked(db.plan.findFirst).mockResolvedValue(plan as never);
  tx.subscription.findFirst.mockResolvedValue(null);
  tx.subscriptionPayment.count.mockResolvedValue(0);
});

describe("submitBankSlip", () => {
  it("requires the VENDOR role", async () => {
    await actions.submitBankSlip(undefined, slipForm());
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/subscription");
  });

  it("creates a PENDING bank subscription with a private slip ref and the plan price", async () => {
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({ ok: true });
    expect(tx.subscription.create).toHaveBeenCalledWith({
      data: {
        vendorId: "v1",
        planId: "basic",
        method: "BANK",
        payments: { create: { amountCents: 150000, slipUrl: "acyncravers/payment-slips/u1/slip.jpg" } },
      },
    });
  });

  it("adds a renewal payment to a live subscription of the same plan", async () => {
    tx.subscription.findFirst.mockResolvedValue({
      id: "s1",
      planId: "basic",
      status: "ACTIVE",
      currentPeriodEnd: new Date(Date.now() + 5 * DAY),
    } as never);
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({ ok: true });
    expect(tx.subscription.create).not.toHaveBeenCalled();
    expect(tx.subscriptionPayment.create).toHaveBeenCalledWith({
      data: { amountCents: 150000, slipUrl: "acyncravers/payment-slips/u1/slip.jpg", subscriptionId: "s1" },
    });
  });

  it("expires a stale live subscription before starting a new one", async () => {
    tx.subscription.findFirst.mockResolvedValue({
      id: "old",
      planId: "pro",
      status: "ACTIVE",
      currentPeriodEnd: new Date(Date.now() - 10 * DAY),
    } as never);
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({ ok: true });
    expect(tx.subscription.update).toHaveBeenCalledWith({ where: { id: "old" }, data: { status: "EXPIRED" } });
    expect(tx.subscription.create).toHaveBeenCalled();
  });

  it("blocks a second slip while one is under review", async () => {
    tx.subscriptionPayment.count.mockResolvedValue(1);
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({
      error: "A payment slip is already waiting for review.",
    });
    expect(tx.$queryRaw.mock.calls[0][0].join("?")).toMatch(/FROM "Vendor" WHERE id = \? FOR UPDATE/);
    expect(tx.subscription.create).not.toHaveBeenCalled();
    expect(tx.subscriptionPayment.create).not.toHaveBeenCalled();
  });

  it("asks to turn card auto-renew off first", async () => {
    tx.subscription.findFirst.mockResolvedValue({
      id: "s1", planId: "basic", status: "ACTIVE", method: "PAYHERE", payhereSubId: "420", currentPeriodEnd: new Date(Date.now() + 5 * DAY),
    } as never);
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({ error: expect.stringContaining("auto-renew") });
    expect(tx.subscriptionPayment.create).not.toHaveBeenCalled();
  });

  it("refuses a slip that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect(await actions.submitBankSlip(undefined, slipForm())).toEqual({ error: "Images must be 5 MB or smaller." });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects unverifiable or foreign slips", async () => {
    const forged = { ...slip(), signature: "0".repeat(40) };
    expect((await actions.submitBankSlip(undefined, slipForm(forged)))?.error).toMatch(/could not be verified/);
    const other = slip("acyncravers/payment-slips/u2/slip");
    expect((await actions.submitBankSlip(undefined, slipForm(other)))?.error).toMatch(/could not be verified/);
    expect((await actions.submitBankSlip(undefined, slipForm(null)))?.error).toBe("Upload your payment slip.");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses non-approved vendors and inactive plans", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ id: "v1", status: "SUSPENDED" } as never);
    expect((await actions.submitBankSlip(undefined, slipForm()))?.error).toMatch(/approved vendors/);
    vi.mocked(db.plan.findFirst).mockResolvedValueOnce(null);
    expect((await actions.submitBankSlip(undefined, slipForm()))?.error).toBe("That plan is not available.");
  });
});

describe("verifyPayment", () => {
  beforeEach(() => {
    vi.mocked(requireRole).mockResolvedValue(admin);
    tx.subscriptionPayment.findUnique.mockResolvedValue({
      id: "p1",
      subscription: { id: "s1", vendorId: "v1", currentPeriodEnd: null },
    });
    tx.subscriptionPayment.updateMany.mockResolvedValue({ count: 1 });
  });

  it("requires ADMIN, marks the slip verified and activates the subscription for one month", async () => {
    expect(await actions.verifyPayment(undefined, form({ id: "p1" }))).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    const { where, data } = tx.subscriptionPayment.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: "p1", status: "PENDING" });
    expect(data).toMatchObject({ status: "VERIFIED", verifiedById: "admin" });
    const days = (data.periodEnd.getTime() - data.periodStart.getTime()) / DAY;
    expect(days).toBeGreaterThanOrEqual(28);
    expect(days).toBeLessThanOrEqual(31);
    expect(tx.subscription.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { status: "ACTIVE", currentPeriodEnd: data.periodEnd },
    });
    expect(tx.subscription.updateMany).toHaveBeenCalledWith({
      where: { vendorId: "v1", id: { not: "s1" }, status: { in: ["ACTIVE", "PAST_DUE", "PENDING"] } },
      data: { status: "EXPIRED" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: "admin", actorEmail: "a@x.lk", action: "payment.verify", targetType: "SubscriptionPayment", targetId: "p1" }),
    });
  });

  it("extends from the current period end on early renewal", async () => {
    const end = new Date(Date.now() + 10 * DAY);
    tx.subscriptionPayment.findUnique.mockResolvedValue({
      id: "p1",
      subscription: { id: "s1", vendorId: "v1", currentPeriodEnd: end },
    });
    await actions.verifyPayment(undefined, form({ id: "p1" }));
    expect(tx.subscriptionPayment.updateMany.mock.calls[0][0].data.periodStart).toEqual(end);
  });

  it("only verifies pending payments", async () => {
    tx.subscriptionPayment.updateMany.mockResolvedValue({ count: 0 });
    expect(await actions.verifyPayment(undefined, form({ id: "p1" }))).toEqual({
      error: "Only pending payments can be verified.",
    });
    expect(tx.subscription.update).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
});

describe("rejectPayment", () => {
  beforeEach(() => vi.mocked(requireRole).mockResolvedValue(admin));

  it("stores the reason on a pending payment", async () => {
    tx.subscriptionPayment.updateMany.mockResolvedValue({ count: 1 });
    expect(await actions.rejectPayment(undefined, form({ id: "p1", reason: "Amount does not match" }))).toEqual({ ok: true });
    expect(tx.subscriptionPayment.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "p1", status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: "Amount does not match", verifiedById: "admin" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "payment.reject", targetId: "p1", note: "Amount does not match" }),
    });
  });

  it("requires a reason and a pending payment", async () => {
    expect((await actions.rejectPayment(undefined, form({ id: "p1", reason: "" })))?.error).toBeDefined();
    tx.subscriptionPayment.updateMany.mockResolvedValue({ count: 0 });
    expect(await actions.rejectPayment(undefined, form({ id: "p1", reason: "Amount does not match" }))).toEqual({
      error: "Only pending payments can be rejected.",
    });
  });
});

describe("plan CRUD", () => {
  const planForm = { name: "Basic", slug: "basic", price: "1500", maxProducts: "20", featuredSlots: "0", sortOrder: "1", isActive: "on" };
  beforeEach(() => vi.mocked(requireRole).mockResolvedValue(admin));

  it("creates a plan with the price in cents (ADMIN only)", async () => {
    tx.plan.create.mockResolvedValueOnce({ id: "plan1" });
    expect(await actions.createPlan(undefined, form(planForm))).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    expect(tx.plan.create).toHaveBeenCalledWith({
      data: { name: "Basic", slug: "basic", priceCents: 150000, maxProducts: 20, featuredSlots: 0, sortOrder: 1, isActive: true },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "plan.create", targetType: "Plan", targetId: "plan1", note: "Basic" }),
    });
  });

  it("reports a duplicate slug", async () => {
    tx.plan.create.mockRejectedValueOnce({ code: "P2002" });
    expect(await actions.createPlan(undefined, form(planForm))).toEqual({ error: "Another plan already uses this slug." });
  });

  it("updates a plan", async () => {
    tx.plan.updateMany.mockResolvedValue({ count: 1 });
    expect(await actions.updatePlan(undefined, form({ ...planForm, id: "basic", price: "2000" }))).toEqual({ ok: true });
    expect(tx.plan.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: "basic" }, data: { priceCents: 200000 } });
  });

  it("deletes only unused plans", async () => {
    vi.mocked(db.subscription.count).mockResolvedValueOnce(2);
    expect((await actions.deletePlan(undefined, form({ id: "basic" })))?.error).toMatch(/deactivate/);
    expect(tx.plan.deleteMany).not.toHaveBeenCalled();
    vi.mocked(db.subscription.count).mockResolvedValueOnce(0);
    tx.plan.deleteMany.mockResolvedValueOnce({ count: 1 });
    expect(await actions.deletePlan(undefined, form({ id: "basic" }))).toEqual({ ok: true });
    expect(tx.plan.deleteMany).toHaveBeenCalledWith({ where: { id: "basic" } });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "plan.delete", targetId: "basic" }) });
  });
});
