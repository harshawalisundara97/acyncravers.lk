"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { cartItemsSchema } from "@/lib/cart/cart";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { notifyOrderPlaced } from "@/lib/notifications/notify";
import { getCardCheckoutConfig, notifyUrl, siteUrl } from "@/lib/payhere/config";
import { TOO_MANY, clientIp } from "@/lib/rate-limit/rules";
import { takeAttempt } from "@/lib/rate-limit/server";
import { GUEST_COD_LIMIT_MESSAGE, problemMessage, type CartProblem, type OrderPlan } from "./rules";
import { couponCodeSchema } from "@/lib/coupons/schemas";
import { SRI_LANKA_DISTRICTS, checkoutSchema } from "./schemas";
import { CheckoutError, CouponError, GuestLimitError, PaymentError, TotalChangedError, UNKNOWN_COUPON, placeCodOrder, quoteWithCoupon } from "./server";
import { canResumePayment, orderCheckoutForm, type PayhereForm } from "./payhere";
import { expireUnpaidOrders, releaseUnpaidOrder } from "./payhere-orders";
import {
  RECENT_ORDERS_COOKIE,
  RECENT_ORDERS_COOKIE_OPTIONS,
  canViewOrder,
  parseRecentOrders,
  rememberOrder,
} from "./recent-orders";

export type QuoteResult = { ok: true; plan: OrderPlan; couponError?: string } | { ok: false; error: string };

const BAD_CODE = "Coupon codes are 3–20 letters, numbers or dashes.";

/** Blank → no coupon; otherwise the normalised code, or an error for a malformed one. */
function parseCouponCode(raw: unknown): { code: string | null } | { error: string } {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) return { code: null };
  const parsed = couponCodeSchema.safeParse(raw);
  return parsed.success ? { code: parsed.data } : { error: BAD_CODE };
}

/** Count a coupon try. `settle` keeps the count only when the code doesn't exist, so real codes never use up tries. */
async function couponAttempt(code: string | null) {
  if (!code) return { allowed: true, settle: async () => {} };
  const attempt = await takeAttempt([["couponIp", clientIp(await headers())]]);
  return { allowed: attempt.allowed, settle: async (error?: string) => (error === UNKNOWN_COUPON ? undefined : attempt.giveBack()) };
}

/** Re-price the browser cart from the database (never trusts client prices). */
export async function quoteCart(items: unknown, couponCode?: unknown, district?: unknown): Promise<QuoteResult> {
  if (Array.isArray(items) && items.length === 0) {
    return {
      ok: true,
      plan: { vendors: [], problems: [], subtotalCents: 0, shippingCents: 0, shippingEstimated: false, discountCents: 0, totalCents: 0, itemCount: 0, coupon: null },
    };
  }
  const parsed = cartItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Your cart could not be read." };
  const code = parseCouponCode(couponCode);
  const area = SRI_LANKA_DISTRICTS.find((d) => d === district) ?? null;
  const wanted = "code" in code ? code.code : null;
  const attempt = await couponAttempt(wanted);
  const quote = await quoteWithCoupon(parsed.data, attempt.allowed ? wanted : null, new Date(), area);
  if (!attempt.allowed) return { ok: true, ...quote, couponError: TOO_MANY };
  await attempt.settle(quote.couponError);
  return { ok: true, ...quote, ...("error" in code ? { couponError: code.error } : {}) };
}

const FIELDS = ["fullName", "phone", "email", "line1", "line2", "city", "district", "postalCode", "couponCode", "paymentMethod"] as const;
export type CheckoutValues = Partial<Record<(typeof FIELDS)[number], string>>;

export type CheckoutState =
  | { error?: string; requote?: boolean; problems?: CartProblem[]; couponError?: string; values?: CheckoutValues; orderNumber?: undefined; payhere?: undefined }
  | {
      orderNumber: string;
      /** Card orders: signed fields the browser posts to PayHere (the order is unpaid until notified). */
      payhere?: PayhereForm;
      /** The order was already placed with other details; what was sent now is not saved. */
      changed?: boolean;
      requote?: undefined;
      error?: undefined;
      problems?: undefined;
      couponError?: undefined;
      values?: undefined;
    }
  | undefined;

