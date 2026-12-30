import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => {
  class AuthError extends Error {
    type = "AuthError";
  }
  class CredentialsSignin extends AuthError {
    type = "CredentialsSignin";
  }
  return { AuthError, CredentialsSignin };
});
const jar = { delete: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }) }));
vi.mock("@/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: vi.fn(), create: vi.fn() } } }));
vi.mock("./password", () => ({ hashPassword: vi.fn(async () => "hash"), verifyPassword: vi.fn() }));
vi.mock("@/lib/rate-limit/server", () => ({ takeAttempt: vi.fn(), clearAttempts: vi.fn() }));

const { CredentialsSignin } = await import("next-auth");
const { signIn, signOut } = await import("@/auth");
const { db } = await import("@/lib/db");
const { verifyPassword } = await import("./password");
const { takeAttempt, clearAttempts } = await import("@/lib/rate-limit/server");
const { TooManySignIns, authorizePassword } = await import("./credentials");
const { signInWithPassword, signOutAction, signUpWithPassword } = await import("./actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const request = { headers: new Headers({ "x-forwarded-for": "203.0.113.7" }) };
const giveBack = vi.fn(async () => {});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(takeAttempt).mockResolvedValue({ allowed: true, giveBack });
});

describe("authorizePassword", () => {
  const login = { email: " A@x.lk ", password: "right" };

  it("counts per address and per email, and forgets both on success", async () => {
    vi.mocked(db.user.findUnique).mockResolvedValue({ id: "u1", email: "a@x.lk", passwordHash: "h", role: "VENDOR" } as never);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    expect(await authorizePassword(login, request)).toMatchObject({ id: "u1", role: "VENDOR" });
    expect(takeAttempt).toHaveBeenCalledWith([["signInIp", "203.0.113.7"], ["signInEmail", "a@x.lk"]]);
    expect(giveBack).toHaveBeenCalled();
    expect(clearAttempts).toHaveBeenCalledWith("signInEmail", "a@x.lk");
  });

  it("keeps the count for a wrong password and for an unknown email", async () => {
    vi.mocked(db.user.findUnique).mockResolvedValueOnce({ id: "u1", passwordHash: "h" } as never).mockResolvedValueOnce(null);
    vi.mocked(verifyPassword).mockResolvedValue(false);
    expect(await authorizePassword(login, request)).toBeNull();
    expect(await authorizePassword(login, request)).toBeNull();
    expect(giveBack).not.toHaveBeenCalled();
    expect(clearAttempts).not.toHaveBeenCalled();
  });

  it("refuses before looking at the account once over the limit", async () => {
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: false, giveBack });
    await expect(authorizePassword(login, request)).rejects.toBeInstanceOf(TooManySignIns);
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("sign-in and sign-up forms", () => {
  it("tells a limited visitor to wait, and others only that the details are wrong", async () => {
    vi.mocked(signIn).mockRejectedValueOnce(new TooManySignIns()).mockRejectedValueOnce(new CredentialsSignin());
    const fields = form({ email: "a@x.lk", password: "x" });
    expect((await signInWithPassword(undefined, fields))?.error).toMatch(/Too many attempts/);
    expect((await signInWithPassword(undefined, fields))?.error).toBe("Invalid email or password.");
  });

  it("limits new accounts per address before checking the email", async () => {
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: false, giveBack });
    const state = await signUpWithPassword(undefined, form({ name: "A", email: "a@x.lk", password: "long-enough" }));
    expect(state?.error).toMatch(/Too many attempts/);
    expect(takeAttempt).toHaveBeenCalledWith([["signUpIp", "203.0.113.7"]]);
    expect(db.user.findUnique).not.toHaveBeenCalled();
    expect(db.user.create).not.toHaveBeenCalled();
  });
});

describe("sign out", () => {
  it("forgets the orders remembered in this browser, so the next person can't open them", async () => {
    await signOutAction();
    expect(jar.delete).toHaveBeenCalledWith("acr_guest_orders");
    expect(signOut).toHaveBeenCalledWith({ redirectTo: "/" });
    expect(jar.delete.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(signOut).mock.invocationCallOrder[0]);
  });
});
