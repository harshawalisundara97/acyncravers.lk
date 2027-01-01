import "server-only";
import type { getCloudinaryConfig } from "./cloudinary";
import { isPrivateFolder, MAX_IMAGE_BYTES, type UploadFolder } from "./limits";

type Config = NonNullable<ReturnType<typeof getCloudinaryConfig>>;

const TIMEOUT_MS = 5_000;

/** Bytes Cloudinary stored for an image, from its Admin API. */
async function storedBytes(config: Config, folder: UploadFolder, publicId: string): Promise<number> {
  const type = isPrivateFolder(folder) ? "authenticated" : "upload";
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/resources/image/${type}/${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Cloudinary responded ${res.status}.`);
  const { bytes } = (await res.json()) as { bytes?: unknown };
  if (typeof bytes !== "number") throw new Error("Cloudinary sent no size.");
  return bytes;
}

/**
 * True when any of these new uploads is stored with more than `MAX_IMAGE_BYTES`. The size checked before signing
 * comes from the browser, and Cloudinary's signature doesn't cover the real one, so it is checked again on save.
 * If Cloudinary can't answer (down, or the plan's hourly Admin API limit), the save goes on and the error is logged:
 * a fault there must not stop shops from working.
 */
export async function hasOversizedUpload(config: Config, folder: UploadFolder, publicIds: string[]): Promise<boolean> {
  const sizes = await Promise.all(
    publicIds.map((id) =>
      storedBytes(config, folder, id).catch((error) => {
        console.error("[uploads] could not check a stored image size; allowing it —", error instanceof Error ? error.message : error);
        return 0;
      }),
    ),
  );
  return sizes.some((bytes) => bytes > MAX_IMAGE_BYTES);
}
