import "server-only";
import { db } from "@/lib/db";
import { stockToRestore } from "@/lib/orders/rules";
import { parseAmountCents } from "@/lib/payhere/hash";
import { classifyOrderNotify, orderIdFromPayhereId, unpaidCutoff } from "./payhere";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Cancels an unpaid card order inside `tx` (its row must already be locked): payment FAILED, every
 * shop part CANCELLED, ordered stock and the coupon use given back. Returns false (nothing changed)
 * unless it is a PAYHERE order still awaiting payment.
 */
async function releaseLocked(tx: Tx, orderId: string, now: Date): Promise<boolean> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      paymentMethod: true,
      paymentStatus: true,
      couponId: true,
      vendorOrders: { select: { id: true, status: true, items: { select: { variantId: true, quantity: true } } } },
    },
  });
  if (!order || order.paymentMethod !== "PAYHERE" || order.paymentStatus !== "PENDING") return false;

  await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "FAILED" } });
  // Unpaid orders are hidden from vendors, so every part is still PENDING; guard anyway.
  const open = order.vendorOrders.filter((vo) => vo.status !== "CANCELLED");
  await tx.vendorOrder.updateMany({
    where: { id: { in: open.map((vo) => vo.id) } },
    data: { status: "CANCELLED", cancelledAt: now },
  });
  for (const [variantId, quantity] of stockToRestore(open.flatMap((vo) => vo.items))) {
    await tx.productVariant.updateMany({ where: { id: variantId }, data: { stock: { increment: quantity } } });
  }
  if (order.couponId) {
    await tx.coupon.updateMany({ where: { id: order.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  }
  return true;
}

function lock(tx: Tx, orderId: string) {
  return tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
}

/** Cancels one unpaid card order (customer "Cancel order", PayHere failure, expiry). */
export function releaseUnpaidOrder(orderId: string, now: Date): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await lock(tx, orderId);
    return releaseLocked(tx, orderId, now);
  });
}

/** Cancels card orders left unpaid past the hold (abandoned on PayHere). Returns how many were released. */
export async function expireUnpaidOrders(now: Date, limit = 100): Promise<number> {
  const stale = await db.order.findMany({
    where: { paymentMethod: "PAYHERE", paymentStatus: "PENDING", createdAt: { lt: unpaidCutoff(now) } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let released = 0;
  for (const { id } of stale) if (await releaseUnpaidOrder(id, now)) released++;
  return released;
}

export type OrderNotifyOutcome =
  | { outcome: "paid"; orderId: string }
  | { outcome: "paid-late" | "duplicate" | "released" | "ignored"; orderId?: string };

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * Applies a PayHere notification for an order whose `md5sig` was ALREADY verified (`verifyNotify`).
 * Paid (status 2, LKR, exactly the order total) → PAID with the PayHere payment id (idempotent).
 * Cancelled/failed → the unpaid order is released (stock + coupon back). The order row is locked so a
 * payment and an expiry/cancel can't both apply. A payment for an order already released (abandoned,
 * then paid late) is recorded as PAID but logged for a manual refund — its stock was given back.
 */
export async function applyOrderPayhereNotify(fields: Record<string, string | undefined>, now: Date): Promise<OrderNotifyOutcome> {
  const orderId = orderIdFromPayhereId(fields.order_id ?? "");
  if (!orderId) {
    console.warn("[payhere] notify for unknown order id");
    return { outcome: "ignored" };
  }
  const event = classifyOrderNotify(fields, parseAmountCents);
  if (event.kind === "ignore") {
    console.warn(`[payhere] order notify ignored (${event.reason}) for order ${orderId}`);
    return { outcome: "ignored", orderId };
  }

  try {
    return await db.$transaction(async (tx): Promise<OrderNotifyOutcome> => {
      await lock(tx, orderId);
      if (event.kind === "failed") {
        const released = await releaseLocked(tx, orderId, now);
        return { outcome: released ? "released" : "ignored", orderId };
      }

      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: { id: true, orderNumber: true, paymentMethod: true, paymentStatus: true, payhereRef: true, totalCents: true },
      });
      if (!order || order.paymentMethod !== "PAYHERE") {
        console.warn(`[payhere] notify for missing or non-card order ${orderId}`);
        return { outcome: "ignored", orderId };
      }
      if (order.payhereRef === event.paymentId) return { outcome: "duplicate", orderId };
      if (order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED") {
        console.error(`[payhere] second payment ${event.paymentId} for paid order ${order.orderNumber} — refund by hand`);
        return { outcome: "duplicate", orderId };
      }
      if (event.amountCents !== order.totalCents) {
        console.error(`[payhere] amount ${event.amountCents} ≠ order total ${order.totalCents} for ${order.orderNumber}`);
        return { outcome: "ignored", orderId };
      }

      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PAID", payhereRef: event.paymentId } });
      if (order.paymentStatus === "FAILED") {
        console.error(`[payhere] order ${order.orderNumber} paid after it was cancelled — refund or re-fulfil by hand`);
        return { outcome: "paid-late", orderId };
      }
      return { outcome: "paid", orderId };
    });
  } catch (error) {
    // The same payment delivered twice at once: the second hits the unique payhereRef.
    if (isUniqueViolation(error)) return { outcome: "duplicate", orderId };
    throw error;
  }
}
