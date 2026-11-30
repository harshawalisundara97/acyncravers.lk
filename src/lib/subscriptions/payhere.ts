import type { SubscriptionStatus } from "@/generated/prisma/enums";
import { slipGate, type SlipGate } from "./rules";

/**
 * PayHere `order_id` for a subscription checkout: `SUB-<subscriptionId>-<base36 time>`. The time part
 * keeps each checkout attempt unique; renewal notifications carry the original order_id.
 */
export function payhereOrderId(subscriptionId: string, now: Date): string {
  return `SUB-${subscriptionId}-${now.getTime().toString(36)}`;
}

/** Subscription id from a PayHere `order_id`, or `null` when it isn't one of ours. */
export function subscriptionIdFromOrderId(orderId: string): string | null {
  return /^SUB-([a-z0-9]{10,40})-[a-z0-9]{1,12}$/.exec(orderId)?.[1] ?? null;
}

type Latest = { status: SubscriptionStatus; currentPeriodEnd: Date | null; planId: string; payhereSubId: string | null };

/**
 * What a vendor can do when choosing PayHere auto-renew: same rules as a bank slip, plus a live
 * subscription that already auto-renews can't start a second one.
 */
export function payhereGate(latest: Latest | null, planId: string, hasPendingPayment: boolean, now: Date): SlipGate {
  const gate = slipGate(latest, planId, hasPendingPayment, now);
  if (gate.ok && gate.mode === "renew" && latest?.payhereSubId) {
    return { ok: false, error: "Auto-renew by card is already on for this plan." };
  }
  return gate;
}

/** Whether the subscription renews automatically through PayHere. */
export function isAutoRenewing(sub: { method: string; payhereSubId: string | null }): boolean {
  return sub.method === "PAYHERE" && sub.payhereSubId !== null;
}

export type NotifyFields = Record<string, string | undefined>;

export type NotifyEvent =
  | { kind: "payment"; paymentId: string; payhereSubId: string | null; amountCents: number; first: boolean }
  | { kind: "stopped"; payhereSubId: string | null }
  | { kind: "ignore"; reason: string };

const PAYMENT_TYPES = new Set(["AUTHORIZATION_SUCCESS", "RECURRING_INSTALLMENT_SUCCESS"]);
const STOP_TYPES = new Set(["RECURRING_STOPPED", "RECURRING_COMPLETE"]);

/**
 * Classifies a (signature-verified) PayHere notification: a successful charge (first authorisation
 * or monthly installment), the recurring plan being stopped, or something that changes nothing
 * (pending, failed attempt — PayHere retries daily —, chargeback, wrong currency/amount).
 */
export function classifyNotify(fields: NotifyFields, parseCents: (raw: string | undefined) => number | null): NotifyEvent {
  const type = fields.message_type ?? "";
  const subId = fields.subscription_id?.trim() || null;
  if (STOP_TYPES.has(type) || fields.item_rec_status === "-1") return { kind: "stopped", payhereSubId: subId };
  if (fields.status_code !== "2") return { kind: "ignore", reason: `status ${fields.status_code ?? "?"} ${type}`.trim() };
  if (type !== "" && !PAYMENT_TYPES.has(type)) return { kind: "ignore", reason: `message ${type}` };
  if (fields.payhere_currency !== "LKR") return { kind: "ignore", reason: `currency ${fields.payhere_currency ?? "?"}` };
  const amountCents = parseCents(fields.payhere_amount);
  if (!amountCents) return { kind: "ignore", reason: "bad amount" };
  const paymentId = fields.payment_id?.trim();
  if (!paymentId) return { kind: "ignore", reason: "no payment_id" };
  return { kind: "payment", paymentId, payhereSubId: subId, amountCents, first: type !== "RECURRING_INSTALLMENT_SUCCESS" };
}
