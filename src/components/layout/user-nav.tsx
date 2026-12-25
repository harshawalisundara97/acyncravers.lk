import Link from "next/link";
import { connection } from "next/server";
import { auth } from "@/auth";
import { signOutAction } from "@/lib/auth/actions";
import { accountNav, type NavLink } from "./nav-links";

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

const guestLinks: NavLink[] = [{ href: "/orders", label: "Track your order" }];

/** Account links for the phone menu, where the header has no room for them. Reads the session: render inside <Suspense>. */
export async function AccountMenuLinks() {
  await connection();
  const session = await auth();
  return (session?.user ? accountNav : guestLinks).map((item, i) => (
    <li key={item.href} className={`sm:hidden ${i === 0 ? "mt-2 border-t border-border pt-2" : ""}`}>
      <Link href={item.href} className="block rounded-md px-3 py-2 hover:bg-muted hover:text-neon-cyan">
        {item.label}
      </Link>
    </li>
  ));
}
