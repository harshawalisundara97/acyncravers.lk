import { describe, expect, it } from "vitest";
import { checkAccess, routeRoles, safeCallbackUrl, signInPath } from "./roles";

describe("routeRoles", () => {
  it("protects /admin and /vendor trees", () => {
    expect(routeRoles("/admin")).toEqual(["ADMIN"]);
    expect(routeRoles("/admin/vendors/1")).toEqual(["ADMIN"]);
    expect(routeRoles("/vendor")).toEqual(["VENDOR"]);
    expect(routeRoles("/vendor/products")).toEqual(["VENDOR"]);
  });

  it("leaves other routes public, including look-alike prefixes", () => {
    expect(routeRoles("/")).toBeNull();
    expect(routeRoles("/sign-in")).toBeNull();
    expect(routeRoles("/administrator")).toBeNull();
    expect(routeRoles("/vendors")).toBeNull();
  });
});

describe("checkAccess", () => {
  it("requires a session", () => {
    expect(checkAccess(null, ["ADMIN"])).toBe("unauthenticated");
    expect(checkAccess(undefined, ["VENDOR"])).toBe("unauthenticated");
  });

  it("blocks customers from vendor and admin routes", () => {
    expect(checkAccess("CUSTOMER", ["ADMIN"])).toBe("forbidden");
    expect(checkAccess("CUSTOMER", ["VENDOR"])).toBe("forbidden");
  });

  it("allows matching roles only", () => {
    expect(checkAccess("ADMIN", ["ADMIN"])).toBe("ok");
    expect(checkAccess("VENDOR", ["VENDOR"])).toBe("ok");
    expect(checkAccess("VENDOR", ["ADMIN"])).toBe("forbidden");
    expect(checkAccess("ADMIN", ["VENDOR"])).toBe("forbidden");
  });
});

describe("safeCallbackUrl", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeCallbackUrl("/admin?tab=1")).toBe("/admin?tab=1");
  });

  it("rejects external or malformed targets", () => {
    for (const v of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "/a/..//evil.example", "/%2e//evil.example", "admin", "", null, 3]) {
      expect(safeCallbackUrl(v)).toBe("/");
    }
  });

  it("builds the sign-in path", () => {
    expect(signInPath()).toBe("/sign-in");
    expect(signInPath("/admin")).toBe("/sign-in?callbackUrl=%2Fadmin");
    expect(signInPath("//evil.example")).toBe("/sign-in");
  });
});

describe("Lost & Found routes (T-39)", () => {
  it("needs any signed-in account to post or see your own posts, while the list and posts stay public", () => {
    for (const path of ["/lost-found/new", "/lost-found/mine"]) expect(routeRoles(path)).toEqual(["CUSTOMER", "VENDOR", "ADMIN"]);
    expect(routeRoles("/lost-found")).toBeNull();
    expect(routeRoles("/lost-found/cmy1v3q5o000094xo")).toBeNull();
  });
});
