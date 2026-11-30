import { z } from "zod";

/** Save / remove button: which product, and whether to add or remove it. */
export const wishlistToggleSchema = z.object({
  productId: z.string().min(1, { error: "Unknown product." }),
  intent: z.enum(["add", "remove"], { error: "Unknown action." }),
});
export type WishlistToggleInput = z.infer<typeof wishlistToggleSchema>;
