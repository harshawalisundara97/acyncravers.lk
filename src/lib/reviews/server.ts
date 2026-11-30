import "server-only";
import { db } from "@/lib/db";
import { reviewEligibility, verifiedPurchaseWhere, type ReviewEligibility } from "./rules";

/** What the signed-in user may do on a product page, and their current review (if any). */
export async function getReviewerState(
  userId: string | null,
  productId: string,
): Promise<{ eligibility: ReviewEligibility; review: { rating: number; comment: string | null; hidden: boolean } | null }> {
  if (!userId) return { eligibility: "signed-out", review: null };
  const [product, delivered, review] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: { vendor: { select: { userId: true } } } }),
    db.orderItem.findFirst({ where: verifiedPurchaseWhere(userId, productId), select: { id: true } }),
    db.review.findUnique({
      where: { productId_customerId: { productId, customerId: userId } },
      select: { rating: true, comment: true, hiddenAt: true },
    }),
  ]);
  const eligibility = reviewEligibility({ userId, vendorUserId: product?.vendor.userId ?? "", hasDeliveredItem: Boolean(delivered) });
  return {
    eligibility,
    review: review ? { rating: review.rating, comment: review.comment, hidden: review.hiddenAt !== null } : null,
  };
}
