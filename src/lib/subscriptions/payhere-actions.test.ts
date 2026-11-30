import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/payhere/api", () => ({ cancelPayhereSubscription: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    plan: { findFirst: vi.fn() },
    subscription: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    subscriptionPayment: { count: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { cancelPayhereSubscription } = await import("@/lib/payhere/api");
const actions = await import("./actions");

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
const SECRET = "sandbox-secret";
const DAY = 24 * 60 * 60 * 1000;
const vendorUser = { id: "u1", name: "Nimal Perera", email: "v@x.lk", role: "VENDOR" as const };
const plan = { id: "basic", name: "Basic", priceCents: 150000, isActive: true, maxProducts: 20 };
const liveSub = (over: object = {}) => ({
  id: "cmsub000000001",
  planId: "basic",
  status: "ACTIVE",
  method: "BANK",
  payhereSubId: null,
  currentPeriodEnd: new Date(Date.now() + 10 * DAY),
  ...over,
});

function form(over: Record<string, string> = {}) {
  const fd = new FormData();
  const fields = { planId: "basic", phone: "077 123 4567", address: "12 Galle Road", city: "Colombo", ...over };
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PAYHERE_MERCHANT_ID", "1211149");
  vi.stubEnv("PAYHERE_MERCHANT_SECRET", SECRET);
  vi.stubEnv("PAYHERE_MODE", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://acyncravers.lk");
  vi.stubEnv("PAYHERE_NOTIFY_URL", "");
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED", shopName: "Bass Shop" } as never);
  vi.mocked(db.plan.findFirst).mockResolvedValue(plan as never);
  vi.mocked(db.subscription.findFirst).mockResolvedValue(null);
  vi.mocked(db.subscription.create).mockResolvedValue({ id: "cmnew00000001" } as never);
  vi.mocked(db.subscriptionPayment.count).mockResolvedValue(0);
});

describe("startPayhereCheckout", () => {
  it("requires the VENDOR role and PayHere config", async () => {
    vi.stubEnv("PAYHERE_MERCHANT_SECRET", "");
    const result = await actions.startPayhereCheckout(form());
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/subscription");
    expect(result.ok).toBeFalsy();
    expect(db.subscription.create).not.toHaveBeenCalled();
  });

  it("creates a PENDING PayHere subscription and returns signed sandbox recurring fields", async () => {
    const result = await actions.startPayhereCheckout(form());
    expect(db.subscription.create).toHaveBeenCalledWith({ data: { vendorId: "v1", planId: "basic", method: "PAYHERE" } });
    if (!result.ok) throw new Error(result.error);
    expect(result.action).toBe("https://sandbox.payhere.lk/pay/checkout");
    const f = result.fields;
    expect(f).toMatchObject({
      merchant_id: "1211149",
      amount: "1500.00",
      currency: "LKR",
      recurrence: "1 Month",
      duration: "Forever",
      first_name: "Nimal",
      last_name: "Perera",
      email: "v@x.lk",
      phone: "+94771234567",
      address: "12 Galle Road",
      city: "Colombo",
      country: "Sri Lanka",
      return_url: "https://acyncravers.lk/vendor/subscription?payhere=return",
      cancel_url: "https://acyncravers.lk/vendor/subscription?payhere=cancelled",
      notify_url: "https://acyncravers.lk/api/payhere/notify",
    });
    expect(f.order_id).toMatch(/^SUB-cmnew00000001-/);
    expect(f.hash).toBe(md5(`1211149${f.order_id}1500.00LKR${md5(SECRET)}`));
    expect(JSON.stringify(result)).not.toContain(SECRET);
  });

  it("uses the live URL only in live mode, and the notify override", async () => {
    vi.stubEnv("PAYHERE_MODE", "live");
    vi.stubEnv("PAYHERE_NOTIFY_URL", "https://tunnel.example/api/payhere/notify");
    const result = await actions.startPayhereCheckout(form());
    if (!result.ok) throw new Error(result.error);
    expect(result.action).toBe("https://www.payhere.lk/pay/checkout");
    expect(result.fields.notify_url).toBe("https://tunnel.example/api/payhere/notify");
  });

  it("renews a live slip-paid plan without changing it before payment", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub() as never);
    const result = await actions.startPayhereCheckout(form());
    if (!result.ok) throw new Error(result.error);
    expect(result.fields.order_id).toMatch(/^SUB-cmsub000000001-/);
    expect(db.subscription.create).not.toHaveBeenCalled();
    expect(db.subscription.update).not.toHaveBeenCalled();
  });

  it("reuses a pending subscription", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub({ status: "PENDING", currentPeriodEnd: null }) as never);
    await actions.startPayhereCheckout(form());
    expect(db.subscription.update).toHaveBeenCalledWith({ where: { id: "cmsub000000001" }, data: { planId: "basic", method: "PAYHERE" } });
  });

  it("refuses a second auto-renew, a pending slip, bad input and non-approved vendors", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub({ method: "PAYHERE", payhereSubId: "420" }) as never);
    expect((await actions.startPayhereCheckout(form())).ok).toBeFalsy();
    vi.mocked(db.subscription.findFirst).mockResolvedValue(null);
    vi.mocked(db.subscriptionPayment.count).mockResolvedValue(1);
    expect((await actions.startPayhereCheckout(form())).ok).toBeFalsy();
    vi.mocked(db.subscriptionPayment.count).mockResolvedValue(0);
    expect(await actions.startPayhereCheckout(form({ phone: "123" }))).toEqual({ error: expect.stringContaining("mobile") });
    expect((await actions.startPayhereCheckout(form({ city: "" }))).ok).toBeFalsy();
    vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "PENDING", shopName: "S" } as never);
    expect((await actions.startPayhereCheckout(form())).ok).toBeFalsy();
    expect(db.subscription.create).not.toHaveBeenCalled();
  });
});

