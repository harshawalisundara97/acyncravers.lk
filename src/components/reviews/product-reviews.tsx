import Link from "next/link";
import { ReviewForm } from "@/components/reviews/review-form";
import { StarRating } from "@/components/reviews/star-rating";
import { getCurrentUser } from "@/lib/auth/guards";
import { signInPath } from "@/lib/auth/roles";
import { formatOrderDate } from "@/lib/orders/rules";
import { formatRating, reviewCountLabel, reviewerName } from "@/lib/reviews/rules";
import { getReviewerState } from "@/lib/reviews/server";
import { getProductRating, getProductReviews } from "@/lib/storefront/queries";

/** Review list + summary for a product page (request-time: render inside <Suspense>). */
export async function ProductReviews({ productId, productPath }: { productId: string; productPath: string }) {
  const [rating, reviews] = await Promise.all([getProductRating(productId), getProductReviews(productId)]);
  return (
    <section aria-labelledby="reviews-heading" className="mt-12 border-t border-border pt-8">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h2 id="reviews-heading" className="font-heading text-xl font-semibold">
          Reviews
        </h2>
        {rating.average !== null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <StarRating value={rating.average} />
            <span>
              <span className="font-medium text-foreground">{formatRating(rating.average)}</span> · {reviewCountLabel(rating.count)}
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        )}
      </div>
      <div className="mt-6 grid gap-8 md:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          {reviews.length > 0 && (
            <ul className="divide-y divide-border">
              {reviews.map((r) => (
                <li key={r.id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StarRating value={r.rating} />
                    <span className="text-sm font-medium">{reviewerName(r.customer.name)}</span>
                    <span className="text-xs text-neon-cyan">Verified buyer</span>
                    <span className="text-xs text-muted-foreground">{formatOrderDate(r.createdAt)}</span>
                  </div>
                  {r.comment && <p className="mt-2 whitespace-pre-line text-sm break-words text-muted-foreground">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
          {rating.count > reviews.length && (
            <p className="mt-4 text-xs text-muted-foreground">Showing the {reviews.length} newest reviews.</p>
          )}
        </div>
        <ReviewComposer productId={productId} productPath={productPath} />
      </div>
    </section>
  );
}

async function ReviewComposer({ productId, productPath }: { productId: string; productPath: string }) {
  const user = await getCurrentUser();
  const { eligibility, review } = await getReviewerState(user?.id ?? null, productId);
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-heading font-semibold">{review ? "Your review" : "Write a review"}</h3>
      <div className="mt-3 text-sm text-muted-foreground">
        {eligibility === "signed-out" && (
          <p>
            <Link href={signInPath(productPath)} className="text-neon-cyan hover:underline">
              Sign in
            </Link>{" "}
            to review a product you&apos;ve received.
          </p>
        )}
        {eligibility === "own-product" && <p>You can&apos;t review your own product.</p>}
        {eligibility === "not-delivered" && <p>Only customers who have received this product can review it.</p>}
        {eligibility === "eligible" && (
          <>
            {review?.hidden && (
              <p className="mb-3 text-destructive">Your review was hidden by our moderators and isn&apos;t shown publicly.</p>
            )}
            <ReviewForm productId={productId} initial={review} />
          </>
        )}
      </div>
    </div>
  );
}
