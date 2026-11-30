import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingPanel } from "@/components/bookings/booking-panel";
import { ProductGallery } from "@/components/storefront/product-gallery";
import { metaDescription } from "@/lib/storefront/catalog";
import { getVisibleRental } from "@/lib/storefront/queries";
import { formatLkr } from "@/lib/subscriptions/rules";

type Props = PageProps<"/rentals/[vendorSlug]/[rentalSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vendorSlug, rentalSlug } = await params;
  const rental = await getVisibleRental(vendorSlug, rentalSlug);
  if (!rental) return { title: "Rental not found", robots: { index: false } };
  const description = metaDescription(rental.description, `Rent ${rental.name} from ${rental.vendor.shopName} on acyncravers.lk.`);
  const cover = rental.images[0];
  return {
    title: `${rental.name} (rental) — ${rental.vendor.shopName}`,
    description,
    alternates: { canonical: `/rentals/${rental.vendor.slug}/${rental.slug}` },
    openGraph: {
      title: rental.name,
      description,
      type: "website",
      ...(cover && { images: [{ url: cover.url, alt: cover.alt ?? rental.name }] }),
    },
  };
}

/** A public rental: only shown while ACTIVE and its shop is approved with a live subscription. */
export default function RentalPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<RentalSkeleton />}>
        <Rental params={params} />
      </Suspense>
    </div>
  );
}

async function Rental({ params }: Pick<Props, "params">) {
  const { vendorSlug, rentalSlug } = await params;
  const rental = await getVisibleRental(vendorSlug, rentalSlug);
  if (!rental) notFound();

  return (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-x-1 text-sm text-muted-foreground">
        <Link href="/rentals" className="hover:text-neon-cyan">
          Rentals
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/shop/${rental.vendor.slug}`} className="hover:text-neon-cyan">
          {rental.vendor.shopName}
        </Link>
      </nav>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <ProductGallery images={rental.images} name={rental.name} />
        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight break-words md:text-3xl">{rental.name}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Rented by{" "}
              <Link href={`/shop/${rental.vendor.slug}`} className="text-neon-cyan hover:underline">
                {rental.vendor.shopName}
              </Link>
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Per day</dt>
              <dd className="font-heading text-base font-semibold text-neon-lime sm:text-lg">{formatLkr(rental.dailyPriceCents)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Deposit</dt>
              <dd className="font-heading text-base font-semibold sm:text-lg">{rental.depositCents > 0 ? formatLkr(rental.depositCents) : "None"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Available</dt>
              <dd className="font-heading text-base font-semibold sm:text-lg">{rental.quantity}</dd>
            </div>
          </dl>
          <Suspense fallback={<div className="h-40 animate-pulse rounded-xl border border-border bg-card" aria-label="Loading booking form" />}>
            <BookingPanel
              rental={{ id: rental.id, dailyPriceCents: rental.dailyPriceCents, quantity: rental.quantity }}
              href={`/rentals/${rental.vendor.slug}/${rental.slug}`}
            />
          </Suspense>
          {rental.description && (
            <section aria-labelledby="description-heading" className="border-t border-border pt-6">
              <h2 id="description-heading" className="font-heading text-lg font-semibold">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{rental.description}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function RentalSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-12" aria-busy="true" aria-label="Loading rental">
      <div className="aspect-square animate-pulse rounded-xl border border-border bg-card" />
      <div className="flex flex-col gap-4">
        <div className="h-8 w-3/4 animate-pulse rounded bg-card" />
        <div className="h-6 w-1/3 animate-pulse rounded bg-card" />
      </div>
    </div>
  );
}
