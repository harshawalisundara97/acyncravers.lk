import { z } from "zod";
import { sriLankaMobile } from "@/lib/vendors/schemas";

const optional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .transform((v) => (v === "" ? undefined : v))
    .optional();

/** A vendor moving one of its orders on. Shipping needs a courier; the tracking number is optional. */
export const vendorOrderUpdateSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]{10,40}$/, { error: "Unknown order." }),
    to: z.enum(["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"], { error: "Unknown action." }),
    courier: optional(60, "Courier"),
    trackingNumber: optional(60, "Tracking number"),
  })
  .refine((v) => v.to !== "SHIPPED" || v.courier, { error: "Enter the courier (or who delivers it).", path: ["courier"] });

export type VendorOrderUpdate = z.infer<typeof vendorOrderUpdateSchema>;

/** Guest order lookup: order number (case-insensitive) + checkout phone. */
export const trackOrderSchema = z.object({
  orderNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^ACR-\d{6}-[A-Z0-9]{6}$/, { error: "Enter your order number, e.g. ACR-251125-7K3QXM." }),
  phone: sriLankaMobile,
});
