"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth/guards";
import { RECENT_ORDERS_COOKIE, RECENT_ORDERS_COOKIE_OPTIONS, rememberOrder } from "@/lib/checkout/recent-orders";
import { db } from "@/lib/db";
import { notifyOrderShipped } from "@/lib/notifications/notify";
import { STATUS_LABEL, canTransition, phoneMatchesOrder, stockToRestore, transitionData, vendorVisibleOrderWhere } from "./rules";
import { trackOrderSchema, vendorOrderUpdateSchema } from "./schemas";

export type OrderActionState = { error?: string; ok?: boolean } | undefined;

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 300) : undefined);

const VERB = { CONFIRMED: "confirmed", SHIPPED: "shipped", DELIVERED: "marked delivered", CANCELLED: "cancelled" } as const;

/**
 * Moves one of the signed-in vendor's own VendorOrders to its next status. The update is
 * conditional on the status read first, so two clicks (or tabs) can't both apply. Cancelling
 * puts the ordered quantities back into stock in the same transaction.
 */
export async function updateVendorOrder(_prev: OrderActionState, formData: FormData): Promise<OrderActionState> {
  const user = await requireRole(["VENDOR"], "/vendor/orders");
  const parsed = vendorOrderUpdateSchema.safeParse({
    id: text(formData.get("id")),
    to: text(formData.get("to")),
    courier: text(formData.get("courier")),
    trackingNumber: text(formData.get("trackingNumber")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details." };
  const { id, to, courier, trackingNumber } = parsed.data;

  const vendorOrder = await db.vendorOrder.findFirst({
    where: { id, vendor: { userId: user.id }, ...vendorVisibleOrderWhere() },
    select: { id: true, status: true, items: { select: { variantId: true, quantity: true } } },
  });
  if (!vendorOrder) return { error: "Unknown order." };
  if (!canTransition(vendorOrder.status, to)) {
    return { error: `An order that is "${STATUS_LABEL[vendorOrder.status]}" can't be ${VERB[to]}.` };
  }

  const now = new Date();
  const applied = await db.$transaction(async (tx) => {
    const { count } = await tx.vendorOrder.updateMany({
      where: { id: vendorOrder.id, status: vendorOrder.status },
      data: transitionData(to, now, courier ? { courier, trackingNumber } : undefined),
    });
    if (count !== 1) return false;
    if (to === "CANCELLED") {
      for (const [variantId, quantity] of stockToRestore(vendorOrder.items)) {
        // updateMany: a variant deleted meanwhile is skipped instead of failing the cancel.
        await tx.productVariant.updateMany({ where: { id: variantId }, data: { stock: { increment: quantity } } });
      }
    }
    return true;
  });
  if (!applied) return { error: "This order was just updated elsewhere. Reload to see its current status." };
  if (to === "SHIPPED") after(() => notifyOrderShipped(vendorOrder.id));

  refresh();
  return { ok: true };
}

export type TrackOrderState = { error?: string; values?: { orderNumber?: string; phone?: string } } | undefined;

/**
 * Guest order lookup by order number + the phone used at checkout. On a match this browser is
 * remembered for the order (same cookie as checkout) and sent to the order page.
 */
export async function trackOrder(_prev: TrackOrderState, formData: FormData): Promise<TrackOrderState> {
  const values = { orderNumber: text(formData.get("orderNumber")), phone: text(formData.get("phone")) };
  const parsed = trackOrderSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details.", values };

  const order = await db.order.findUnique({
    where: { orderNumber: parsed.data.orderNumber },
    select: { id: true, orderNumber: true, shippingPhone: true, guestPhone: true },
  });
  // Same message either way, so the form can't be used to discover which order numbers exist.
  if (!order || !phoneMatchesOrder(order, parsed.data.phone)) {
    return { error: "No order matches that order number and phone number.", values };
  }

  const jar = await cookies();
  jar.set(RECENT_ORDERS_COOKIE, rememberOrder(jar.get(RECENT_ORDERS_COOKIE)?.value, order.id), RECENT_ORDERS_COOKIE_OPTIONS);
  redirect(`/orders/${order.orderNumber}`);
}
