import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { CLOUDINARY } from "./e2e-env.mjs";

/** 1×1 PNG used as the "uploaded" file and as every Cloudinary image the page loads. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

export const pngFile = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

/**
 * Stands in for Cloudinary (no keys yet): answers the browser's signed upload with a result signed
 * like Cloudinary does (`public_id` + `version` + API secret), so the server verifies it for real.
 * Also serves a placeholder for the fake account's image URLs (direct and via `/_next/image`).
 */
export async function mockCloudinary(page: Page) {
  let n = 0;
  await page.route(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, async (route) => {
    const folder = /name="folder"\r\n\r\n([^\r]+)/.exec(route.request().postData() ?? "")?.[1];
    if (!folder) return route.fulfill({ status: 400, json: { error: { message: "E2E mock: no folder" } } });
    const publicId = `${folder}/e2e-${++n}`;
    const version = 1_700_000_000 + n;
    const signature = createHash("sha1")
      .update(`public_id=${publicId}&version=${version}${CLOUDINARY.apiSecret}`)
      .digest("hex");
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        public_id: publicId,
        version,
        signature,
        format: "png",
        width: 1,
        height: 1,
        secure_url: `https://res.cloudinary.com/${CLOUDINARY.cloudName}/image/upload/v${version}/${publicId}.png`,
      },
    });
  });
  const image = { status: 200, contentType: "image/png", body: PNG };
  await page.route(`https://res.cloudinary.com/${CLOUDINARY.cloudName}/**`, (route) => route.fulfill(image));
  await page.route(
    (url) => url.pathname === "/_next/image" && (url.searchParams.get("url") ?? "").includes(`/${CLOUDINARY.cloudName}/`),
    (route) => route.fulfill(image),
  );
}
