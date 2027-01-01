import "server-only";
import { getCloudinaryConfig, isOwnUpload, privateDownloadUrl, verifyUploadSignature } from "@/lib/uploads/cloudinary";
import { TOO_LARGE } from "@/lib/uploads/limits";
import { hasOversizedUpload } from "@/lib/uploads/stored-size";
import { documentRef, parseDocumentRef } from "./application";
import type { UploadedDocument } from "./schemas";

/**
 * Checks each submitted document came from a real Cloudinary upload (response signature)
 * into this user's private `vendor-applications` folder, within the size limit. Returns the refs to store.
 */
export async function verifyApplicationDocuments(
  docs: UploadedDocument[],
  userId: string,
): Promise<{ ok: true; refs: string[] } | { ok: false; error: string }> {
  const config = getCloudinaryConfig();
  if (!config) return { ok: false, error: "Document uploads are not configured yet." };
  for (const doc of docs) {
    const genuine =
      isOwnUpload(doc.publicId, "vendor-applications", userId) &&
      verifyUploadSignature(
        { public_id: doc.publicId, version: doc.version, signature: doc.signature },
        config.apiSecret,
      );
    if (!genuine) return { ok: false, error: "A document upload could not be verified. Upload it again." };
  }
  if (await hasOversizedUpload(config, "vendor-applications", docs.map((d) => d.publicId))) return { ok: false, error: TOO_LARGE };
  return { ok: true, refs: [...new Set(docs.map(documentRef))] };
}

/** Short-lived signed links to an application's documents (admin review only). */
export function documentLinks(refs: string[]): { ref: string; url: string | null }[] {
  const config = getCloudinaryConfig();
  return refs.map((ref) => {
    const asset = parseDocumentRef(ref);
    return { ref, url: config && asset ? privateDownloadUrl(config, asset) : null };
  });
}
