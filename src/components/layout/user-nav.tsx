import Link from "next/link";
import { connection } from "next/server";
import { auth } from "@/auth";
import { signOutAction } from "@/lib/auth/actions";

const dashboard = { ADMIN: { href: "/admin", label: "Admin" }, VENDOR: { href: "/vendor", label: "My shop" } } as const;

/** Reads the session, so it must render inside <Suspense>. Display only; guards live on the server. */
export async function UserNav() {
  await connection(); // auth() uses crypto randomness; mark this as request-time for Cache Components
  const session = await auth();
  if (!session?.user) {
    return (
      <Link href="/sign-in" className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:text-neon-cyan">
        Sign in
      </Link>
    );
  }

  const link = session.user.role !== "CUSTOMER" ? dashboard[session.user.role] : null;
  return (
    <div className="flex items-center text-sm whitespace-nowrap sm:gap-1">
      {link && (
        <Link href={link.href} className="rounded-md px-1 py-1.5 text-neon-cyan sm:px-2 hover:text-glow-cyan">
          {link.label}
        </Link>
      )}
      <Link href="/wishlist" className="hidden rounded-md px-2 py-1.5 text-muted-foreground hover:text-neon-cyan sm:inline">
        Wishlist
      </Link>
      <Link href="/orders" className="hidden rounded-md px-2 py-1.5 text-muted-foreground hover:text-neon-cyan sm:inline">
        Orders
      </Link>
      <Link href="/bookings" className="hidden rounded-md px-2 py-1.5 text-muted-foreground hover:text-neon-cyan sm:inline">
        Bookings
      </Link>
      <form action={signOutAction}>
        <button type="submit" className="rounded-md px-1 sm:px-2 py-1.5 text-muted-foreground hover:text-neon-cyan">
          Sign out
        </button>
      </form>
    </div>
  );
}
