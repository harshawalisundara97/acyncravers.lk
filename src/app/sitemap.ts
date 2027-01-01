import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/payhere/config";
import { listSitemapPaths, requestNow } from "@/lib/storefront/queries";

/** Public pages for search engines, read at request time. Draft policy pages stay out until their text is final. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteUrl();
  const fixed = ["", "/shop", "/rentals", "/events", "/lost-found", "/become-a-vendor", "/help"];
  const found = await listSitemapPaths(await requestNow());
  return [...fixed.map((path) => ({ url: origin + path })), ...found.map(({ path, updatedAt }) => ({ url: origin + path, lastModified: updatedAt }))];
}
