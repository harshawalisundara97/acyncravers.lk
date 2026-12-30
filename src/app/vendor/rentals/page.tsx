import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArchiveRentalButton } from "@/components/rentals/archive-rental-button";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { limitError } from "@/lib/products/rules";
import { rentalHref } from "@/lib/rentals/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { getProductAllowance } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Rentals" };

/** Vendor's own rentals with the shared listing allowance, edit and archive/restore. */
export default function VendorRentalsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Rentals</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <RentalList />
      </Suspense>
    </div>
  );
}

const statusTone = { DRAFT: "text-muted-foreground", ACTIVE: "text-primary", ARCHIVED: "text-destructive" } as const;

async function RentalList() {
  const user = await requireRole(["VENDOR"], "/vendor/rentals");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true, slug: true } });
  if (!vendor || vendor.status !== "APPROVED") {
    return <p className="mt-8 text-muted-foreground">Your shop is not active, so you can&apos;t manage rentals.</p>;
  }

  const [allowance, rentals] = await Promise.all([
    getProductAllowance(vendor.id, new Date()),
    db.rentalItem.findMany({
      where: { vendorId: vendor.id },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
    }),
  ]);
  const blocked = limitError(allowance);

  return (
    <>
      <section className="mt-8 flex flex-col gap-4 rounded-xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between" role="status">
        <div>
          <p className="font-heading font-semibold">
            {allowance.used} of {allowance.max} listings used
          </p>
          <p className="text-sm text-muted-foreground">
            {blocked ?? `${allowance.remaining} left on your plan. Products and rentals share this limit; archived ones don't count.`}
          </p>
        </div>
        {blocked ? (
          <Link href="/vendor/subscription" className={buttonVariants({ variant: "outline" })}>
            Manage plan
          </Link>
        ) : (
          <Link href="/vendor/rentals/new" className={buttonVariants({ className: "shadow-glow-pink" })}>
            Add rental
          </Link>
        )}
      </section>
      <p className="mt-4 text-sm text-muted-foreground">Booking requests from customers arrive in a later update; for now rentals are listed for customers to browse.</p>

      {rentals.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No rentals yet.</p>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
          {rentals.map((r) => (
            <li key={r.id} className="flex items-center gap-4 p-4">
              {r.images[0] ? (
                <Image src={r.images[0].url} alt="" width={64} height={64} className="size-16 shrink-0 rounded-md border border-border object-cover" />
              ) : (
                <div className="size-16 shrink-0 rounded-md border border-dashed border-border" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/vendor/rentals/${r.id}`} className="block truncate font-medium hover:text-neon-cyan">
                  {r.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {formatLkr(r.dailyPriceCents)} / day · deposit {r.depositCents > 0 ? formatLkr(r.depositCents) : "none"} · {r.quantity} available
                </p>
                <p className={`text-xs font-medium ${statusTone[r.status]}`}>
                  {r.status}
                  {r.status === "ACTIVE" && !r.hiddenAt && (
                    <Link href={rentalHref({ slug: r.slug, vendor: { slug: vendor.slug } })} className="ml-2 font-normal text-neon-cyan hover:underline">
                      View listing
                    </Link>
                  )}
                </p>
                {r.hiddenAt && (
                  <p className="text-xs break-words text-destructive">Hidden from customers by the admin team{r.hiddenReason ? `: ${r.hiddenReason}` : "."}</p>
                )}
              </div>
              <ArchiveRentalButton id={r.id} archived={r.status === "ARCHIVED"} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
