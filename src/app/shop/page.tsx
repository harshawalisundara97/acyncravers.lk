import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductBrowser } from "@/components/storefront/product-browser";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";

export const metadata: Metadata = {
  title: "Shop",
  description: "Search EDM party and event essentials from Sri Lankan vendors — filter by category, shop and price.",
  alternates: { canonical: "/shop" },
};

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Shop</h1>
      <p className="mt-2 text-muted-foreground">Party and event essentials from local vendors.</p>
      <Suspense fallback={<ListingSkeleton />}>
        <ProductBrowser basePath="/shop" searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
