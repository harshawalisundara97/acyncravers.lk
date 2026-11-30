import { describe, expect, it } from "vitest";
import { parseAmountCents } from "@/lib/payhere/hash";
import { canResumePayment, classifyOrderNotify, orderIdFromPayhereId, orderPayhereId, unpaidCutoff } from "./payhere";

const now = new Date("2026-11-30T10:00:00Z");
const MIN = 60 * 1000;

describe("order PayHere ids", () => {
  it("round-trips and never matches subscription ids", () => {
    const id = orderPayhereId("cmorder000001", now);
    expect(id).toMatch(/^ORD-cmorder000001-[a-z0-9]+$/);
    expect(orderIdFromPayhereId(id)).toBe("cmorder000001");
    expect(orderIdFromPayhereId("SUB-cmsub000000001-abc")).toBeNull();
    expect(orderIdFromPayhereId("ORD-short-abc")).toBeNull();
    expect(orderIdFromPayhereId("ORD-cmorder000001-abc; DROP")).toBeNull();
    expect(orderPayhereId("cmorder000001", new Date(now.getTime() + 1))).not.toBe(id);
  });
});

describe("classifyOrderNotify", () => {
  const paid = { status_code: "2", payhere_currency: "LKR", payhere_amount: "2500.00", payment_id: "320025023469" };
  it("recognises a successful payment", () => {
    expect(classifyOrderNotify(paid, parseAmountCents)).toEqual({ kind: "paid", paymentId: "320025023469", amountCents: 250000 });
  });
  it("treats cancelled (-1) and failed (-2) as a release", () => {
    expect(classifyOrderNotify({ ...paid, status_code: "-1" }, parseAmountCents)).toEqual({ kind: "failed", reason: "cancelled" });
    expect(classifyOrderNotify({ ...paid, status_code: "-2" }, parseAmountCents)).toEqual({ kind: "failed", reason: "failed" });
  });
  it("ignores pending, chargebacks, other currencies and malformed payments", () => {
    for (const patch of [{ status_code: "0" }, { status_code: "-3" }, { payhere_currency: "USD" }, { payhere_amount: "abc" }, { payhere_amount: "0.00" }, { payment_id: "" }]) {
      expect(classifyOrderNotify({ ...paid, ...patch }, parseAmountCents).kind).toBe("ignore");
    }
  });
});

describe("unpaid hold", () => {
  const order = (minutesAgo: number, over: object = {}) => ({
    paymentMethod: "PAYHERE",
    paymentStatus: "PENDING",
    createdAt: new Date(now.getTime() - minutesAgo * MIN),
    ...over,
  });
  it("offers pay-now for 45 minutes, only for unpaid card orders", () => {
    expect(canResumePayment(order(10), now)).toBe(true);
    expect(canResumePayment(order(46), now)).toBe(false);
    expect(canResumePayment(order(1, { paymentStatus: "PAID" }), now)).toBe(false);
    expect(canResumePayment(order(1, { paymentMethod: "COD" }), now)).toBe(false);
  });
  it("releases after an hour", () => {
    expect(unpaidCutoff(now)).toEqual(new Date(now.getTime() - 60 * MIN));
  });
});
