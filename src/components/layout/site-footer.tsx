import Link from "next/link";
import { POLICIES } from "@/lib/policies/rules";
import { mainNav } from "./nav-links";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <p className="font-heading text-base font-bold text-neon-pink">acyncravers.lk</p>
          <p className="mt-2 text-sm text-muted-foreground">
            EDM party and event essentials from Sri Lankan vendors.
          </p>
        </div>
        <nav aria-label="Footer" className="flex max-w-xl flex-col gap-4">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {mainNav.map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="hover:text-neon-cyan">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/orders" className="hover:text-neon-cyan">
                Track order
              </Link>
            </li>
            <li>
              <Link href="/help" className="hover:text-neon-cyan">
                Help
              </Link>
            </li>
          </ul>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {POLICIES.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="hover:text-neon-cyan">
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground">
        © acyncravers.lk · Sri Lanka
      </p>
    </footer>
  );
}
