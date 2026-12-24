import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { newPostHref } from "@/lib/lost-found/rules";

/** Homepage ad for Lost & Found. Static, so it stays in the prerendered shell. */
export function LostFoundBanner() {
  return (
    <section aria-labelledby="lost-found-heading" className="mx-auto max-w-6xl px-4 pt-12">
      <div className="flex flex-col gap-6 rounded-xl border border-neon-cyan/40 bg-card bg-rave-grid p-6 shadow-glow-cyan md:flex-row md:items-center md:justify-between md:p-8">
        <div className="max-w-xl">
          <p className="text-sm font-semibold tracking-wide text-neon-cyan">LOST &amp; FOUND</p>
          <h2 id="lost-found-heading" className="mt-1 font-heading text-2xl font-bold tracking-tight md:text-3xl">
            Lost something at the rave?
          </h2>
          <p className="mt-2 text-muted-foreground">Phone, sunnies, rave gear: post it, let the crowd help.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={newPostHref("LOST")} className={buttonVariants({ size: "lg", className: "px-4 shadow-glow-pink" })}>
            I lost something
          </Link>
          <Link href={newPostHref("FOUND")} className={buttonVariants({ size: "lg", variant: "outline", className: "px-4" })}>
            I found something
          </Link>
          <Link href="/lost-found" className="px-1 text-sm text-neon-cyan hover:underline">
            Browse →
          </Link>
        </div>
      </div>
    </section>
  );
}