function parseItems(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const CHECKOUT_KEY = /^[0-9a-f]{32}$/;

const NO_CARD = "Card payments are not available right now. Choose cash on delivery.";

/** Checkout for guests and signed-in users: cash on delivery, or card through PayHere. */
export async function placeOrder(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  // Echoed back on errors so the form keeps what was typed (React resets forms after an action).
  const values: CheckoutValues = {};
  for (const key of FIELDS) {
    const v = formData.get(key);
    values[key] = typeof v === "string" ? v.slice(0, 300) : "";
  }

  const items = cartItemsSchema.safeParse(parseItems(formData.get("items")));
  if (!items.success) return { error: items.error.issues[0]?.message ?? "Your cart could not be read.", values };

  const contact = checkoutSchema.safeParse(values);
  if (!contact.success) return { error: contact.error.issues[0]?.message ?? "Check your details.", values };

  const coupon = parseCouponCode(values.couponCode);
  if ("error" in coupon) return { error: coupon.error, couponError: coupon.error, values };

  const card = values.paymentMethod === "PAYHERE";
  const config = card ? getCardCheckoutConfig() : null;
  if (card && !config) return { error: NO_CARD, values };

  const user = await getCurrentUser();
  const email = contact.data.email ?? user?.email ?? undefined;
  if (card && !email) return { error: "Enter your email to pay by card — PayHere sends your receipt there.", values };

  const quoted = Number(formData.get("quotedTotalCents") || NaN);
  const tries = await couponAttempt(coupon.code);
  if (!tries.allowed) return { error: TOO_MANY, couponError: TOO_MANY, values };
  // Guests only: many fake orders from one address would hold shops' stock.
  const guest = await takeAttempt(user ? [] : [["guestOrderIp", clientIp(await headers())]]);
  if (!guest.allowed) {
    await tries.settle();
    return { error: "Too many orders from this connection. Try again later, or sign in to order now.", values };
  }

  const checkoutKey = formData.get("checkoutKey");
  const now = new Date();
  let order;
  try {
    order = await placeCodOrder({
      items: items.data,
      contact: contact.data,
      customerId: user?.id ?? null,
      now,
      couponCode: coupon.code,
      paymentMethod: card ? "PAYHERE" : "COD",
      expectedTotalCents: Number.isInteger(quoted) ? quoted : undefined,
      checkoutKey: typeof checkoutKey === "string" && CHECKOUT_KEY.test(checkoutKey) ? checkoutKey : null,
    });
    await tries.settle();
  } catch (error) {
    await guest.giveBack(); // only placed orders count
    await tries.settle(error instanceof CouponError ? error.message : undefined);
    if (error instanceof GuestLimitError) return { error: GUEST_COD_LIMIT_MESSAGE, values };
    if (error instanceof CouponError) return { error: error.message, couponError: error.message, values };
    if (error instanceof TotalChangedError) {
      return { error: "A price or delivery fee just changed. Check the new total, then place your order again.", requote: true, values };
    }
    if (error instanceof PaymentError) return { error: error.message, values };
    if (error instanceof CheckoutError) {
      return { error: problemMessage(error.problems) ?? "Your cart is empty.", problems: error.problems, values };
    }
    throw error;
  }
  // A repeat of an order already placed: same answer, but nothing is counted or announced again.
  if (order.repeated) await guest.giveBack();
  // The first request decides how the order is paid.
  const payByCard = order.paymentMethod === "PAYHERE";
  // Committed: notify customer + vendors after the response (failures are logged, never surface).
  // A card order is announced only once PayHere confirms the payment (notify route).
  if (!payByCard && !order.repeated) after(() => notifyOrderPlaced(order.id));
  // Give back stock held by card checkouts abandoned on PayHere (also done by the daily cron).
  after(() => expireUnpaidOrders(now).catch((e) => console.error("[payhere] expiring unpaid orders failed", e)));

  // Lets a guest's browser open the confirmation page. Not for signed-in customers: their account shows
  // the order, and this browser may be shared.
  if (!user) {
    const jar = await cookies();
    jar.set(RECENT_ORDERS_COOKIE, rememberOrder(jar.get(RECENT_ORDERS_COOKIE)?.value, order.id), RECENT_ORDERS_COOKIE_OPTIONS);
  }
  // Show the first order before anything is paid: its details aren't the ones just sent.
  if (order.changed) return { orderNumber: order.orderNumber, changed: true };
  if (!payByCard || !config || !email || (order.repeated && !canResumePayment(order, now))) return { orderNumber: order.orderNumber };
  return {
    orderNumber: order.orderNumber,
    payhere: orderCheckoutForm({ config, order, email, siteUrl: siteUrl(), notifyUrl: notifyUrl(), now }),
  };
}

/** An unpaid card order this viewer may act on (its customer, or the browser that placed / looked it up). */
async function viewableUnpaidOrder(orderNumber: unknown) {
  if (typeof orderNumber !== "string" || orderNumber.length > 40) return null;
  const order = await db.order.findUnique({
    where: { orderNumber },
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      paymentMethod: true,
      paymentStatus: true,
      createdAt: true,
      totalCents: true,
      guestEmail: true,
      shippingName: true,
      shippingPhone: true,
      shippingLine1: true,
      shippingCity: true,
      customer: { select: { email: true } },
    },
  });
  if (!order || order.paymentMethod !== "PAYHERE") return null;
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()]);
  const viewer = { userId: user?.id ?? null, recentOrderIds: parseRecentOrders(jar.get(RECENT_ORDERS_COOKIE)?.value) };
  return canViewOrder(order, viewer) ? order : null;
}

export type PaymentRetry = { ok: true; payhere: PayhereForm } | { ok: false; error: string };

/** "Pay now" on an unpaid card order (PayHere cancelled or closed): fresh signed fields, same order. */
export async function resumeOrderPayment(orderNumber: unknown): Promise<PaymentRetry> {
  const config = getCardCheckoutConfig();
  if (!config) return { ok: false, error: NO_CARD };
  const order = await viewableUnpaidOrder(orderNumber);
  if (!order) return { ok: false, error: "Unknown order." };
  const now = new Date();
  if (!canResumePayment(order, now)) return { ok: false, error: "This order can no longer be paid. Reload to see its status." };
  const email = order.guestEmail ?? order.customer?.email;
  if (!email) return { ok: false, error: "This order has no email address for the PayHere receipt." };
  return { ok: true, payhere: orderCheckoutForm({ config, order, email, siteUrl: siteUrl(), notifyUrl: notifyUrl(), now }) };
}

export type CancelUnpaidState = { error?: string } | undefined;

/** Customer cancels a card order they haven't paid: stock and the coupon use are given back. */
export async function cancelUnpaidOrder(_prev: CancelUnpaidState, formData: FormData): Promise<CancelUnpaidState> {
  const order = await viewableUnpaidOrder(formData.get("orderNumber"));
  if (!order) return { error: "Unknown order." };
  if (order.paymentStatus !== "PENDING" || !(await releaseUnpaidOrder(order.id, new Date()))) {
    return { error: "This order's payment has already been settled. Reload to see its status." };
  }
  refresh();
  return {};
}
