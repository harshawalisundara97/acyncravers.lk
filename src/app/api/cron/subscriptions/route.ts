import { after } from "next/server";
import { notifySubscriptionChanges } from "@/lib/notifications/notify";
import { expireUnpaidOrders } from "@/lib/checkout/payhere-orders";
import { purgeResetTokens } from "@/lib/auth/password-reset";
import { purgeRateLimits } from "@/lib/rate-limit/server";
import { isAuthorizedCron } from "@/lib/subscriptions/cron";
import { runSubscriptionExpiry } from "@/lib/subscriptions/server";

/**
 * Daily job (vercel.json cron): subscription expiry (ACTIVE → PAST_DUE → EXPIRED after the grace period;
 * vendors are notified) release of card orders left unpaid on PayHere, and removal of old attempt counters
 * and unused password reset links.
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const now = new Date();
  const changed = await runSubscriptionExpiry(now);
  const unpaidOrdersReleased = await expireUnpaidOrders(now);
  await purgeRateLimits(now);
  await purgeResetTokens(now);
  after(() => notifySubscriptionChanges(changed));
  return Response.json({ ok: true, expired: changed.expired.length, pastDue: changed.pastDue.length, unpaidOrdersReleased });
}
