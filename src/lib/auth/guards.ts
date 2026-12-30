import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";
import { checkAccess, signInPath } from "./roles";

export type CurrentUser = { id: string; name: string | null; email: string | null; role: Role };

/**
 * Signed-in user with the role read fresh from the database, or `null`. Also `null` for a session from before
 * the last password reset (its version is older).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  await connection(); // auth() uses crypto randomness; mark this as request-time for Cache Components
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const found = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, sessionVersion: true },
  });
  if (!found) return null;
  const { sessionVersion, ...user } = found;
  return sessionVersion === (session.user.sessionVersion ?? 0) ? user : null;
}

/**
 * Server-side guard for pages, layouts, server actions and route handlers.
 * Redirects to sign-in when signed out and to /forbidden when the role is not allowed.
 */
export async function requireRole(allowed: Role[], callbackUrl?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  const access = checkAccess(user?.role, allowed);
  if (access === "unauthenticated") redirect(signInPath(callbackUrl));
  if (access === "forbidden") redirect("/forbidden");
  return user!;
}

export async function requireUser(callbackUrl?: string): Promise<CurrentUser> {
  return requireRole(["CUSTOMER", "VENDOR", "ADMIN"], callbackUrl);
}
