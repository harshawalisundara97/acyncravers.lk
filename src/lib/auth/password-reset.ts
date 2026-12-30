import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { notificationMode } from "@/lib/notifications/adapters";
import { passwordReset } from "@/lib/notifications/messages";
import { deliver, notifyPasswordChanged } from "@/lib/notifications/notify";
import { clearAttempts } from "@/lib/rate-limit/server";
import { hashPassword } from "./password";

/** Password reset links (T-27): one-time, 30 minutes, kept in `VerificationToken` as a hash only. */
const PREFIX = "reset:";
export const RESET_MINUTES = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Emails a new link if the account exists. Runs after the response, so its timing doesn't show whether it does. */
export async function sendPasswordReset(email: string, now: Date = new Date()): Promise<void> {
  try {
    // Test mode writes emails to the log; a working link must never be in the live site's log.
    if (notificationMode() === "test" && process.env.VERCEL_ENV === "production") {
      console.warn("[auth] password reset not sent: NOTIFICATIONS_MODE is not live");
      return;
    }
    const user = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) return;
    const token = randomBytes(32).toString("base64url");
    const identifier = PREFIX + email;
    await db.$transaction(async (tx) => {
      await tx.verificationToken.deleteMany({ where: { identifier } });
      await tx.verificationToken.create({
        data: { identifier, token: hashToken(token), expires: new Date(now.getTime() + RESET_MINUTES * 60_000) },
      });
    });
    await deliver("password-reset", [passwordReset(token, RESET_MINUTES, { email })]);
  } catch (error) {
    console.error("[auth] could not prepare a password reset", error);
  }
}

/** Sets the new password and ends the account's sessions, if the link is still good. False when it is unknown, expired or already used. */
export async function applyPasswordReset(token: string, password: string, now: Date = new Date()): Promise<boolean> {
  const good = { token: hashToken(token), identifier: { startsWith: PREFIX }, expires: { gt: now } };
  const found = await db.verificationToken.findFirst({ where: good, select: { identifier: true } });
  if (!found) return false;
  const { identifier } = found;
  const email = identifier.slice(PREFIX.length);
  const passwordHash = await hashPassword(password);

  const changed = await db.$transaction(async (tx) => {
    // Deleting is the claim: of two requests with the same link, only one deletes a row.
    const claimed = await tx.verificationToken.deleteMany({ where: { ...good, identifier } });
    if (claimed.count !== 1) return false;
    const { count } = await tx.user.updateMany({ where: { email }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    await tx.verificationToken.deleteMany({ where: { identifier } });
    return count === 1;
  });
  if (changed) {
    await clearAttempts("signInEmail", email);
    await notifyPasswordChanged(email);
  }
  return changed;
}

/** Daily cron: drop links that were never used. */
export async function purgeResetTokens(now: Date): Promise<void> {
  await db.verificationToken.deleteMany({ where: { identifier: { startsWith: PREFIX }, expires: { lte: now } } });
}
