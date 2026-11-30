"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { visibleProductWhere } from "@/lib/subscriptions/rules";
import { reviewEligibility, verifiedPurchaseWhere } from "./rules";
import { reviewSchema } from "./schemas";

export type ReviewFormState = { error?: string; ok?: boolean } | undefined;

const REFUSED: Record<"own-product" | "not-delivered", string> = {
  "own-product": "You can't review your own product.",
  "not-delivered": "Only customers who have received this product can review it.",
};

/**
 * Creates or updates the signed-in customer's review of a product. Eligibility (verified buyer,
 * not the product's vendor, product still on the storefront) is checked here, never trusted
 * from the form. Editing keeps any admin hide in place.
 */
export async function submitReview(_prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const user = await requireUser();
  const parsed = reviewSchema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    comment: formData.get("comment") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your review." };
  const { productId, rating, comment = null } = parsed.data;

  const product = await db.product.findFirst({
    where: { ...visibleProductWhere(new Date()), id: productId },
    select: { id: true, vendorId: true, vendor: { select: { userId: true } } },
  });
  if (!product) return { error: "This product is no longer available." };

  const delivered = await db.orderItem.findFirst({ where: verifiedPurchaseWhere(user.id, product.id), select: { id: true } });
  const eligibility = reviewEligibility({
    userId: user.id,
    vendorUserId: product.vendor.userId,
    hasDeliveredItem: Boolean(delivered),
  });
  if (eligibility === "own-product" || eligibility === "not-delivered") return { error: REFUSED[eligibility] };

  await db.review.upsert({
    where: { productId_customerId: { productId: product.id, customerId: user.id } },
    create: { productId: product.id, vendorId: product.vendorId, customerId: user.id, rating, comment },
    update: { rating, comment },
  });
  refresh();
  return { ok: true };
}
