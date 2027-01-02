import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "@/auth.config";
import { checkAccess, homePath, routeRoles, safeCallbackUrl, signInPath } from "@/lib/auth/roles";
import { findSessionUser } from "@/lib/auth/session-user";
import { isMissingStorefrontPage } from "@/lib/storefront/page-exists";

const { auth } = NextAuth(authConfig);

/**
 * Optimistic role check from the JWT so users are redirected early. Not the security
 * boundary: `requireRole` in `src/lib/auth/guards.ts` re-checks against the database.
 */
const roleProxy = auth((req) => {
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

/**
 * Sends people who are already signed in on to the page they came for, or to their own area. Done here, not in the
 * page: Next keeps visited pages alive, so a redirect inside one can fire again later. The account is read from the
 * database because a session ended by a password reset must still reach the form.
 */
const signInProxy = auth(async (req) => {
  const session = req.auth?.user;
  const user = await findSessionUser(session).catch(() => null); // database trouble: show the form
  if (!user) return NextResponse.next();
  const target = safeCallbackUrl(req.nextUrl.searchParams.get("callbackUrl"));
  // A session whose role just changed can't open the new area until it is refreshed.
  const home = session?.role === user.role ? homePath(user.role) : "/";
  return NextResponse.redirect(new URL(target === "/" ? home : target, req.nextUrl));
});

/** Public pages get a real 404 when nothing public is behind the address; protected areas get the role check. */
export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  if (routeRoles(pathname)) return roleProxy(req, event as never);
  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();
  if (pathname === "/sign-in" || pathname === "/sign-up") return signInProxy(req, event as never);
  if (await isMissingStorefrontPage(pathname)) {
    return NextResponse.rewrite(new URL("/_not-found", req.nextUrl), { status: 404 });
  }
  return NextResponse.next();
}

// In-site navigation and prefetches (`rsc` header) skip the lookup: their status code is never seen.
// Next reads this object at build time, so it must be written out without constants.
export const config = {
  matcher: [
    "/admin/:path*",
    "/vendor/:path*",
    "/lost-found/new",
    "/lost-found/mine",
    "/sign-in",
    "/sign-up",
    { source: "/shop/:vendor/:product?", missing: [{ type: "header", key: "rsc" }] },
    { source: "/categories/:slug", missing: [{ type: "header", key: "rsc" }] },
    { source: "/events/:slug", missing: [{ type: "header", key: "rsc" }] },
    { source: "/rentals/:vendor/:rental", missing: [{ type: "header", key: "rsc" }] },
  ],
};
