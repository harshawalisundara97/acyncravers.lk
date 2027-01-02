import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";

export type CurrentUser = { id: string; name: string | null; email: string | null; role: Role };

/** The account behind a session, or `null` when it is gone or the session is from before its last password reset. */
export async function findSessionUser(session: { id?: string; sessionVersion?: number } | undefined): Promise<CurrentUser | null> {
  if (!session?.id) return null;
  const found = await db.user.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, email: true, role: true, sessionVersion: true },
  });
  if (!found) return null;
  const { sessionVersion, ...user } = found;
  return sessionVersion === (session.sessionVersion ?? 0) ? user : null;
}
