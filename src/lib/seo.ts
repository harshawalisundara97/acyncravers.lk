import type { MetadataRoute } from "next";

/** Only the Production deployment may appear in search engines, never a Preview copy (T-31). */
export function isPublicSite(env: string | undefined = process.env.VERCEL_ENV): boolean {
  return env === "production";
}

/** Pages for one person or for staff. They are protected by sign-in and ownership checks; this only keeps crawlers away. */
const PRIVATE_PATHS = ["/admin", "/vendor", "/api/", "/cart", "/checkout", "/orders", "/bookings", "/wishlist", "/lost-found/mine", "/lost-found/new", "/reset-password", "/forbidden", "/dev/"];

export function robotsRules(publicSite: boolean, origin: string): MetadataRoute.Robots {
  if (!publicSite) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS }, sitemap: `${origin}/sitemap.xml` };
}
