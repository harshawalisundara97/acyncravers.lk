import { describe, expect, it } from "vitest";
import { parseAmountCents } from "@/lib/payhere/hash";
import { classifyNotify, isAutoRenewing, payhereGate, payhereOrderId, subscriptionIdFromOrderId } from "./payhere";

const now = new Date("2026-11-28T00:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const sub = (over: object = {}) => ({
  status: "ACTIVE" as const,
  currentPeriodEnd: new Date(now.getTime() + 10 * DAY),
  planId: "basic",
  payhereSubId: null as string | null,
  ...over,
});

describe("order ids", () => {
  it("round-trips the subscription id and stays unique per attempt", () => {
    const id = payhereOrderId("cmabc123def456", now);
    expect(id).toMatch(/^SUB-cmabc123def456-[a-z0-9]+$/);
    expect(subscriptionIdFromOrderId(id)).toBe("cmabc123def456");
    expect(payhereOrderId("cmabc123def456", new Date(now.getTime() + 1))).not.toBe(id);
  });
  it("rejects foreign order ids", () => {
    expect(subscriptionIdFromOrderId("ACR-261128-ABCDEF")).toBeNull();
    expect(subscriptionIdFromOrderId("SUB-x-1")).toBeNull();
    expect(subscriptionIdFromOrderId("")).toBeNull();
  });
});

describe("payhereGate", () => {
  it("new when nothing is live, reuse for a pending one", () => {
    expect(payhereGate(null, "basic", false, now)).toEqual({ ok: true, mode: "new" });
    expect(payhereGate(sub({ status: "EXPIRED" }), "basic", false, now)).toEqual({ ok: true, mode: "new" });
    expect(payhereGate(sub({ status: "PENDING", currentPeriodEnd: null }), "pro", false, now)).toEqual({ ok: true, mode: "reuse" });
  });
  it("renew a live slip-paid plan, but not a second auto-renew or another plan", () => {
    expect(payhereGate(sub(), "basic", false, now)).toEqual({ ok: true, mode: "renew" });
    expect(payhereGate(sub({ payhereSubId: "420" }), "basic", false, now).ok).toBe(false);
    expect(payhereGate(sub(), "pro", false, now).ok).toBe(false);
  });
  it("refuses while a slip is under review", () => {
    expect(payhereGate(null, "basic", true, now).ok).toBe(false);
  });
});

describe("isAutoRenewing", () => {
  it("needs PayHere method and a PayHere subscription id", () => {
    expect(isAutoRenewing({ method: "PAYHERE", payhereSubId: "1" })).toBe(true);
    expect(isAutoRenewing({ method: "PAYHERE", payhereSubId: null })).toBe(false);
    expect(isAutoRenewing({ method: "BANK", payhereSubId: "1" })).toBe(false);
  });
});

describe("classifyNotify", () => {
  const ok = { status_code: "2", payhere_currency: "LKR", payhere_amount: "1500.00", payment_id: "320025023469", subscription_id: "420075032251" };
  const classify = (f: Record<string, string | undefined>) => classifyNotify(f, parseAmountCents);

  it("first authorisation and installments are payments", () => {
    expect(classify({ ...ok, message_type: "AUTHORIZATION_SUCCESS" })).toEqual({
      kind: "payment",
      paymentId: "320025023469",
      payhereSubId: "420075032251",
      amountCents: 150000,
      first: true,
    });
    expect(classify({ ...ok, message_type: "RECURRING_INSTALLMENT_SUCCESS" })).toMatchObject({ kind: "payment", first: false });
  });
  it("stopped / completed plans and cancelled rec status turn auto-renew off", () => {
    expect(classify({ ...ok, status_code: "-2", message_type: "RECURRING_STOPPED" })).toEqual({ kind: "stopped", payhereSubId: "420075032251" });
    expect(classify({ ...ok, message_type: "RECURRING_COMPLETE" }).kind).toBe("stopped");
    expect(classify({ ...ok, message_type: "RECURRING_INSTALLMENT_FAILED", status_code: "-2", item_rec_status: "-1" }).kind).toBe("stopped");
  });
  it("ignores failures, pending, chargebacks, other currencies and bad amounts", () => {
    expect(classify({ ...ok, status_code: "-2", message_type: "RECURRING_INSTALLMENT_FAILED" }).kind).toBe("ignore");
    expect(classify({ ...ok, status_code: "-2", message_type: "AUTHORIZATION_FAILED" }).kind).toBe("ignore");
    expect(classify({ ...ok, status_code: "0" }).kind).toBe("ignore");
    expect(classify({ ...ok, status_code: "-3" }).kind).toBe("ignore");
    expect(classify({ ...ok, payhere_currency: "USD" }).kind).toBe("ignore");
    expect(classify({ ...ok, payhere_amount: "0.00" }).kind).toBe("ignore");
    expect(classify({ ...ok, payment_id: "" }).kind).toBe("ignore");
    expect(classify({ ...ok, message_type: "SOMETHING_ELSE" }).kind).toBe("ignore");
  });
});
