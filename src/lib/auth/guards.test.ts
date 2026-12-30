import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: vi.fn() } } }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

const { auth } = await import("@/auth");
const { db } = await import("@/lib/db");
const { requireRole } = await import("./guards");

const mockAuth = vi.mocked(auth as unknown as () => Promise<unknown>);
const mockFindUser = vi.mocked(db.user.findUnique as unknown as () => Promise<unknown>);

function signedInAs(role: "CUSTOMER" | "VENDOR" | "ADMIN", sessionRole = role) {
  mockAuth.mockResolvedValue({ user: { id: "u1", role: sessionRole } });
  mockFindUser.mockResolvedValue({ id: "u1", name: "U", email: "u@example.com", role, sessionVersion: 0 });
}

describe("requireRole", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects signed-out users to sign-in with a callback", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(requireRole(["ADMIN"], "/admin")).rejects.toThrow(
      "REDIRECT:/sign-in?callbackUrl=%2Fadmin",
    );
  });

  it("blocks a customer from admin and vendor routes", async () => {
    signedInAs("CUSTOMER");
    await expect(requireRole(["ADMIN"])).rejects.toThrow("REDIRECT:/forbidden");
    await expect(requireRole(["VENDOR"])).rejects.toThrow("REDIRECT:/forbidden");
  });

  it("lets an admin into admin routes", async () => {
    signedInAs("ADMIN");
    await expect(requireRole(["ADMIN"])).resolves.toMatchObject({ id: "u1", role: "ADMIN" });
  });

  it("lets a vendor into vendor routes", async () => {
    signedInAs("VENDOR");
    await expect(requireRole(["VENDOR"])).resolves.toMatchObject({ role: "VENDOR" });
  });

  it("trusts the database role over a stale session role", async () => {
    signedInAs("CUSTOMER", "ADMIN"); // role revoked after the JWT was issued
    await expect(requireRole(["ADMIN"])).rejects.toThrow("REDIRECT:/forbidden");
  });

  it("ends sessions from before a password reset, and keeps newer ones", async () => {
    const session = (sessionVersion?: number) => mockAuth.mockResolvedValue({ user: { id: "u1", role: "ADMIN", sessionVersion } });
    mockFindUser.mockResolvedValue({ id: "u1", name: "U", email: "u@example.com", role: "ADMIN", sessionVersion: 1 });
    for (const old of [undefined, 0]) {
      session(old);
      await expect(requireRole(["ADMIN"])).rejects.toThrow("REDIRECT:/sign-in");
    }
    session(1);
    const user = await requireRole(["ADMIN"]);
    expect(user).toEqual({ id: "u1", name: "U", email: "u@example.com", role: "ADMIN" });
  });

  it("treats a deleted user as signed out", async () => {
    mockAuth.mockResolvedValue({ user: { id: "gone", role: "ADMIN" } });
    mockFindUser.mockResolvedValue(null);
    await expect(requireRole(["ADMIN"])).rejects.toThrow("REDIRECT:/sign-in");
  });
});
