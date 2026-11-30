import { after } from "next/server";
import { bookingIdFromPayhereId } from "@/lib/bookings/payhere";
import { applyBookingPayhereNotify } from "@/lib/bookings/server";
import { orderIdFromPayhereId } from "@/lib/checkout/payhere";
import { applyOrderPayhereNotify } from "@/lib/checkout/payhere-orders";
import { notifyBooking, notifyOrderPlaced } from "@/lib/notifications/notify";
import { getPayhereConfig } from "@/lib/payhere/config";
import { verifyNotify } from "@/lib/payhere/hash";
import { applyPayhereNotify } from "@/lib/subscriptions/payhere-notify";

/**
 * PayHere `notify_url` (server-to-server, form-encoded) for every checkout: `ORD-…` order payments,
 * `BKG-…` rental deposits and `SUB-…` vendor subscriptions. Signature is checked before any state change.
 */
export async function POST(request: Request) {
  const config = getPayhereConfig();
  if (!config) return new Response("PayHere not configured", { status: 503 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of form) if (typeof value === "string") fields[key] = value;

  if (!verifyNotify(fields, config.merchantId, config.merchantSecret)) {
    console.warn("[payhere] notify rejected: invalid signature");
    return new Response("Invalid signature", { status: 400 });
  }
  if (orderIdFromPayhereId(fields.order_id ?? "")) {
    const result = await applyOrderPayhereNotify(fields, new Date());
    // Paid: now the order is real for customer + shops (failures are logged, never surface).
    if (result.outcome === "paid") after(() => notifyOrderPlaced(result.orderId));
    return new Response(result.outcome, { status: 200 });
  }
  if (bookingIdFromPayhereId(fields.order_id ?? "")) {
    const result = await applyBookingPayhereNotify(fields, new Date());
    if (result.outcome === "paid") after(() => notifyBooking(result.bookingId, "confirmed"));
    return new Response(result.outcome, { status: 200 });
  }
  const outcome = await applyPayhereNotify(fields, new Date());
  return new Response(outcome, { status: 200 });
}
