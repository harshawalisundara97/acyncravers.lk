import { z } from "zod";
import { sriLankaMobile } from "@/lib/vendors/schemas";

export const SRI_LANKA_DISTRICTS = [
  "Ampara", "Anuradhapura", "Badulla", "Batticaloa", "Colombo", "Galle", "Gampaha", "Hambantota",
  "Jaffna", "Kalutara", "Kandy", "Kegalle", "Kilinochchi", "Kurunegala", "Mannar", "Matale",
  "Matara", "Monaragala", "Mullaitivu", "Nuwara Eliya", "Polonnaruwa", "Puttalam", "Ratnapura",
  "Trincomalee", "Vavuniya",
] as const;

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, { error: `${label} is required.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .transform((v) => (v === "" ? undefined : v))
    .optional();

/** Delivery + contact details at checkout. Email is required for guests (order updates). */
export const checkoutSchema = z.object({
  fullName: trimmed(2, 80, "Full name"),
  phone: sriLankaMobile,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === "" ? undefined : v))
    .pipe(z.email({ error: "Enter a valid email address." }).max(254).optional()),
  line1: trimmed(3, 120, "Address"),
  line2: optionalText(120, "Address line 2"),
  city: trimmed(2, 60, "City"),
  district: z.enum(SRI_LANKA_DISTRICTS, { error: "Choose your district." }),
  postalCode: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : v))
    .pipe(z.string().regex(/^\d{5}$/, { error: "Postal code must be 5 digits." }).optional()),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;
