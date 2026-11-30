"use server";

import { requireUser } from "@/lib/auth/guards";
import { createSignedUpload, getCloudinaryConfig, type SignedUpload } from "./cloudinary";
import { signUploadSchema, type UploadFolder } from "./limits";

export type SignUploadResult = { ok: true; upload: SignedUpload } | { ok: false; error: string };

/**
 * Signs one direct image upload for the signed-in user. Rejects wrong type / oversize
 * files before signing; Cloudinary itself enforces the signed `allowed_formats`.
 */
export async function signImageUpload(input: {
  folder: UploadFolder;
  type: string;
  size: number;
}): Promise<SignUploadResult> {
  const user = await requireUser();
  const parsed = signUploadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid upload." };
  }
  const config = getCloudinaryConfig();
  if (!config) return { ok: false, error: "Image uploads are not configured yet." };
  return { ok: true, upload: createSignedUpload(config, parsed.data.folder, user.id) };
}
