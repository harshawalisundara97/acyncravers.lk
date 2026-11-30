import { z } from "zod";

export const MAX_COMMENT_LENGTH = 1000;

/** Customer review form: whole stars 1–5, optional comment. */
export const reviewSchema = z.object({
  productId: z.string().min(1, { error: "Unknown product." }),
  rating: z.coerce
    .number({ error: "Choose a rating from 1 to 5 stars." })
    .int({ error: "Choose a rating from 1 to 5 stars." })
    .min(1, { error: "Choose a rating from 1 to 5 stars." })
    .max(5, { error: "Choose a rating from 1 to 5 stars." }),
  comment: z
    .string()
    .trim()
    .max(MAX_COMMENT_LENGTH, { error: `Keep the review to ${MAX_COMMENT_LENGTH} characters or fewer.` })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
});
export type ReviewInput = z.infer<typeof reviewSchema>;
