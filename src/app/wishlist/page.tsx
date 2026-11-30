import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductCard } from "@/components/storefront/product-card";
import { WishlistToggle } from "@/components/wishlist/wishlist-toggle";
import { requireUser } from "@/lib/auth/guards";
import { getWishlist, requestNow } from "@/lib/storefront/queries";
import { savedCountLabel } from "@/lib/wishlist/rules";

export const metadata: Metadata = { title: "Your wishlist", robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Your wishlist</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <SavedProducts />
      </Suspense>
    </div>
  );
}

async function SavedProducts() {
  const user = await requireUser("/wishlist");
  const entries = await getWishlist(user.id, await requestNow());

  if (entries.length === 0) {
    return (
      <div className="mt-8 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        <p>Nothing saved yet. Tap “Save to wishlist” on any product to keep it here.</p>
        <Link href="/shop" className="mt-3 inline-block text-neon-cyan hover:underline">
          Browse the shop
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="mt-2 text-sm text-muted-foreground">{savedCountLabel(entries.length)}</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {entries.map((entry) => (
          <li key={entry.productId} className="flex flex-col gap-1">
            {entry.available ? (
              <ProductCard product={entry.product} />
            ) : (
              <article className="flex aspect-square w-full flex-col justify-end gap-1 rounded-xl border border-dashed border-border bg-card p-3">
                <h2 className="line-clamp-2 text-sm font-medium text-muted-foreground">{entry.name}</h2>
                <p className="text-xs text-muted-foreground">No longer available</p>
              </article>
            )}
            <WishlistToggle productId={entry.productId} saved compact />
          </li>
        ))}
      </ul>
    </>
  );
}
