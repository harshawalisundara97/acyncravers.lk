import "server-only";
import type { db } from "@/lib/db";
import { getCloudinaryConfig, isOwnUpload, privateDownloadUrl, verifyUploadSignature } from "@/lib/uploads/cloudinary";
import { TOO_LARGE } from "@/lib/uploads/limits";
import { hasOversizedUpload } from "@/lib/uploads/stored-size";
import { documentRef, parseDocumentRef } from "@/lib/vendors/application";
import type { UploadedDocument } from "@/lib/vendors/schemas";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** Serialises replies, answers and closing for one post, so only one reply can ever be matched. */
export async function lockPost(tx: Pick<Tx, "$queryRaw">, postId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "LostFoundPost" WHERE id = ${postId} FOR UPDATE`;
}

/** Private ref for a reply photo, after checking it is this user's own signed upload, within the size limit. */
export async function replyPhotoRef(photo: UploadedDocument | undefined, userId: string): Promise<{ ok: true; ref: string | null } | { ok: false; error: string }> {
  if (!photo) return { ok: true, ref: null };
  const config = getCloudinaryConfig();
  if (!config) return { ok: false, error: "Image uploads are not configured yet." };
  const genuine =
    isOwnUpload(photo.publicId, "lost-found-replies", userId) &&
    verifyUploadSignature({ public_id: photo.publicId, version: photo.version, signature: photo.signature }, config.apiSecret);
  if (!genuine) return { ok: false, error: "The photo upload could not be verified. Upload it again." };
  if (await hasOversizedUpload(config, "lost-found-replies", [photo.publicId])) return { ok: false, error: TOO_LARGE };
  return { ok: true, ref: documentRef(photo) };
}

/** Short-lived link to a reply photo. Call it only for the two people in the reply. */
export function replyPhotoUrl(ref: string | null): string | null {
  const config = getCloudinaryConfig();
  const asset = ref ? parseDocumentRef(ref) : null;
  return config && asset ? privateDownloadUrl(config, asset) : null;
}
