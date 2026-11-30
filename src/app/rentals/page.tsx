import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RentalGrid } from "@/components/rentals/rental-card";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseRentalFilters, rentalPageCount, rentalsHref } from "@/lib/rentals/rules";
import { listRentals, requestNow } from "@/lib/storefront/queries";

export const metadata: Metadata = {
  title: "Party gear rentals",
  description: "Rent lights, sound and party gear from shops across Sri Lanka on acyncravers.lk.",
  alternates: { canonical: "/rentals" },
};

/** Public rental listing: ACTIVE rentals of public shops, searchable, 24 per page. */
export default function RentalsPage({ searchParams }: PageProps<"/rentals">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Rentals</h1>
      <p className="mt-2 text-muted-foreground">Lights, sound and party gear, rented by the day from our shops.</p>
      <Suspense fallback={<ListingSkeleton />}>
        <RentalResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function RentalResults({ searchParams }: Pick<PageProps<"/rentals">, "searchParams">) {
  const filters = parseRentalFilters(await searchParams);
  const { total, rentals } = await listRentals(filters, await requestNow());
  const pages = rentalPageCount(total);
  const current = Math.min(filters.page, pages);
  const link = "rounded-lg border border-border px-3 py-1.5 text-sm hover:border-neon-cyan hover:text-neon-cyan";

  return (
    <>
      <form action="/rentals" method="get" role="search" className="mt-8 flex max-w-xl gap-2">
        <Input name="q" type="search" defaultValue={filters.q} placeholder="Search rentals — lights, speakers…" maxLength={100} aria-label="Search rentals" />
        <button type="submit" className={buttonVariants({ className: "shadow-glow-pink" })}>
          Search
        </button>
      </form>
      <p className="mt-6 mb-4 text-sm text-muted-foreground" role="status">
        {total === 0 ? "No rentals found." : `${total} ${total === 1 ? "rental" : "rentals"}`}
        {pages > 1 && ` · page ${current} of ${pages}`}
      </p>
      {total === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">
          <p>{filters.q ? "Nothing matches your search." : "No rentals listed yet — check back soon."}</p>
          {filters.q && (
            <Link href="/rentals" className="mt-3 inline-block text-neon-cyan hover:underline">
              Clear search
            </Link>
          )}
        </div>
      ) : (
        <RentalGrid rentals={rentals} />
      )}
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
          {current > 1 && (
            <Link href={rentalsHref(filters, current - 1)} className={link} rel="prev">
              ← Previous
            </Link>
          )}
          <span className="text-sm text-muted-foreground">
            {current} / {pages}
          </span>
          {current < pages && (
            <Link href={rentalsHref(filters, current + 1)} className={link} rel="next">
              Next →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
