import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }) }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = {
    user: { findUnique: vi.fn(), updateMany: vi.fn() },
    verificationToken: { findFirst: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(async (work: (tx: unknown) => unknown): Promise<unknown> => work(db)),
  };
  return { db };
});
vi.mock("./password", () => ({ hashPassword: vi.fn(async () => "new-hash") }));
vi.mock("@/lib/rate-limit/server", () => ({ takeAttempt: vi.fn(), clearAttempts: vi.fn() }));
vi.mock("@/lib/notifications/notify", () => ({ deliver: vi.fn(), notifyPasswordChanged: vi.fn() }));

const { after } = await import("next/server");
const { db } = await import("@/lib/db");
const { hashPassword } = await import("./password");
const { takeAttempt, clearAttempts } = await import("@/lib/rate-limit/server");
const { deliver } = await import("@/lib/notifications/notify");
const { sendPasswordReset } = await import("./password-reset");
const { requestPasswordReset, resetPassword } = await import("./password-reset-actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const TOKEN = "t".repeat(43);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(takeAttempt).mockResolvedValue({ allowed: true, giveBack: vi.fn() });
});
afterEach(() => vi.unstubAllEnvs());

describe("requestPasswordReset", () => {
  it("gives the same answer for any email, and looks the account up only after answering", async () => {
    expect(await requestPasswordReset(undefined, form({ email: " A@x.lk " }))).toEqual({ ok: true });
    expect(takeAttempt).toHaveBeenCalledWith([["resetIp", "203.0.113.7"], ["resetEmail", "a@x.lk"]]);
    expect(after).toHaveBeenCalledTimes(1);
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it("refuses a bad address, and too many requests", async () => {
    expect((await requestPasswordReset(undefined, form({ email: "nope" })))?.error).toMatch(/valid email/);
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: false, giveBack: vi.fn() });
    expect((await requestPasswordReset(undefined, form({ email: "a@x.lk" })))?.error).toMatch(/Too many attempts/);
    expect(after).not.toHaveBeenCalled();
  });
});

describe("sendPasswordReset", () => {
  const now = new Date("2026-12-25T10:00:00Z");

  it("does nothing for an unknown email", async () => {
    vi.mocked(db.user.findUnique).mockResolvedValue(null);
    await sendPasswordReset("a@x.lk", now);
    expect(db.verificationToken.create).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });

  it("replaces older links, stores only a hash for 30 minutes and emails the link", async () => {
    vi.mocked(db.user.findUnique).mockResolvedValue({ id: "u1" } as never);
    await sendPasswordReset("a@x.lk", now);
    expect(db.verificationToken.deleteMany).toHaveBeenCalledWith({ where: { identifier: "reset:a@x.lk" } });
    const { data } = vi.mocked(db.verificationToken.create).mock.calls[0][0];
    const email = vi.mocked(deliver).mock.calls[0][1][0]!.email!;
    const token = /reset-password\?token=([\w-]+)/.exec(email.text)![1];
    expect(token).toHaveLength(43);
    expect(data).toEqual({ identifier: "reset:a@x.lk", token: sha256(token), expires: new Date("2026-12-25T10:30:00Z") });
    expect(email.to).toBe("a@x.lk");
  });

  it("never writes a working link to the live site's log while emails are in test mode", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NOTIFICATIONS_MODE", "test");
    vi.mocked(db.user.findUnique).mockResolvedValue({ id: "u1" } as never);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await sendPasswordReset("a@x.lk", now);
    expect(db.verificationToken.create).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("a@x.lk");
  });
});

describe("resetPassword", () => {
  const send = (password = "new-password") => resetPassword(undefined, form({ token: TOKEN, password }));

  it("changes the password once, removes every link and lifts the sign-in lock", async () => {
    vi.mocked(db.verificationToken.findFirst).mockResolvedValue({ identifier: "reset:a@x.lk" } as never);
    vi.mocked(db.verificationToken.deleteMany).mockResolvedValue({ count: 1 });
    vi.mocked(db.user.updateMany).mockResolvedValue({ count: 1 });
    expect(await send()).toEqual({ ok: true });
    expect(vi.mocked(db.verificationToken.findFirst).mock.calls[0][0]!.where).toMatchObject({ token: sha256(TOKEN), identifier: { startsWith: "reset:" } });
    expect(db.user.updateMany).toHaveBeenCalledWith({ where: { email: "a@x.lk" }, data: { passwordHash: "new-hash", sessionVersion: { increment: 1 } } });
    expect(db.verificationToken.deleteMany).toHaveBeenLastCalledWith({ where: { identifier: "reset:a@x.lk" } });
    expect(clearAttempts).toHaveBeenCalledWith("signInEmail", "a@x.lk");
  });

  it("refuses an unknown or expired link without hashing anything", async () => {
    vi.mocked(db.verificationToken.findFirst).mockResolvedValue(null);
    expect(await send()).toMatchObject({ badLink: true });
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it("refuses when another request used the link first", async () => {
    vi.mocked(db.verificationToken.findFirst).mockResolvedValue({ identifier: "reset:a@x.lk" } as never);
    vi.mocked(db.verificationToken.deleteMany).mockResolvedValue({ count: 0 });
    expect(await send()).toMatchObject({ badLink: true });
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it("applies the sign-up password rules and keeps the link", async () => {
    expect((await send("short"))?.error).toMatch(/at least 8/);
    expect(db.verificationToken.findFirst).not.toHaveBeenCalled();
  });
});
