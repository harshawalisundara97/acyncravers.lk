import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const tx = {
  $queryRaw: vi.fn(),
  subscription: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  subscriptionPayment: { findUnique: vi.fn(), create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) },
}));

const { applyPayhereNotify } = await import("./payhere-notify");

const now = new Date("2026-11-28T00:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const SUB_ID = "cmsub000000001";
const base = {
  order_id: `SUB-${SUB_ID}-abc`,
  status_code: "2",
  payhere_currency: "LKR",
  payhere_amount: "1500.00",
  payment_id: "320025023469",
  subscription_id: "420075032251",
  message_type: "AUTHORIZATION_SUCCESS",
};
const subRow = (over: object = {}) => ({
  id: SUB_ID,
  vendorId: "v1",
  status: "PENDING",
  currentPeriodEnd: null,
  method: "PAYHERE",
  payhereSubId: null,
  plan: { priceCents: 150000 },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  tx.subscription.findUnique.mockResolvedValue(subRow());
  tx.subscriptionPayment.findUnique.mockResolvedValue(null);
});

describe("applyPayhereNotify", () => {
  it("first charge activates the subscription for a month and stores the PayHere ids", async () => {
    expect(await applyPayhereNotify(base, now)).toBe("activated");
    expect(tx.$queryRaw).toHaveBeenCalled(); // row lock first
    const end = new Date("2026-12-28T00:00:00Z");
    expect(tx.subscriptionPayment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        subscriptionId: SUB_ID,
        amountCents: 150000,
        status: "VERIFIED",
        payhereRef: "320025023469",
        periodStart: now,
        periodEnd: end,
      }),
    });
    expect(tx.subscription.update).toHaveBeenCalledWith({
      where: { id: SUB_ID },
      data: { status: "ACTIVE", currentPeriodEnd: end, method: "PAYHERE", payhereSubId: "420075032251" },
    });
    expect(tx.subscription.updateMany).toHaveBeenCalledWith({
      where: { vendorId: "v1", id: { not: SUB_ID }, status: { in: ["ACTIVE", "PAST_DUE", "PENDING"] } },
      data: { status: "EXPIRED" },
    });
  });

  it("an installment extends from the current period end (renewal)", async () => {
    const periodEnd = new Date(now.getTime() + 2 * DAY);
    tx.subscription.findUnique.mockResolvedValue(subRow({ status: "ACTIVE", currentPeriodEnd: periodEnd, payhereSubId: "420075032251" }));
    expect(await applyPayhereNotify({ ...base, message_type: "RECURRING_INSTALLMENT_SUCCESS", payment_id: "320025023470" }, now)).toBe("extended");
    expect(tx.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ currentPeriodEnd: new Date("2026-12-30T00:00:00Z") }) }),
    );
  });

  it("a past-due subscription paid after its period end restarts from now", async () => {
    tx.subscription.findUnique.mockResolvedValue(subRow({ status: "PAST_DUE", currentPeriodEnd: new Date(now.getTime() - DAY) }));
    expect(await applyPayhereNotify({ ...base, message_type: "RECURRING_INSTALLMENT_SUCCESS" }, now)).toBe("extended");
    expect(tx.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ currentPeriodEnd: new Date("2026-12-28T00:00:00Z") }) }),
    );
  });

  it("a repeated payment_id changes nothing", async () => {
    tx.subscriptionPayment.findUnique.mockResolvedValue({ id: "p1" });
    expect(await applyPayhereNotify(base, now)).toBe("duplicate");
    expect(tx.subscriptionPayment.create).not.toHaveBeenCalled();
    expect(tx.subscription.update).not.toHaveBeenCalled();
  });

  it("a concurrent duplicate hitting the unique ref is reported as duplicate", async () => {
    tx.subscriptionPayment.create.mockRejectedValueOnce({ code: "P2002" });
    expect(await applyPayhereNotify(base, now)).toBe("duplicate");
  });

  it("a first charge that isn't the plan price does not activate", async () => {
    expect(await applyPayhereNotify({ ...base, payhere_amount: "10.00" }, now)).toBe("ignored");
    expect(tx.subscriptionPayment.create).not.toHaveBeenCalled();
    expect(tx.subscription.update).not.toHaveBeenCalled();
  });

  it("failed and pending notifications change nothing", async () => {
    expect(await applyPayhereNotify({ ...base, status_code: "-2", message_type: "RECURRING_INSTALLMENT_FAILED" }, now)).toBe("ignored");
    expect(await applyPayhereNotify({ ...base, status_code: "0" }, now)).toBe("ignored");
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });

  it("unknown order ids and missing subscriptions are ignored", async () => {
    expect(await applyPayhereNotify({ ...base, order_id: "ACR-261128-ABCDEF" }, now)).toBe("ignored");
    tx.subscription.findUnique.mockResolvedValue(null);
    expect(await applyPayhereNotify(base, now)).toBe("ignored");
    expect(tx.subscriptionPayment.create).not.toHaveBeenCalled();
  });

  it("RECURRING_STOPPED turns auto-renew off but keeps the paid period", async () => {
    tx.subscription.findUnique.mockResolvedValue(subRow({ status: "ACTIVE", payhereSubId: "420075032251" }));
    expect(await applyPayhereNotify({ ...base, status_code: "-2", message_type: "RECURRING_STOPPED" }, now)).toBe("stopped");
    expect(tx.subscription.update).toHaveBeenCalledWith({ where: { id: SUB_ID }, data: { payhereSubId: null } });
  });

  it("a stop for an older PayHere subscription is ignored", async () => {
    tx.subscription.findUnique.mockResolvedValue(subRow({ status: "ACTIVE", payhereSubId: "999" }));
    expect(await applyPayhereNotify({ ...base, message_type: "RECURRING_STOPPED" }, now)).toBe("stopped");
    expect(tx.subscription.update).not.toHaveBeenCalled();
  });
});
