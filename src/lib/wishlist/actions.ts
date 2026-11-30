"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { visibleProductWhere } from "@/lib/subscriptions/rules";
import { MAX_WISHLIST_ITEMS, wishlistFull } from "./rules";
import { wishlistToggleSchema } from "./schemas";

export type WishlistFormState = { error?: string; saved?: boolean } | undefined;

/**
 * Saves or removes a product for the signed-in user. Only products on the storefront right now
 * can be saved; removing always works (the product may have gone off the storefront since).
 */
export async function toggleWishlist(_prev: WishlistFormState, formData: FormData): Promise<WishlistFormState> {
  const user = await requireUser();
  const parsed = wishlistToggleSchema.safeParse({ productId: formData.get("productId"), intent: formData.get("intent") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Something went wrong." };
  const { productId, intent } = parsed.data;

  if (intent === "remove") {
    await db.wishlistItem.deleteMany({ where: { userId: user.id, productId } });
    refresh();
    return { saved: false };
  }

  const product = await db.product.findFirst({
    where: { ...visibleProductWhere(new Date()), id: productId },
    select: { id: true },
  });
  if (!product) return { error: "This product is no longer available." };

  const existing = await db.wishlistItem.findUnique({
    where: { userId_productId: { userId: user.id, productId } },
    select: { id: true },
  });
  if (!existing) {
    const count = await db.wishlistItem.count({ where: { userId: user.id } });
    if (wishlistFull(count)) {
      return { error: `Your wishlist is full (${MAX_WISHLIST_ITEMS} items). Remove something first.` };
    }
    // Upsert: a double click can't create a duplicate or fail on the unique pair.
    await db.wishlistItem.upsert({
      where: { userId_productId: { userId: user.id, productId } },
      create: { userId: user.id, productId },
      update: {},
    });
  }
  refresh();
  return { saved: true };
}
