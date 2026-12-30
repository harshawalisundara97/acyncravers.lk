import { z } from "zod";
import { ALLOWED_IMAGE_FORMATS } from "@/lib/uploads/limits";

export const MAX_APPLICATION_DOCUMENTS = 4;

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, { error: `${label} is required.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

/** Sri Lankan mobile number → `+947XXXXXXXX` (accepts 07…, 947…, +947…, spaces/dashes). */
export const sriLankaMobile = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(?:\+94|94|0)7\d{8}$/, { error: "Enter a Sri Lankan mobile number, e.g. 0771234567." }))
  .transform((v) => `+94${v.slice(-9)}`);

/** Old NIC (9 digits + V/X) or new NIC (12 digits), upper-cased. */
export const nicNumber = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^(\d{9}[VX]|\d{12})$/, { error: "Enter a valid NIC number (e.g. 901234567V or 199012345678)." });

/** One uploaded document as returned by `<ImageUpload>`; the signature is verified server-side. */
export const uploadedDocumentSchema = z.object({
  publicId: z.string().min(1).max(255),
  version: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  format: z.enum(ALLOWED_IMAGE_FORMATS),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
});
export type UploadedDocument = z.infer<typeof uploadedDocumentSchema>;

export const vendorApplicationSchema = z.object({
  shopName: trimmed(2, 60, "Shop name"),
  description: z.string().trim().max(500, { error: "Description must be 500 characters or fewer." }).optional(),
  phone: sriLankaMobile,
  nicNumber,
  brNumber: z
    .string()
    .trim()
    .toUpperCase()
    .max(30)
    .regex(/^[A-Z0-9 /-]*$/, { error: "BR number may only contain letters, digits, spaces, / and -." })
    .optional(),
  bankName: trimmed(2, 80, "Bank name"),
  bankBranch: trimmed(2, 80, "Bank branch"),
  bankAccountName: trimmed(2, 100, "Account holder name"),
  bankAccountNumber: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^\d{6,20}$/, { error: "Account number must be 6–20 digits." })),
  documents: z
    .array(uploadedDocumentSchema)
    .min(1, { error: "Upload at least one NIC or BR document." })
    .max(MAX_APPLICATION_DOCUMENTS, { error: `Upload at most ${MAX_APPLICATION_DOCUMENTS} documents.` }),
});
export type VendorApplicationInput = z.infer<typeof vendorApplicationSchema>;

export const rejectApplicationSchema = z.object({
  vendorId: z.string().min(1),
  reason: trimmed(5, 500, "A rejection reason"),
});

/** Suspend or restore a shop. */
export const suspensionSchema = z.object({
  vendorId: z.string().min(1),
  reason: trimmed(5, 500, "A reason"),
});

export const vendorIdSchema = z.object({ vendorId: z.string().min(1) });
