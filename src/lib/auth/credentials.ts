import "server-only";
import { CredentialsSignin } from "next-auth";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit/rules";
import { clearAttempts, takeAttempt } from "@/lib/rate-limit/server";
import { verifyPassword } from "./password";
import { signInSchema } from "./schemas";

/** Too many wrong passwords. Thrown for unknown emails too, so it doesn't show whether an account exists. */
export class TooManySignIns extends CredentialsSignin {
  code = "rate_limited";
}

/**
 * Email + password check for Auth.js. The limit lives here, not in the sign-in form's action, because
 * /api/auth/callback/credentials can be called directly.
 */
export async function authorizePassword(raw: unknown, request: Pick<Request, "headers">) {
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;

  const attempt = await takeAttempt([
    ["signInIp", clientIp(request.headers)],
    ["signInEmail", email],
  ]);
  if (!attempt.allowed) throw new TooManySignIns();

  const user = await db.user.findUnique({ where: { email } });
  if (!user?.passwordHash) return null;
  if (!(await verifyPassword(password, user.passwordHash))) return null;

  await attempt.giveBack();
  await clearAttempts("signInEmail", email);
  return { id: user.id, email: user.email, name: user.name, image: user.image, role: user.role, sessionVersion: user.sessionVersion };
}