describe("cancelAutoRenew", () => {
  it("cancels at PayHere, then clears the PayHere id (period kept)", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub({ method: "PAYHERE", payhereSubId: "420" }) as never);
    vi.mocked(cancelPayhereSubscription).mockResolvedValue({ ok: true });
    expect(await actions.cancelAutoRenew()).toEqual({ ok: true });
    expect(cancelPayhereSubscription).toHaveBeenCalledWith(expect.objectContaining({ merchantId: "1211149" }), "420");
    expect(db.subscription.updateMany).toHaveBeenCalledWith({
      where: { id: "cmsub000000001", payhereSubId: "420" },
      data: { payhereSubId: null },
    });
  });

  it("keeps auto-renew on when PayHere refuses", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub({ method: "PAYHERE", payhereSubId: "420" }) as never);
    vi.mocked(cancelPayhereSubscription).mockResolvedValue({ ok: false, error: "nope" });
    expect(await actions.cancelAutoRenew()).toEqual({ error: "nope" });
    expect(db.subscription.updateMany).not.toHaveBeenCalled();
  });

  it("errors when auto-renew is not on", async () => {
    expect(await actions.cancelAutoRenew()).toEqual({ error: "Auto-renew is not on." });
    expect(cancelPayhereSubscription).not.toHaveBeenCalled();
  });
});

describe("submitBankSlip while auto-renewing", () => {
  it("asks to turn auto-renew off first", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(liveSub({ method: "PAYHERE", payhereSubId: "420" }) as never);
    const fd = new FormData();
    fd.set("planId", "basic");
    fd.set("slip", JSON.stringify({ publicId: "acyncravers/payment-slips/u1/s", version: 1, format: "jpg", signature: "a".repeat(40) }));
    expect(await actions.submitBankSlip(undefined, fd)).toEqual({ error: expect.stringContaining("auto-renew") });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
