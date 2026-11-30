import type { Prisma } from "@/generated/prisma/client";

/** Newest reviews shown on a product page. */
export const PRODUCT_REVIEWS_SHOWN = 20;

/**
 * Verified buyer: an order item for this product, in a shop part that was DELIVERED, on an order
 * linked to the signed-in customer (guest orders have no account and can't review).
 */
export function verifiedPurchaseWhere(customerId: string, productId: string): Prisma.OrderItemWhereInput {
  return { productId, vendorOrder: { status: "DELIVERED", order: { customerId } } };
}

/** Only reviews an admin has not hidden are public (shown and counted). */
export const visibleReviewWhere = { hiddenAt: null } as const satisfies Prisma.ReviewWhereInput;

export type ReviewEligibility = "signed-out" | "own-product" | "not-delivered" | "eligible";

export function reviewEligibility(input: {
  userId: string | null;
  vendorUserId: string;
  hasDeliveredItem: boolean;
}): ReviewEligibility {
  if (!input.userId) return "signed-out";
  if (input.userId === input.vendorUserId) return "own-product";
  return input.hasDeliveredItem ? "eligible" : "not-delivered";
}

/** Public reviewer name: first word of the account name only (privacy). */
export function reviewerName(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first.slice(0, 30) : "Customer";
}

export type RatingSummary = { average: number | null; count: number };

/** Average to one decimal ("4.3"), or null when there are no reviews. */
export function formatRating(average: number | null): string | null {
  return average === null ? null : (Math.round(average * 10) / 10).toFixed(1);
}

/** Prisma `aggregate` result → summary (average rounded to 2 places). */
export function ratingSummary(aggregate: { _avg: { rating: number | null }; _count: { _all: number } }): RatingSummary {
  const count = aggregate._count._all;
  const avg = aggregate._avg.rating;
  return { count, average: count > 0 && avg !== null ? Math.round(avg * 100) / 100 : null };
}

export function reviewCountLabel(count: number): string {
  return `${count} ${count === 1 ? "review" : "reviews"}`;
}
