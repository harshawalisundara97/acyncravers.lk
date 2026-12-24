import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { checkAccess, routeRoles, signInPath } from "@/lib/auth/roles";

const { auth } = NextAuth(authConfig);

/**
 * Optimistic role check from the JWT so users are redirected early. Not the security
 * boundary: `requireRole` in `src/lib/auth/guards.ts` re-checks against the database.
 */
export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;
  const roles = routeRoles(pathname);
  if (!roles) return NextResponse.next();

  const access = checkAccess(req.auth?.user?.role, roles);
  if (access === "unauthenticated") {
    return NextResponse.redirect(new URL(signInPath(pathname + search), req.nextUrl));
  }
  if (access === "forbidden") return NextResponse.redirect(new URL("/forbidden", req.nextUrl));
  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/vendor/:path*", "/lost-found/new", "/lost-found/mine"],
};
