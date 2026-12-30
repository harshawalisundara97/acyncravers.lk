import { z } from "zod";
import { uploadedDocumentSchema } from "@/lib/vendors/schemas";

export const MAX_PRODUCT_IMAGES = 8;
export const MAX_PRODUCT_VARIANTS = 30;
export const MAX_STOCK = 100_000;

/** LKR amount entered as text (up to 2 decimals) → integer cents. */
const lkr = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, { error: `${label}: enter an amount in LKR, e.g. 2500 or 2500.50.` })
    .transform((v) => Math.round(Number(v) * 100))
    .refine((cents) => cents > 0, { error: `${label} must be more than zero.` });

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .optional()
    .transform((v) => (v ? v : null));

/** One size/colour option with its own stock; `price` (optional) overrides the product price. */
export const variantSchema = z.object({
  id: z.string().min(1).optional(),
  size: optionalText(30, "Size"),
  colour: optionalText(30, "Colour"),
  sku: optionalText(40, "SKU"),
  price: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(lkr("Variant price").optional())
    .transform((v) => v ?? null),
  stock: z.coerce
    .number({ error: "Stock must be a number." })
    .int({ error: "Stock must be a whole number." })
    .min(0, { error: "Stock cannot be negative." })
    .max(MAX_STOCK, { error: `Stock must be ${MAX_STOCK} or less.` }),
  /** Existing variants: the stock shown when the form was opened, to notice sales since then. */
  stockWas: z.coerce.number().int().optional(),
});
export type VariantInput = z.infer<typeof variantSchema>;

/** An image already saved on the product (kept by id) or a new signed upload. */
export const productImageInputSchema = z.union([z.object({ id: z.string().min(1) }), uploadedDocumentSchema]);
export type ProductImageInput = z.infer<typeof productImageInputSchema>;

/** Variant label used to detect duplicates and for order snapshots: "M / Black". */
export function variantLabel(v: { size: string | null; colour: string | null }): string {
  return [v.size, v.colour].filter(Boolean).join(" / ");
}

export const productSchema = z.object({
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
  categoryId: z.string().min(1, { error: "Choose a category." }),
  price: lkr("Price"),
  status: z.enum(["DRAFT", "ACTIVE"], { error: "Choose draft or active." }),
  variants: z
    .array(variantSchema)
    .min(1, { error: "Add at least one variant." })
    .max(MAX_PRODUCT_VARIANTS, { error: `Add at most ${MAX_PRODUCT_VARIANTS} variants.` })
    .refine((vs) => new Set(vs.map((v) => variantLabel(v).toLowerCase())).size === vs.length, {
      error: "Each variant needs a different size/colour.",
    }),
  images: z
    .array(productImageInputSchema)
    .max(MAX_PRODUCT_IMAGES, { error: `Add at most ${MAX_PRODUCT_IMAGES} images.` }),
});
export type ProductInput = z.infer<typeof productSchema>;

export const productIdSchema = z.object({ id: z.string().min(1) });

/** Feature (`featured=true`) or unfeature one product. */
export const featureSchema = z.object({
  id: z.string().min(1),
  featured: z.enum(["true", "false"]).transform((v) => v === "true"),
});
