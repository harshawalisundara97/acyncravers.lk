import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    subscription: { findFirst: vi.fn(), updateManyAndReturn: vi.fn() },
    product: { count: vi.fn() },
    rentalItem: { count: vi.fn() },
  },
}));

const { db } = await import("@/lib/db");
const { getProductAllowance, runSubscriptionExpiry, platformBankDetails } = await import("./server");

const now = new Date("2026-11-25T12:00:00Z");
const cutoff = new Date("2026-11-22T12:00:00Z");

beforeEach(() => vi.clearAllMocks());

describe("getProductAllowance", () => {
  it("uses the live plan's limit and counts non-archived products and rentals together", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue({ plan: { maxProducts: 20 } } as never);
    vi.mocked(db.product.count).mockResolvedValue(5);
    vi.mocked(db.rentalItem.count).mockResolvedValue(2);
    expect(await getProductAllowance("v1", now)).toEqual({ max: 20, used: 7, remaining: 13 });
    expect(db.product.count).toHaveBeenCalledWith({ where: { vendorId: "v1", status: { not: "ARCHIVED" } } });
    expect(db.rentalItem.count).toHaveBeenCalledWith({ where: { vendorId: "v1", status: { not: "ARCHIVED" } } });
    expect(vi.mocked(db.subscription.findFirst).mock.calls[0][0]?.where).toEqual({
      vendorId: "v1",
      status: { in: ["ACTIVE", "PAST_DUE"] },
      currentPeriodEnd: { gt: cutoff },
    });
  });

  it("allows nothing without a live subscription", async () => {
    vi.mocked(db.subscription.findFirst).mockResolvedValue(null);
    vi.mocked(db.product.count).mockResolvedValue(4);
    vi.mocked(db.rentalItem.count).mockResolvedValue(0);
    expect(await getProductAllowance("v1", now)).toEqual({ max: 0, used: 4, remaining: 0 });
  });

  it("counts with the given transaction client", async () => {
    const tx = {
      subscription: { findFirst: vi.fn().mockResolvedValue({ plan: { maxProducts: 3 } }) },
      product: { count: vi.fn().mockResolvedValue(1) },
      rentalItem: { count: vi.fn().mockResolvedValue(2) },
    };
    expect(await getProductAllowance("v1", now, tx as never)).toEqual({ max: 3, used: 3, remaining: 0 });
    expect(db.product.count).not.toHaveBeenCalled();
  });
});

describe("runSubscriptionExpiry", () => {
  it("expires past-grace subscriptions, then marks ended ACTIVE ones PAST_DUE", async () => {
    vi.mocked(db.subscription.updateManyAndReturn)
      .mockResolvedValueOnce([{ id: "s1" }, { id: "s2" }] as never)
      .mockResolvedValueOnce([{ id: "s3" }] as never);
    expect(await runSubscriptionExpiry(now)).toEqual({ expired: ["s1", "s2"], pastDue: ["s3"] });
    const calls = vi.mocked(db.subscription.updateManyAndReturn).mock.calls.map((c) => c[0]);
    expect(calls[0]).toEqual({
      where: { status: { in: ["ACTIVE", "PAST_DUE"] }, currentPeriodEnd: { lte: cutoff } },
      data: { status: "EXPIRED" },
      select: { id: true },
    });
    expect(calls[1]).toEqual({
      where: { status: "ACTIVE", currentPeriodEnd: { lte: now } },
      data: { status: "PAST_DUE" },
      select: { id: true },
    });
  });
});

describe("platformBankDetails", () => {
  it("splits rows on |", () => {
    vi.stubEnv("PLATFORM_BANK_DETAILS", "Bank: BOC | Account no: 123");
    expect(platformBankDetails()).toEqual(["Bank: BOC", "Account no: 123"]);
    vi.stubEnv("PLATFORM_BANK_DETAILS", "");
    expect(platformBankDetails()).toEqual([]);
  });
});
