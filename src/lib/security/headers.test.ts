import { describe, expect, it } from "vitest";
import { securityHeaders } from "./headers";

const headers = (dev = false) => Object.fromEntries(securityHeaders({ dev }).map(({ key, value }) => [key, value]));
const directive = (csp: string, name: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.split(" ")
    .slice(1) ?? [];

describe("securityHeaders (T-24)", () => {
  it("stops other sites from framing the site", () => {
    expect(headers()["X-Frame-Options"]).toBe("DENY");
    expect(directive(headers()["Content-Security-Policy"], "frame-ancestors")).toEqual(["'none'"]);
  });

  it("sends the basic protections", () => {
    expect(headers()).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("only enforces rules that can't break a page; the full policy just reports", () => {
    expect(headers()["Content-Security-Policy"]).not.toMatch(/script-src|default-src|img-src/);
    expect(directive(headers()["Content-Security-Policy-Report-Only"], "default-src")).toEqual(["'self'"]);
  });

  it("allows what the site uses: image uploads and delivery, and the PayHere form", () => {
    const csp = headers()["Content-Security-Policy-Report-Only"];
    expect(directive(csp, "connect-src")).toContain("https://api.cloudinary.com");
    expect(directive(csp, "img-src")).toEqual(expect.arrayContaining(["https://res.cloudinary.com", "https://api.cloudinary.com"]));
    expect(directive(csp, "form-action")).toEqual(expect.arrayContaining(["'self'", "https://sandbox.payhere.lk", "https://www.payhere.lk"]));
  });

  it("keeps every copy but the live site out of search engines", () => {
    const robots = (publicSite: boolean) => securityHeaders({ dev: false, publicSite }).find((h) => h.key === "X-Robots-Tag")?.value;
    expect(robots(false)).toBe("noindex, nofollow");
    expect(robots(true)).toBeUndefined();
  });

  it("allows eval in development only", () => {
    expect(headers(true)["Content-Security-Policy-Report-Only"]).toContain("'unsafe-eval'");
    expect(headers(false)["Content-Security-Policy-Report-Only"]).not.toContain("'unsafe-eval'");
  });
});
