"use server";

import { requireUser } from "@/lib/auth/guards";
import { takeAttempt } from "@/lib/rate-limit/server";
import { createSignedUpload, getCloudinaryConfig, type SignedUpload } from "./cloudinary";
import { canUploadTo, signUploadSchema, type UploadFolder } from "./limits";

export type SignUploadResult = { ok: true; upload: SignedUpload } | { ok: false; error: string };

/**
 * Signs one direct image upload for the signed-in user. Rejects wrong type / oversize
 * files, and folders the user's role may not use, before signing; Cloudinary itself enforces the signed `allowed_formats`.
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
  if (!canUploadTo(parsed.data.folder, user.role)) return { ok: false, error: "Your account can't upload images here." };
  const config = getCloudinaryConfig();
  if (!config) return { ok: false, error: "Image uploads are not configured yet." };
  const attempt = await takeAttempt([["uploadUser", user.id]]);
  if (!attempt.allowed) return { ok: false, error: "Too many uploads. Try again later." };
  return { ok: true, upload: createSignedUpload(config, parsed.data.folder, user.id) };
}
