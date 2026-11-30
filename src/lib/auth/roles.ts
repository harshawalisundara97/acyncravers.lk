import type { Role } from "@/generated/prisma/enums";

/** Roles allowed into each protected route prefix. Checked by the proxy and by server guards. */
export const protectedRoutes: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/vendor", roles: ["VENDOR"] },
];

/** Roles required for `pathname`, or `null` when the route is public. */
export function routeRoles(pathname: string): Role[] | null {
  const match = protectedRoutes.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return match?.roles ?? null;
}

export type Access = "ok" | "unauthenticated" | "forbidden";

export function checkAccess(role: Role | null | undefined, allowed: Role[]): Access {
  if (!role) return "unauthenticated";
  return allowed.includes(role) ? "ok" : "forbidden";
}

/** Only same-origin relative paths; anything else falls back to `/` (prevents open redirects). */
export function safeCallbackUrl(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}

export function signInPath(callbackUrl?: string): string {
  const target = safeCallbackUrl(callbackUrl);
  return target === "/" ? "/sign-in" : `/sign-in?callbackUrl=${encodeURIComponent(target)}`;
}
