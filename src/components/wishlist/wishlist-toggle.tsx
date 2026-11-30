"use client";

import { useActionState } from "react";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toggleWishlist, type WishlistFormState } from "@/lib/wishlist/actions";
import { cn } from "@/lib/utils";

/**
 * Save / remove button. `saved` comes from the server; after a submit the action's result wins
 * until the page refreshes. `compact` is the "Remove" link-style button on the wishlist page.
 */
export function WishlistToggle({ productId, saved, compact = false }: { productId: string; saved: boolean; compact?: boolean }) {
  const [state, formAction, pending] = useActionState<WishlistFormState, FormData>(toggleWishlist, undefined);
  const isSaved = state?.saved ?? saved;

  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="intent" value={isSaved ? "remove" : "add"} />
      {compact ? (
        <Button type="submit" variant="ghost" size="sm" disabled={pending} className="self-start text-muted-foreground">
          {pending ? "Removing…" : "Remove"}
        </Button>
      ) : (
        <Button type="submit" variant="outline" disabled={pending} aria-pressed={isSaved} className="self-start">
          <Heart className={cn("size-4", isSaved && "fill-neon-pink text-neon-pink")} aria-hidden />
          {isSaved ? "Saved to wishlist" : "Save to wishlist"}
        </Button>
      )}
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
