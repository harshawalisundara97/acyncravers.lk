import Link from "next/link";
import { Suspense } from "react";
import { Menu } from "lucide-react";
import { CartLink } from "@/components/cart/cart-link";
import { MobileMenu } from "./mobile-menu";
import { mainNav } from "./nav-links";
import { AccountMenuLinks, UserNav } from "./user-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-1 px-4 sm:gap-4">
        <Link
          href="/"
          className="font-heading text-[15px] font-bold sm:text-lg tracking-tight text-neon-pink text-glow-pink"
        >
          acyncravers<span className="text-neon-cyan">.lk</span>
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-6 text-sm text-muted-foreground">
            {mainNav.map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="transition-colors hover:text-neon-cyan">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center sm:gap-2">
          <Suspense fallback={<span className="w-14" aria-hidden />}>
            <UserNav />
          </Suspense>
          <CartLink />

          <MobileMenu>
            <summary
              aria-label="Open menu"
              className="list-none rounded-md p-2 text-muted-foreground hover:text-neon-cyan [&::-webkit-details-marker]:hidden"
            >
              <Menu className="size-5" />
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 mt-2 w-48 rounded-lg border border-border bg-popover p-2 shadow-glow-pink"
            >
              <ul className="flex flex-col text-sm">
                {mainNav.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="block rounded-md px-3 py-2 hover:bg-muted hover:text-neon-cyan"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
                <Suspense fallback={null}>
                  <AccountMenuLinks />
                </Suspense>
              </ul>
            </nav>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
