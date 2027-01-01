import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/payhere/config";
import { isPublicSite, robotsRules } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return robotsRules(isPublicSite(), siteUrl());
}
