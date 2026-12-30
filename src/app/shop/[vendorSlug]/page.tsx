import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Store } from "lucide-react";
import { RentalGrid } from "@/components/rentals/rental-card";
import { StarRating } from "@/components/reviews/star-rating";
import { DemoBadge, DemoNotice } from "@/components/storefront/demo-notice";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { ProductBrowser } from "@/components/storefront/product-browser";
import { ContactButtons } from "@/components/vendors/contact-buttons";
import { metaDescription } from "@/lib/storefront/catalog";
import { formatRating, reviewCountLabel } from "@/lib/reviews/rules";
import { getShopRentals, getVendorRating, getVisibleVendor, requestNow } from "@/lib/storefront/queries";
import { publicContactPhone } from "@/lib/vendors/contact";

export async function generateMetadata({ params }: PageProps<"/shop/[vendorSlug]">): Promise<Metadata> {
  const { vendorSlug } = await params;
  const vendor = await getVisibleVendor(vendorSlug);
  if (!vendor) return { title: "Shop not found", robots: { index: false } };
  return {
    title: vendor.shopName,
    description: metaDescription(vendor.description, `Shop ${vendor.shopName} on acyncravers.lk.`),
    alternates: { canonical: `/shop/${vendor.slug}` },
    ...(vendor.isDemo && { robots: { index: false } }),
  };
}

/** A vendor's public shop: only shown while the vendor is approved with a live subscription (or is a demo shop). */
export default function VendorShopPage({ params, searchParams }: PageProps<"/shop/[vendorSlug]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<ListingSkeleton />}>
        <VendorShop params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function VendorShop({ params, searchParams }: PageProps<"/shop/[vendorSlug]">) {
  const { vendorSlug } = await params;
  const vendor = await getVisibleVendor(vendorSlug);
  if (!vendor) notFound();
  const [rating, rentals] = await Promise.all([getVendorRating(vendor.id), getShopRentals(vendor.id, await requestNow())]);

  const phone = publicContactPhone(vendor);

  return (
    <>
      <Link href="/shop" className="text-sm text-neon-cyan hover:underline">
        ← All products
      </Link>
      <header className="mt-4 flex items-start gap-4 rounded-xl border border-border bg-card p-6">
        <Store className="size-10 shrink-0 text-neon-pink" aria-hidden />
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold tracking-tight break-words md:text-3xl">
            {vendor.shopName}
            {vendor.isDemo && <DemoBadge className="ml-3 align-middle" />}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            {rating.average !== null ? (
              <>
                <StarRating value={rating.average} />
                <span>
                  <span className="font-medium text-foreground">{formatRating(rating.average)}</span> shop rating ·{" "}
                  {reviewCountLabel(rating.count)}
                </span>
              </>
            ) : (
              "No reviews yet"
            )}
          </p>
          {vendor.description && (
            <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{vendor.description}</p>
          )}
          {phone && (
            <div className="mt-4">
              <ContactButtons phone={phone} name={vendor.shopName} message={`Hi ${vendor.shopName}, I found your shop on acyncravers.lk. `} />
            </div>
          )}
        </div>
      </header>
      {vendor.isDemo && (
        <div className="mt-4">
          <DemoNotice kind="shop" />
        </div>
      )}
      {rentals.length > 0 && (
        <section aria-labelledby="shop-rentals" className="mt-8">
          <h2 id="shop-rentals" className="mb-4 font-heading text-xl font-semibold">
            Rentals from this shop
          </h2>
          <RentalGrid rentals={rentals} />
        </section>
      )}
      <ProductBrowser basePath={`/shop/${vendor.slug}`} searchParams={searchParams} fixed={{ vendor: vendor.slug }} />
    </>
  );
}
