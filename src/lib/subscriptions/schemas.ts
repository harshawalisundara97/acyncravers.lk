import { z } from "zod";
import { sriLankaMobile, uploadedDocumentSchema } from "@/lib/vendors/schemas";

const count = (label: string, max: number) =>
  z.coerce
    .number({ error: `${label} must be a number.` })
    .int({ error: `${label} must be a whole number.` })
    .min(0, { error: `${label} cannot be negative.` })
    .max(max, { error: `${label} must be ${max} or less.` });

/** Admin plan form. Price is entered in LKR (up to 2 decimals) and stored as integer cents. */
export const planSchema = z.object({
  name: z.string().trim().min(2, { error: "Name is required." }).max(40),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "Slug: lower-case letters, digits and single dashes." })
    .max(40),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, { error: "Enter a price in LKR, e.g. 1500 or 1500.50." })
    .transform((v) => Math.round(Number(v) * 100)),
  maxProducts: count("Max products", 100_000),
  featuredSlots: count("Featured slots", 1_000),
  sortOrder: count("Sort order", 1_000),
  isActive: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});
export type PlanInput = z.infer<typeof planSchema>;

export const idSchema = z.object({ id: z.string().min(1) });

/** Vendor bank-slip submission. */
export const bankSlipSchema = z.object({
  planId: z.string().min(1, { error: "Choose a plan." }),
  slip: uploadedDocumentSchema,
});

export const rejectPaymentSchema = z.object({
  id: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(5, { error: "A rejection reason is required." })
    .max(500, { error: "A rejection reason must be 500 characters or fewer." }),
});

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, { error: `${label} is required.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

/** Vendor starts PayHere card auto-renew. Address/city/phone are required by PayHere's checkout. */
export const payhereCheckoutSchema = z.object({
  planId: z.string().min(1, { error: "Choose a plan." }),
  phone: sriLankaMobile,
  address: text(3, 100, "Address"),
  city: text(2, 50, "City"),
});
