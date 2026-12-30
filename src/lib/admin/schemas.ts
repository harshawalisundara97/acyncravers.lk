import { z } from "zod";

export const idSchema = z.object({ id: z.string().min(1) });

/** Admin category form. Slug defaults to one built from the name. */
export const categorySchema = z.object({
  name: z.string().trim().min(2, { error: "Name is required." }).max(60, { error: "Name must be 60 characters or fewer." }),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "Slug: lower-case letters, digits and single dashes." })
    .max(60)
    .optional(),
  parentId: z.string().min(1).optional(),
  sortOrder: z.coerce
    .number({ error: "Sort order must be a number." })
    .int({ error: "Sort order must be a whole number." })
    .min(0, { error: "Sort order cannot be negative." })
    .max(1000, { error: "Sort order must be 1000 or less." }),
});
export type CategoryInput = z.infer<typeof categorySchema>;

/** Hide a product, rental or review: the reason is stored with it (and shown to the vendor for products and rentals). */
export const hideProductSchema = z.object({
  id: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(5, { error: "Give a reason (at least 5 characters)." })
    .max(500, { error: "The reason must be 500 characters or fewer." }),
});

export const hideReviewSchema = hideProductSchema;
export const hideLostFoundPostSchema = hideProductSchema;
export const hideRentalSchema = hideProductSchema;
