import "server-only";
import { db } from "@/lib/db";

/** Whether the user has saved this product (product page button). */
export async function isSaved(userId: string, productId: string): Promise<boolean> {
  const item = await db.wishlistItem.findUnique({
    where: { userId_productId: { userId, productId } },
    select: { id: true },
  });
  return item !== null;
}
