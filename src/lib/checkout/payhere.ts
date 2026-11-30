import { checkoutHash, formatAmount } from "@/lib/payhere/hash";

/**
 * PayHere `order_id` for an order checkout: `ORD-<orderId>-<base36 time>`. The time part keeps each
 * payment attempt (first try, "pay now" retries) unique; subscriptions use `SUB-…` on the same notify URL.
 */
export function orderPayhereId(orderId: string, now: Date): string {
  return `ORD-${orderId}-${now.getTime().toString(36)}`;
}

/** Order id from a PayHere `order_id`, or `null` when it isn't an order checkout. */
export function orderIdFromPayhereId(payhereOrderId: string): string | null {
  return /^ORD-([a-z0-9]{10,40})-[a-z0-9]{1,12}$/.exec(payhereOrderId)?.[1] ?? null;
}

/** Unpaid card orders hold their stock this long, then are cancelled (stock + coupon use returned). */
export const UNPAID_HOLD_MINUTES = 60;
/** "Pay now" is offered only this long, so a retry can finish before the hold runs out. */
export const RESUME_MINUTES = 45;

const MINUTE = 60 * 1000;

export function unpaidCutoff(now: Date): Date {
  return new Date(now.getTime() - UNPAID_HOLD_MINUTES * MINUTE);
}

/** Whether an unpaid card order can still be paid from the order page. */
export function canResumePayment(
  order: { paymentMethod: string; paymentStatus: string; createdAt: Date },
  now: Date,
): boolean {
  return (
    order.paymentMethod === "PAYHERE" &&
    order.paymentStatus === "PENDING" &&
    now.getTime() - order.createdAt.getTime() < RESUME_MINUTES * MINUTE
  );
}

export type OrderNotifyEvent =
  | { kind: "paid"; paymentId: string; amountCents: number }
  | { kind: "failed"; reason: string }
  | { kind: "ignore"; reason: string };

/**
 * Classifies a (signature-verified) PayHere notification for an order: status 2 = paid,
 * -1 cancelled / -2 failed = release the order, anything else (0 pending, -3 chargeback,
 * wrong currency, malformed) changes nothing and is only logged.
 */
export function classifyOrderNotify(
  fields: Record<string, string | undefined>,
  parseCents: (raw: string | undefined) => number | null,
): OrderNotifyEvent {
  const status = fields.status_code ?? "";
  if (status === "-1" || status === "-2") return { kind: "failed", reason: status === "-1" ? "cancelled" : "failed" };
  if (status !== "2") return { kind: "ignore", reason: `status ${status || "?"}` };
  if (fields.payhere_currency !== "LKR") return { kind: "ignore", reason: `currency ${fields.payhere_currency ?? "?"}` };
  const amountCents = parseCents(fields.payhere_amount);
  if (!amountCents) return { kind: "ignore", reason: "bad amount" };
  const paymentId = fields.payment_id?.trim();
  if (!paymentId) return { kind: "ignore", reason: "no payment_id" };
  return { kind: "paid", paymentId, amountCents };
}

export function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "Customer";
  return { first: first.slice(0, 50), last: (parts.slice(1).join(" ") || first).slice(0, 50) };
}

export type PayhereForm = { action: string; fields: Record<string, string> };

/** Signed one-time PayHere checkout fields for an order (the hash is made server-side). */
export function orderCheckoutForm(input: {
  config: { merchantId: string; merchantSecret: string; baseUrl: string };
  order: { id: string; orderNumber: string; totalCents: number; shippingName: string; shippingPhone: string; shippingLine1: string; shippingCity: string };
  email: string;
  siteUrl: string;
  notifyUrl: string;
  now: Date;
}): PayhereForm {
  const { config, order } = input;
  const orderId = orderPayhereId(order.id, input.now);
  const amount = formatAmount(order.totalCents);
  const name = splitName(order.shippingName);
  const back = `${input.siteUrl}/orders/${order.orderNumber}`;
  return {
    action: `${config.baseUrl}/pay/checkout`,
    fields: {
      merchant_id: config.merchantId,
      return_url: `${back}?payhere=return`,
      cancel_url: `${back}?payhere=cancelled`,
      notify_url: input.notifyUrl,
      first_name: name.first,
      last_name: name.last,
      email: input.email,
      phone: order.shippingPhone,
      address: order.shippingLine1.slice(0, 100),
      city: order.shippingCity.slice(0, 50),
      country: "Sri Lanka",
      order_id: orderId,
      items: `acyncravers.lk order ${order.orderNumber}`,
      currency: "LKR",
      amount,
      hash: checkoutHash(config.merchantId, orderId, amount, "LKR", config.merchantSecret),
    },
  };
}
