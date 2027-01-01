import { describe, expect, it } from "vitest";
import { isPublicSite, robotsRules } from "./seo";

describe("isPublicSite", () => {
  it("is true only on the Production deployment", () => {
    expect(isPublicSite("production")).toBe(true);
    expect(isPublicSite("preview")).toBe(false);
    expect(isPublicSite(undefined)).toBe(false);
  });
});

describe("robotsRules", () => {
  it("keeps private pages out and points at the sitemap", () => {
    const { rules, sitemap } = robotsRules(true, "https://shop.example");
    expect(rules).toMatchObject({ userAgent: "*", allow: "/" });
    expect((rules as { disallow: string[] }).disallow).toEqual(expect.arrayContaining(["/admin", "/vendor", "/checkout", "/orders", "/api/"]));
    expect(sitemap).toBe("https://shop.example/sitemap.xml");
  });

  it("blocks everything anywhere else", () => {
    expect(robotsRules(false, "https://x.example")).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
