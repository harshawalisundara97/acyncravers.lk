import "server-only";
import { getCloudinaryConfig, isOwnUpload, verifyUploadSignature } from "@/lib/uploads/cloudinary";
import { TOO_LARGE, type UploadFolder } from "@/lib/uploads/limits";
import { hasOversizedUpload } from "@/lib/uploads/stored-size";
import { cloudinaryImageUrl } from "./rules";
import type { ProductImageInput } from "./schemas";

export type ImagePlan = { keep: { id: string; sortOrder: number }[]; create: { url: string; sortOrder: number }[] };

/**
 * Splits submitted listing images (products, rentals) into kept ones (must already belong to the
 * listing) and new uploads (must be genuine uploads into this user's `folder`, within the size limit). Order = sortOrder.
 */
export async function planImages(
  images: ProductImageInput[],
  existingIds: Set<string>,
  userId: string,
  folder: UploadFolder,
): Promise<{ ok: true; plan: ImagePlan } | { ok: false; error: string }> {
  const plan: ImagePlan = { keep: [], create: [] };
  const config = getCloudinaryConfig();
  const uploads: string[] = [];
  for (const [sortOrder, img] of images.entries()) {
    if ("id" in img) {
      if (!existingIds.has(img.id)) return { ok: false, error: "An image could not be found. Reload and try again." };
      plan.keep.push({ id: img.id, sortOrder });
      continue;
    }
    if (!config) return { ok: false, error: "Image uploads are not configured yet." };
    const genuine =
      isOwnUpload(img.publicId, folder, userId) &&
      verifyUploadSignature({ public_id: img.publicId, version: img.version, signature: img.signature }, config.apiSecret);
    if (!genuine) return { ok: false, error: "An image upload could not be verified. Upload it again." };
    uploads.push(img.publicId);
    plan.create.push({ url: cloudinaryImageUrl(config.cloudName, img), sortOrder });
  }
  if (config && (await hasOversizedUpload(config, folder, uploads))) return { ok: false, error: TOO_LARGE };
  return { ok: true, plan };
}
