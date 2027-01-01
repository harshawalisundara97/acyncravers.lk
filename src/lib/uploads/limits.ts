import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";

/** Image upload limits shared by the client component and the server signer. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Cloudinary `allowed_formats` (enforced by Cloudinary because it is part of the signature). */
export const ALLOWED_IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp"] as const;
/** Longest side kept on Cloudinary; larger images are scaled down on upload. */
export const MAX_IMAGE_DIMENSION = 2000;

/** Upload purposes; each maps to its own Cloudinary folder. */
export const UPLOAD_FOLDERS = [
  "products",
  "rentals",
  "events",
  "vendor-applications",
  "payment-slips",
  "lost-found",
  "lost-found-replies",
] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/** Who may upload to each folder (T-33). Applicants are still customers; anyone signed in can use Lost & Found. */
const UPLOAD_ROLES: Record<UploadFolder, readonly Role[]> = {
  products: ["VENDOR"],
  rentals: ["VENDOR"],
  "payment-slips": ["VENDOR"],
  events: ["ADMIN"],
  "vendor-applications": ["CUSTOMER", "VENDOR", "ADMIN"],
  "lost-found": ["CUSTOMER", "VENDOR", "ADMIN"],
  "lost-found-replies": ["CUSTOMER", "VENDOR", "ADMIN"],
};

export function canUploadTo(folder: UploadFolder, role: Role): boolean {
  return UPLOAD_ROLES[folder].includes(role);
}

/**
 * Folders uploaded as Cloudinary `authenticated` assets: no public URL; the server hands
 * out short-lived signed download links (`privateDownloadUrl`). Vendor NIC/BR documents (T-05)
 * and subscription bank slips (T-06), and photos sent with a Lost & Found reply (T-39).
 */
export const PRIVATE_UPLOAD_FOLDERS: readonly UploadFolder[] = ["vendor-applications", "payment-slips", "lost-found-replies"];

export function isPrivateFolder(folder: UploadFolder): boolean {
  return PRIVATE_UPLOAD_FOLDERS.includes(folder);
}

/**
 * Photos other people can see lose GPS and other metadata on upload, so they can't reveal where someone lives:
 * every public folder, and Lost & Found replies. Private documents for admins keep theirs.
 */
export function stripsMetadata(folder: UploadFolder): boolean {
  return !isPrivateFolder(folder) || folder === "lost-found-replies";
}

export const TOO_LARGE = "Images must be 5 MB or smaller.";

export const imageFileSchema = z.object({
  type: z.enum(ALLOWED_IMAGE_TYPES, { error: "Only JPEG, PNG or WebP images are allowed." }),
  size: z
    .number()
    .int()
    .positive({ error: "The file is empty." })
    .max(MAX_IMAGE_BYTES, { error: TOO_LARGE }),
});

export const signUploadSchema = imageFileSchema.extend({
  folder: z.enum(UPLOAD_FOLDERS),
});

/** First validation error for a file, or `null` when it is acceptable. */
export function validateImageFile(file: { type: string; size: number }): string | null {
  const parsed = imageFileSchema.safeParse({ type: file.type, size: file.size });
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Invalid image.");
}
