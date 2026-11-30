import { describe, expect, it } from "vitest";
import {
  addMonths,
  formatLkr,
  GRACE_DAYS,
  graceEnd,
  isSubscriptionLive,
  nextStatus,
  paidPeriod,
  productAllowance,
  slipGate,
  visibleProductWhere,
  visibleVendorWhere,
} from "./rules";

const d = (iso: string) => new Date(iso);
const now = d("2026-11-25T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n: number) => new Date(now.getTime() + n * DAY);

describe("addMonths", () => {
  it("adds a calendar month", () => {
    expect(addMonths(d("2026-11-25T12:00:00Z")).toISOString()).toBe("2026-12-25T12:00:00.000Z");
    expect(addMonths(d("2026-12-10T00:00:00Z")).toISOString()).toBe("2027-01-10T00:00:00.000Z");
  });
  it("clamps to the end of shorter months", () => {
    expect(addMonths(d("2027-01-31T08:00:00Z")).toISOString()).toBe("2027-02-28T08:00:00.000Z");
    expect(addMonths(d("2028-01-31T08:00:00Z")).toISOString()).toBe("2028-02-29T08:00:00.000Z");
  });
});

describe("grace period", () => {
  it(`is ${GRACE_DAYS} days`, () => {
    expect(GRACE_DAYS).toBe(3);
    expect(graceEnd(now).getTime() - now.getTime()).toBe(3 * DAY);
  });
});

describe("isSubscriptionLive", () => {
  it("is live while paid", () => {
    expect(isSubscriptionLive({ status: "ACTIVE", currentPeriodEnd: daysFromNow(10) }, now)).toBe(true);
  });
  it("stays live during the grace period, even if the cron hasn't run", () => {
    expect(isSubscriptionLive({ status: "ACTIVE", currentPeriodEnd: daysFromNow(-1) }, now)).toBe(true);
    expect(isSubscriptionLive({ status: "PAST_DUE", currentPeriodEnd: daysFromNow(-2.9) }, now)).toBe(true);
  });
  it("is not live after the grace period", () => {
    expect(isSubscriptionLive({ status: "PAST_DUE", currentPeriodEnd: daysFromNow(-3) }, now)).toBe(false);
    expect(isSubscriptionLive({ status: "ACTIVE", currentPeriodEnd: daysFromNow(-10) }, now)).toBe(false);
  });
  it("is never live when unpaid, expired or cancelled", () => {
    expect(isSubscriptionLive({ status: "PENDING", currentPeriodEnd: null }, now)).toBe(false);
    expect(isSubscriptionLive({ status: "EXPIRED", currentPeriodEnd: daysFromNow(10) }, now)).toBe(false);
    expect(isSubscriptionLive({ status: "CANCELLED", currentPeriodEnd: daysFromNow(10) }, now)).toBe(false);
  });
});

describe("nextStatus (daily expiry)", () => {
  it("keeps a paid subscription ACTIVE", () => {
    expect(nextStatus({ status: "ACTIVE", currentPeriodEnd: daysFromNow(1) }, now)).toBe("ACTIVE");
  });
  it("moves ACTIVE → PAST_DUE at period end", () => {
    expect(nextStatus({ status: "ACTIVE", currentPeriodEnd: daysFromNow(-0.5) }, now)).toBe("PAST_DUE");
    expect(nextStatus({ status: "PAST_DUE", currentPeriodEnd: daysFromNow(-2) }, now)).toBe("PAST_DUE");
  });
  it("moves to EXPIRED after the grace period", () => {
    expect(nextStatus({ status: "PAST_DUE", currentPeriodEnd: daysFromNow(-3) }, now)).toBe("EXPIRED");
    expect(nextStatus({ status: "ACTIVE", currentPeriodEnd: daysFromNow(-30) }, now)).toBe("EXPIRED");
  });
  it("leaves other statuses alone", () => {
    expect(nextStatus({ status: "PENDING", currentPeriodEnd: null }, now)).toBe("PENDING");
    expect(nextStatus({ status: "CANCELLED", currentPeriodEnd: daysFromNow(-30) }, now)).toBe("CANCELLED");
  });
});

describe("paidPeriod", () => {
  it("starts now for a first payment or a lapsed subscription", () => {
    expect(paidPeriod(null, now)).toEqual({ start: now, end: d("2026-12-25T12:00:00Z") });
    expect(paidPeriod(daysFromNow(-2), now).start).toEqual(now);
  });
  it("extends from the current period end on early renewal", () => {
    const end = d("2026-12-01T00:00:00Z");
    expect(paidPeriod(end, now)).toEqual({ start: end, end: d("2027-01-01T00:00:00Z") });
  });
});

describe("visibility filters", () => {
  it("requires an approved vendor with a live subscription inside the grace window", () => {
    expect(visibleVendorWhere(now)).toEqual({
      status: "APPROVED",
      subscriptions: { some: { status: { in: ["ACTIVE", "PAST_DUE"] }, currentPeriodEnd: { gt: daysFromNow(-3) } } },
    });
  });
  it("shows only active products of visible vendors", () => {
    expect(visibleProductWhere(now)).toEqual({ status: "ACTIVE", hiddenAt: null, vendor: visibleVendorWhere(now) });
  });
});

describe("productAllowance", () => {
  it("returns the remaining count", () => {
    expect(productAllowance(20, 5)).toEqual({ max: 20, used: 5, remaining: 15 });
    expect(productAllowance(20, 20)).toEqual({ max: 20, used: 20, remaining: 0 });
  });
  it("never goes negative (plan downgraded below current usage)", () => {
    expect(productAllowance(20, 25)).toEqual({ max: 20, used: 25, remaining: 0 });
  });
  it("is zero without a live plan", () => {
    expect(productAllowance(null, 3)).toEqual({ max: 0, used: 3, remaining: 0 });
  });
});

describe("slipGate", () => {
  const live = { status: "ACTIVE" as const, currentPeriodEnd: daysFromNow(5), planId: "basic" };
  it("starts a new subscription when there is none, or it expired", () => {
    expect(slipGate(null, "basic", false, now)).toEqual({ ok: true, mode: "new" });
    expect(slipGate({ ...live, status: "EXPIRED" }, "pro", false, now)).toEqual({ ok: true, mode: "new" });
    expect(slipGate({ ...live, currentPeriodEnd: daysFromNow(-5) }, "pro", false, now)).toEqual({ ok: true, mode: "new" });
  });
  it("reuses an unpaid PENDING subscription (any plan)", () => {
    expect(slipGate({ status: "PENDING", currentPeriodEnd: null, planId: "basic" }, "pro", false, now)).toEqual({
      ok: true,
      mode: "reuse",
    });
  });
  it("renews the same plan while live", () => {
    expect(slipGate(live, "basic", false, now)).toEqual({ ok: true, mode: "renew" });
    expect(slipGate({ ...live, status: "PAST_DUE", currentPeriodEnd: daysFromNow(-1) }, "basic", false, now)).toEqual({
      ok: true,
      mode: "renew",
    });
  });
  it("blocks plan changes while live and a second slip under review", () => {
    expect(slipGate(live, "pro", false, now).ok).toBe(false);
    expect(slipGate(null, "basic", true, now)).toEqual({ ok: false, error: "A payment slip is already waiting for review." });
  });
});

describe("formatLkr", () => {
  it("formats integer cents", () => {
    expect(formatLkr(150000)).toBe("LKR 1,500.00");
    expect(formatLkr(5)).toBe("LKR 0.05");
  });
});
