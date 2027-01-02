"use client";

import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { keepInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { submitReview, type ReviewFormState } from "@/lib/reviews/actions";
import { MAX_COMMENT_LENGTH } from "@/lib/reviews/schemas";
import { cn } from "@/lib/utils";

const LABELS = ["Poor", "Fair", "Good", "Very good", "Excellent"];

/** Verified buyer's review form (create or edit). Fields are controlled so an error keeps them. */
export function ReviewForm({
  productId,
  initial,
}: {
  productId: string;
  initial: { rating: number; comment: string | null } | null;
}) {
  const [state, formAction, pending] = useActionState<ReviewFormState, FormData>(submitReview, undefined);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const editing = Boolean(initial) || state?.ok;

  return (
    <form action={formAction} onReset={keepInput} className="flex flex-col gap-4">
      <input type="hidden" name="productId" value={productId} />
      <fieldset>
        <legend className="text-sm font-medium">Your rating</legend>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded p-0.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="sr-only"
                required
              />
              <Star aria-hidden className={cn("size-7", n <= rating ? "fill-neon-lime text-neon-lime" : "text-muted-foreground/50")} />
              <span className="sr-only">
                {n} {n === 1 ? "star" : "stars"} — {LABELS[n - 1]}
              </span>
            </label>
          ))}
          <span className="ml-2 text-sm text-muted-foreground">{rating > 0 ? LABELS[rating - 1] : "Choose 1–5 stars"}</span>
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="review-comment">Review (optional)</Label>
        <textarea
          id="review-comment"
          name="comment"
          rows={4}
          maxLength={MAX_COMMENT_LENGTH}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="How was it at the party?"
          className={textareaClass}
        />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-neon-lime">
          Thanks — your review is saved.
        </p>
      )}
      <Button type="submit" disabled={pending || rating === 0} className="self-start shadow-glow-pink">
        {pending ? "Saving…" : editing ? "Update review" : "Post review"}
      </Button>
    </form>
  );
}
