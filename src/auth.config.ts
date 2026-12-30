import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/** Google is enabled only when both credentials are set (see .env.example). */
export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

/**
 * Shared Auth.js config without the database (used by the proxy). Providers that need
 * Prisma (Credentials) and the adapter are added in `src/auth.ts`.
 */
export const authConfig = {
  pages: { signIn: "/sign-in" },
  session: { strategy: "jwt" },
  providers: googleEnabled ? [Google] : [],
  callbacks: {
    jwt({ token, user }) {
      // `user` is only present on sign-in; the role in the token is for optimistic UI/proxy
      // checks. Server guards re-read the role from the database.
      if (user) {
        token.role = user.role ?? "CUSTOMER";
        token.sessionVersion = user.sessionVersion ?? 0;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.role = token.role ?? "CUSTOMER";
      session.user.sessionVersion = token.sessionVersion ?? 0; // sessions from before T-27 have none
      return session;
    },
  },
} satisfies NextAuthConfig;
