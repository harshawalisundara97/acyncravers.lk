import { z } from "zod";
import { productImageInputSchema } from "@/lib/products/schemas";

export const MAX_RENTAL_IMAGES = 8;
export const MAX_RENTAL_QUANTITY = 1000;

/** LKR amount entered as text (up to 2 decimals) → integer cents; `allowZero` for the deposit. */
const lkr = (label: string, allowZero = false) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, { error: `${label}: enter an amount in LKR, e.g. 2500 or 2500.50.` })
    .transform((v) => Math.round(Number(v) * 100))
    .refine((cents) => allowZero || cents > 0, { error: `${label} must be more than zero.` });

export const rentalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Name is required." })
    .max(120, { error: "Name must be 120 characters or fewer." }),
  description: z
    .string()
    .trim()
    .max(5000, { error: "Description must be 5000 characters or fewer." })
    .optional()
    .transform((v) => (v ? v : null)),
  dailyPrice: lkr("Daily price"),
  /** Empty = no deposit. */
  deposit: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : "0"))
    .pipe(lkr("Deposit", true)),
  quantity: z.coerce
    .number({ error: "Quantity must be a number." })
    .int({ error: "Quantity must be a whole number." })
    .min(1, { error: "Quantity must be at least 1." })
    .max(MAX_RENTAL_QUANTITY, { error: `Quantity must be ${MAX_RENTAL_QUANTITY} or less.` }),
  status: z.enum(["DRAFT", "ACTIVE"], { error: "Choose draft or active." }),
  images: z
    .array(productImageInputSchema)
    .max(MAX_RENTAL_IMAGES, { error: `Add at most ${MAX_RENTAL_IMAGES} images.` }),
});
export type RentalInput = z.infer<typeof rentalSchema>;

export const rentalIdSchema = z.object({ id: z.string().min(1) });
