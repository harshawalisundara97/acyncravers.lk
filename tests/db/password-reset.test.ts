import { beforeEach, describe, expect, it, vi } from "vitest";

/** Password reset links (T-27) on a real Postgres database, with parallel requests. */
vi.mock("server-only", () => ({}));

const { db } = await import("@/lib/db");
const { verifyPassword } = await import("@/lib/auth/password");
const { applyPasswordReset, purgeResetTokens, sendPasswordReset } = await import("@/lib/auth/password-reset");

const EMAIL = "reset@example.com";
const now = new Date("2026-12-25T10:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
const log = vi.spyOn(console, "info").mockImplementation(() => {});

/** Asks for a link and reads it from the test-mode email in the log. */
async function link(at = now) {
  log.mockClear();
  await sendPasswordReset(EMAIL, at);
  return /token=([\w-]+)/.exec(String(log.mock.calls[0]?.[0]))![1];
}
const passwordIs = async (password: string) => verifyPassword(password, (await db.user.findUniqueOrThrow({ where: { email: EMAIL } })).passwordHash!);

beforeEach(async () => {
  await db.verificationToken.deleteMany();
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.create({ data: { email: EMAIL, name: "R", passwordHash: "old" } });
});

describe("password reset", () => {
  it("lets one of several parallel uses through, then never again", async () => {
    const token = await link();
    const tries = ["password-1", "password-2", "password-3", "password-4"];
    const results = await Promise.all(tries.map((p) => applyPasswordReset(token, p, now)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await passwordIs(tries[results.indexOf(true)])).toBe(true);
    expect(await applyPasswordReset(token, "password-5", now)).toBe(false);
    expect(await db.verificationToken.count()).toBe(0);
  });

  it("ends the account's other sessions once per reset, and nobody else's", async () => {
    await db.user.deleteMany({ where: { email: "bystander@example.com" } });
    await db.user.create({ data: { email: "bystander@example.com" } });
    const token = await link();
    await applyPasswordReset(token, "password-1", now);
    await applyPasswordReset(token, "password-2", now);
    const version = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email } })).sessionVersion;
    expect([await version(EMAIL), await version("bystander@example.com")]).toEqual([1, 0]);
  });

  it("purges only links that have expired", async () => {
    await link();
    await purgeResetTokens(minutes(29));
    expect(await db.verificationToken.count()).toBe(1);
    await purgeResetTokens(minutes(30));
    expect(await db.verificationToken.count()).toBe(0);
  });

  it("refuses an expired link, and an older link once a new one is sent", async () => {
    const old = await link();
    expect(await applyPasswordReset(old, "password-1", minutes(30))).toBe(false);
    const fresh = await link(minutes(1));
    expect(await applyPasswordReset(old, "password-1", minutes(2))).toBe(false);
    expect(await applyPasswordReset(fresh, "password-2", minutes(30))).toBe(true);
    expect(await passwordIs("password-2")).toBe(true);
  });
});
