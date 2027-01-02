import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Signed-in people are sent away from the sign-in pages (TASK-006). */
type Role = "CUSTOMER" | "VENDOR" | "ADMIN";
let session: { user: { id: string; role: Role; sessionVersion?: number } } | null;
vi.mock("next-auth", () => ({
  default: () => ({ auth: (handler: (req: NextRequest) => unknown) => (req: NextRequest) => handler(Object.assign(req, { auth: session })) }),
}));
vi.mock("next-auth/providers/google", () => ({ default: {} }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: vi.fn() } } }));
vi.mock("@/lib/storefront/page-exists", () => ({ isMissingStorefrontPage: vi.fn(async () => false) }));

const { db } = await import("@/lib/db");
const { proxy } = await import("./proxy");
const findUser = vi.mocked(db.user.findUnique as unknown as () => Promise<unknown>);

const signedIn = (role: Role, dbRole = role, sessionVersion = 0) => {
  session = { user: { id: "u1", role, sessionVersion: 0 } };
  findUser.mockResolvedValue({ id: "u1", name: "U", email: "u@example.com", role: dbRole, sessionVersion });
};
/** Where the proxy sends the request, or null when the page is shown. */
const sentTo = async (path: string, method = "GET") => {
  const res = await proxy(new NextRequest(`http://localhost${path}`, { method }), {} as never);
  return res?.headers.get("location")?.replace(/^http:\/\/localhost(?=\/)/, "") ?? null;
};

beforeEach(() => {
  vi.resetAllMocks();
  session = null;
});

describe.each(["/sign-in", "/sign-up"])("%s", (page) => {
  it("shows the form to signed-out people, without a database read", async () => {
    expect(await sentTo(`${page}?callbackUrl=%2Forders`)).toBeNull();
    expect(findUser).not.toHaveBeenCalled();
  });

  it.each([["CUSTOMER", "/"], ["VENDOR", "/vendor"], ["ADMIN", "/admin"]] as const)("sends a signed-in %s to %s", async (role, home) => {
    signedIn(role);
    expect(await sentTo(page)).toBe(home);
  });

  it("sends a signed-in person to the page they came for", async () => {
    signedIn("VENDOR");
    expect(await sentTo(`${page}?callbackUrl=${encodeURIComponent("/orders?a=1&b=2")}`)).toBe("/orders?a=1&b=2");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "/a/..//evil.example", "/%2e//evil.example"])(
    "ignores the unsafe callback %j",
    async (callback) => {
      signedIn("ADMIN");
      expect(await sentTo(`${page}?callbackUrl=${encodeURIComponent(callback)}`)).toBe("/admin");
    },
  );

  it("shows the form when the session was ended by a password reset or the account is gone", async () => {
    signedIn("CUSTOMER", "CUSTOMER", 1);
    expect(await sentTo(`${page}?callbackUrl=%2Forders`)).toBeNull();
    findUser.mockResolvedValue(null);
    expect(await sentTo(page)).toBeNull();
  });

  it("shows the form when the database fails", async () => {
    signedIn("CUSTOMER");
    findUser.mockRejectedValue(new Error("down"));
    expect(await sentTo(page)).toBeNull();
  });

  it("avoids an area the session can't open yet because the role just changed", async () => {
    signedIn("CUSTOMER", "VENDOR");
    expect(await sentTo(page)).toBe("/");
  });

  it("lets the form itself be sent", async () => {
    signedIn("CUSTOMER");
    expect(await sentTo(page, "POST")).toBeNull();
  });
});

it("still guards the shop and admin areas", async () => {
  expect(await sentTo("/admin?tab=1")).toBe("/sign-in?callbackUrl=%2Fadmin%3Ftab%3D1");
  signedIn("CUSTOMER");
  expect(await sentTo("/vendor")).toBe("/forbidden");
});
