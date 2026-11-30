import Link from "next/link";
import { Heart } from "lucide-react";
import { WishlistToggle } from "@/components/wishlist/wishlist-toggle";
import { getCurrentUser } from "@/lib/auth/guards";
import { signInPath } from "@/lib/auth/roles";
import { isSaved } from "@/lib/wishlist/server";

/** Product page wishlist control (reads the session: render inside <Suspense>). */
export async function SaveToWishlist({ productId, productPath }: { productId: string; productPath: string }) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link
        href={signInPath(productPath)}
        className="flex items-center gap-2 self-start text-sm text-muted-foreground hover:text-neon-cyan"
      >
        <Heart className="size-4" aria-hidden />
        Sign in to save to your wishlist
      </Link>
    );
  }
  return <WishlistToggle productId={productId} saved={await isSaved(user.id, productId)} />;
}
