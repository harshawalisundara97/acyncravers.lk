import "server-only";
import { db } from "@/lib/db";
import { parseAmountCents } from "@/lib/payhere/hash";
import { classifyNotify, subscriptionIdFromOrderId, type NotifyFields } from "./payhere";
import { LIVE_STATUSES, paidPeriod } from "./rules";

export type NotifyOutcome = "activated" | "extended" | "duplicate" | "stopped" | "ignored";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * Applies a PayHere notification whose `md5sig` was ALREADY verified (`verifyNotify`). A successful
 * charge records a VERIFIED payment (idempotent by `payment_id`) and makes the subscription ACTIVE
 * for one more month; a stopped plan turns auto-renew off (the paid period still runs out).
 * The subscription row is locked so simultaneous notifications can't share one period.
 */
export async function applyPayhereNotify(fields: NotifyFields, now: Date): Promise<NotifyOutcome> {
  const subscriptionId = subscriptionIdFromOrderId(fields.order_id ?? "");
  if (!subscriptionId) {
    console.warn("[payhere] notify for unknown order id");
    return "ignored";
  }
  const event = classifyNotify(fields, parseAmountCents);
  if (event.kind === "ignore") {
    console.warn(`[payhere] notify ignored (${event.reason}) for subscription ${subscriptionId}`);
    return "ignored";
  }

  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Subscription" WHERE id = ${subscriptionId} FOR UPDATE`;
      const sub = await tx.subscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
      if (!sub) {
        console.warn(`[payhere] notify for missing subscription ${subscriptionId}`);
        return "ignored" as const;
      }

      if (event.kind === "stopped") {
        // Only the PayHere plan we know about; a stale stop for an older one changes nothing.
        if (sub.payhereSubId && (!event.payhereSubId || event.payhereSubId === sub.payhereSubId)) {
          await tx.subscription.update({ where: { id: sub.id }, data: { payhereSubId: null } });
        }
        return "stopped" as const;
      }

      if (await tx.subscriptionPayment.findUnique({ where: { payhereRef: event.paymentId }, select: { id: true } })) {
        return "duplicate" as const;
      }
      // The first charge must be the plan price we signed; installments keep the amount PayHere agreed.
      if (event.first && event.amountCents !== sub.plan.priceCents) {
        console.error(`[payhere] amount ${event.amountCents} ≠ plan price ${sub.plan.priceCents} for subscription ${sub.id}`);
        return "ignored" as const;
      }

      const wasActive = sub.status === "ACTIVE" || sub.status === "PAST_DUE";
      const { start, end } = paidPeriod(wasActive ? sub.currentPeriodEnd : null, now);
      await tx.subscriptionPayment.create({
        data: {
          subscriptionId: sub.id,
          amountCents: event.amountCents,
          status: "VERIFIED",
          payhereRef: event.paymentId,
          periodStart: start,
          periodEnd: end,
          verifiedAt: now,
        },
      });
      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          status: "ACTIVE",
          currentPeriodEnd: end,
          method: "PAYHERE",
          ...(event.payhereSubId ? { payhereSubId: event.payhereSubId } : {}),
        },
      });
      // One live subscription per vendor (as with verified slips).
      await tx.subscription.updateMany({
        where: { vendorId: sub.vendorId, id: { not: sub.id }, status: { in: [...LIVE_STATUSES, "PENDING"] } },
        data: { status: "EXPIRED" },
      });
      return wasActive ? ("extended" as const) : ("activated" as const);
    });
  } catch (error) {
    // Two deliveries of the same payment at once: the second hits the unique payhereRef.
    if (isUniqueViolation(error)) return "duplicate";
    throw error;
  }
}
