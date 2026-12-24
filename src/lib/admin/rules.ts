import type { OrderPaymentMethod, PaymentStatus, VendorOrderStatus } from "@/generated/prisma/enums";

/** Audited admin actions → human label (T-14). Keys are stored in `AdminAuditLog.action`. */
export const AUDIT_ACTIONS = {
  "vendor.approve": "Approved vendor",
  "vendor.reject": "Rejected vendor",
  "payment.verify": "Verified subscription payment",
  "payment.reject": "Rejected subscription payment",
  "plan.create": "Created plan",
  "plan.update": "Updated plan",
  "plan.delete": "Deleted plan",
  "category.create": "Created category",
  "category.update": "Updated category",
  "category.delete": "Deleted category",
  "product.hide": "Hid product",
  "product.unhide": "Unhid product",
  "order.markPaid": "Marked COD order paid",
  "review.hide": "Hid review",
  "review.unhide": "Unhid review",
  "coupon.create": "Created coupon",
  "coupon.disable": "Switched coupon off",
  "coupon.enable": "Switched coupon on",
  "event.create": "Created event",
  "event.update": "Updated event",
  "event.delete": "Deleted event",
  "lostFound.hide": "Hid lost & found post",
  "lostFound.unhide": "Unhid lost & found post",
} as const;
export type AuditAction = keyof typeof AUDIT_ACTIONS;

export type AuditActor = { id: string; email: string | null };
export type AuditTarget = { type: string; id: string };

/** Row for `AdminAuditLog` — who (id + email snapshot), what, on which record, optional note. */
export function auditEntry(actor: AuditActor, action: AuditAction, target: AuditTarget, note?: string | null) {
  return {
    actorId: actor.id,
    actorEmail: actor.email ?? actor.id,
    action,
    targetType: target.type,
    targetId: target.id,
    note: note?.trim() ? note.trim().slice(0, 500) : null,
  };
}

export function auditLabel(action: string): string {
  return (AUDIT_ACTIONS as Record<string, string>)[action] ?? action;
}

/** Admin link for an audited record, when there is a page for it. */
export function auditTargetHref(targetType: string, targetId: string, orderNumber?: string): string | null {
  switch (targetType) {
    case "Vendor":
      return `/admin/vendors/${targetId}`;
    case "Order":
      return orderNumber ? `/admin/orders/${orderNumber}` : null;
    case "Product":
      return `/admin/products?id=${targetId}`;
    case "Review":
      return `/admin/reviews?id=${targetId}`;
    case "LostFoundPost":
      return `/admin/lost-found?id=${targetId}`;
    case "Plan":
      return "/admin/plans";
    case "Category":
      return "/admin/categories";
    case "Coupon":
      return "/admin/coupons";
    case "Event":
      return "/admin/events";
    case "SubscriptionPayment":
      return "/admin/subscriptions?status=VERIFIED";
    default:
      return null;
  }
}

const FINAL: readonly VendorOrderStatus[] = ["DELIVERED", "CANCELLED"];

/**
 * COD collection: an order can be marked PAID once every shop part is final (delivered or
 * cancelled) and at least one was delivered — i.e. the customer has paid on delivery.
 */
export function codPaidGate(
  order: { paymentMethod: OrderPaymentMethod; paymentStatus: PaymentStatus },
  parts: { status: VendorOrderStatus }[],
): { ok: true } | { ok: false; error: string } {
  if (order.paymentMethod !== "COD") return { ok: false, error: "Only cash-on-delivery orders are marked paid here." };
  if (order.paymentStatus !== "PENDING") return { ok: false, error: "This order's payment is already recorded." };
  if (!parts.some((p) => p.status === "DELIVERED")) return { ok: false, error: "Nothing has been delivered yet." };
  if (!parts.every((p) => FINAL.includes(p.status))) {
    return { ok: false, error: "Wait until every shop has delivered or cancelled its part." };
  }
  return { ok: true };
}

/**
 * Categories are two levels deep: a parent must be a top-level category other than itself,
 * and a category that has sub-categories cannot become a sub-category.
 */
export function categoryParentError(
  categoryId: string | null,
  parent: { id: string; parentId: string | null } | null,
  hasChildren: boolean,
): string | null {
  if (!parent) return null;
  if (parent.id === categoryId) return "A category cannot be its own parent.";
  if (parent.parentId) return "Choose a top-level category as the parent (two levels only).";
  if (hasChildren) return "This category has sub-categories, so it must stay top-level.";
  return null;
}

/** `?q=` search text: trimmed, at most 100 characters, empty → undefined. */
export function parseSearch(value: string | string[] | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const q = value.trim().slice(0, 100);
  return q === "" ? undefined : q;
}

/** Pick a value from an allowed list, or undefined. */
export function parseOption<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}
