import type { VendorOrderStatus } from "@/generated/prisma/enums";

/**
 * Vendor order lifecycle: PENDING → CONFIRMED → SHIPPED → DELIVERED, with CANCELLED allowed
 * only before the parcel ships. DELIVERED and CANCELLED are final.
 */
export const VENDOR_ORDER_TRANSITIONS: Record<VendorOrderStatus, readonly VendorOrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const VENDOR_ORDER_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;

export function canTransition(from: VendorOrderStatus, to: VendorOrderStatus): boolean {
  return VENDOR_ORDER_TRANSITIONS[from].includes(to);
}

export type Shipment = { courier: string; trackingNumber?: string };

/** Columns to write for a transition; timestamps record when each step happened. */
export function transitionData(to: VendorOrderStatus, now: Date, shipment?: Shipment) {
  switch (to) {
    case "SHIPPED":
      if (!shipment) throw new Error("Shipping needs a courier.");
      return { status: to, courier: shipment.courier, trackingNumber: shipment.trackingNumber ?? null, shippedAt: now };
    case "DELIVERED":
      return { status: to, deliveredAt: now };
    case "CANCELLED":
      return { status: to, cancelledAt: now };
    default:
      return { status: to };
  }
}

/**
 * VendorOrders a shop sees and works on: cash-on-delivery orders, and card orders once PayHere has
 * confirmed payment. An unpaid card checkout isn't an order yet (it is paid or released).
 */
export function vendorVisibleOrderWhere() {
  return { order: { OR: [{ paymentMethod: "COD" as const }, { paymentStatus: { in: ["PAID" as const, "REFUNDED" as const] } }] } };
}

/** Stock to put back when a vendor order is cancelled, summed per variant (deleted variants skipped). */
export function stockToRestore(items: { variantId: string | null; quantity: number }[]): Map<string, number> {
  const restore = new Map<string, number>();
  for (const item of items) {
    if (!item.variantId) continue;
    restore.set(item.variantId, (restore.get(item.variantId) ?? 0) + item.quantity);
  }
  return restore;
}

export const STATUS_LABEL: Record<VendorOrderStatus, string> = {
  PENDING: "Awaiting confirmation",
  CONFIRMED: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const STATUS_TONE: Record<VendorOrderStatus, string> = {
  PENDING: "text-neon-lime",
  CONFIRMED: "text-neon-cyan",
  SHIPPED: "text-neon-violet",
  DELIVERED: "text-primary",
  CANCELLED: "text-destructive",
};

/** `?status=` filter for the vendor order list; anything unknown means "all". */
export function parseStatusFilter(value: string | string[] | undefined): VendorOrderStatus | undefined {
  return typeof value === "string" && (VENDOR_ORDER_STATUSES as readonly string[]).includes(value)
    ? (value as VendorOrderStatus)
    : undefined;
}

export function parsePage(value: string | string[] | undefined): number {
  const n = typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 10_000 ? n : 1;
}

/** Customers look up an order by number + the phone used at checkout (delivery or guest phone). */
export function phoneMatchesOrder(order: { shippingPhone: string; guestPhone: string | null }, phone: string): boolean {
  return order.shippingPhone === phone || order.guestPhone === phone;
}

type Totals = { subtotalCents: number; shippingCents: number; discountCents: number; totalCents: number };

/** What the customer still pays on delivery: the order totals minus cancelled shop parts. */
export function payableTotals(
  order: Totals,
  parts: { status: VendorOrderStatus; subtotalCents: number; shippingCents: number; discountCents: number }[],
): Totals {
  const cancelled = parts.filter((p) => p.status === "CANCELLED");
  const sub = cancelled.reduce((sum, p) => sum + p.subtotalCents, 0);
  const ship = cancelled.reduce((sum, p) => sum + p.shippingCents, 0);
  const discount = cancelled.reduce((sum, p) => sum + p.discountCents, 0);
  return {
    subtotalCents: order.subtotalCents - sub,
    shippingCents: order.shippingCents - ship,
    discountCents: order.discountCents - discount,
    totalCents: order.totalCents - sub - ship + discount,
  };
}

/** What one shop part collects on delivery: its items + delivery minus its coupon share. */
export function partTotalCents(part: { subtotalCents: number; shippingCents: number; discountCents: number }): number {
  return part.subtotalCents + part.shippingCents - part.discountCents;
}

/** Order timestamps in Sri Lanka time, e.g. "26 Nov 2026, 3:04 pm". */
export function formatOrderDate(d: Date): string {
  return d.toLocaleString("en-LK", { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" });
}
