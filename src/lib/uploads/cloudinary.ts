import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  ALLOWED_IMAGE_FORMATS,
  isPrivateFolder,
  MAX_IMAGE_DIMENSION,
  stripsMetadata,
  type UploadFolder,
} from "./limits";

const ROOT_FOLDER = "acyncravers";

type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** Cloudinary credentials from env, or `null` when any is missing. */
export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/**
 * Cloudinary request signature: params sorted by key, joined as `k=v&k=v`,
 * secret appended, SHA-1 hex. Empty values are skipped.
 */
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((key) => params[key] !== "" && params[key] !== undefined)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

export type SignedUpload = {
  uploadUrl: string;
  /** Fields to send with the file as multipart form data. */
  fields: Record<string, string>;
};

/**
 * Signed parameters for one direct browser → Cloudinary image upload. Private folders
 * add the signed `type=authenticated`, so the asset has no public delivery URL. Cloudinary keeps a
 * photo's metadata through this upload transformation unless `fl_force_strip` is set.
 */
export function createSignedUpload(
  config: CloudinaryConfig,
  folder: UploadFolder,
  userId: string,
  timestamp = Math.floor(Date.now() / 1000),
): SignedUpload {
  const params = {
    allowed_formats: ALLOWED_IMAGE_FORMATS.join(","),
    folder: `${ROOT_FOLDER}/${folder}/${userId}`,
    timestamp,
    transformation: `c_limit,${stripsMetadata(folder) ? "fl_force_strip," : ""}w_${MAX_IMAGE_DIMENSION},h_${MAX_IMAGE_DIMENSION}`,
    ...(isPrivateFolder(folder) ? { type: "authenticated" } : {}),
  };
  const signature = signParams(params, config.apiSecret);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    fields: {
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      api_key: config.apiKey,
      signature,
    },
  };
}

/**
 * Checks the signature Cloudinary returns with an upload result, so feature forms
 * can trust a submitted `public_id`/`version` came from a real upload to our account.
 */
export function verifyUploadSignature(
  result: { public_id: string; version: number | string; signature: string },
  apiSecret: string,
): boolean {
  const expected = signParams({ public_id: result.public_id, version: result.version }, apiSecret);
  const a = Buffer.from(expected);
  const b = Buffer.from(result.signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when `publicId` lives in the given user's folder for that purpose. */
export function isOwnUpload(publicId: string, folder: UploadFolder, userId: string): boolean {
  return publicId.startsWith(`${ROOT_FOLDER}/${folder}/${userId}/`);
}

/**
 * Short-lived signed link to a private (`authenticated`) asset via Cloudinary's download
 * API — the same URL the SDK's `private_download_url` builds. Server-side only.
 */
export function privateDownloadUrl(
  config: CloudinaryConfig,
  asset: { publicId: string; format: string },
  { expiresInSeconds = 300, now = Math.floor(Date.now() / 1000) } = {},
): string {
  const params = {
    expires_at: now + expiresInSeconds,
    format: asset.format,
    public_id: asset.publicId,
    timestamp: now,
    type: "authenticated",
  };
  const query = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    api_key: config.apiKey,
    signature: signParams(params, config.apiSecret),
  });
  return `https://api.cloudinary.com/v1_1/${config.cloudName}/image/download?${query}`;
}
