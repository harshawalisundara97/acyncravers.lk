import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductReviews } from "@/components/reviews/product-reviews";
import { StarRating } from "@/components/reviews/star-rating";
import { ProductGallery } from "@/components/storefront/product-gallery";
import { VariantPicker } from "@/components/storefront/variant-picker";
import { SaveToWishlist } from "@/components/wishlist/save-to-wishlist";
import { metaDescription, priceRange } from "@/lib/storefront/catalog";
import { formatRating, reviewCountLabel, type RatingSummary } from "@/lib/reviews/rules";
import { getProductRating, getVisibleProduct, type ProductPageData } from "@/lib/storefront/queries";

type Props = PageProps<"/shop/[vendorSlug]/[productSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vendorSlug, productSlug } = await params;
  const product = await getVisibleProduct(vendorSlug, productSlug);
  if (!product) return { title: "Product not found", robots: { index: false } };
  const description = metaDescription(product.description, `${product.name} from ${product.vendor.shopName} on acyncravers.lk.`);
  const cover = product.images[0];
  return {
    title: `${product.name} — ${product.vendor.shopName}`,
    description,
    alternates: { canonical: `/shop/${product.vendor.slug}/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      ...(cover && { images: [{ url: cover.url, alt: cover.alt ?? product.name }] }),
    },
  };
}

export default function ProductPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<ProductSkeleton />}>
        <Product params={params} />
      </Suspense>
    </div>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const { vendorSlug, productSlug } = await params;
  const product = await getVisibleProduct(vendorSlug, productSlug);
  if (!product) notFound();
  const shopHref = `/shop/${product.vendor.slug}`;
  const productPath = `${shopHref}/${product.slug}`;
  const rating = await getProductRating(product.id);

  return (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-x-1 text-sm text-muted-foreground">
        <Link href="/shop" className="hover:text-neon-cyan">
          Shop
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/categories/${product.category.slug}`} className="hover:text-neon-cyan">
          {product.category.name}
        </Link>
      </nav>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <ProductGallery images={product.images} name={product.name} />
        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight break-words md:text-3xl">{product.name}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sold by{" "}
              <Link href={shopHref} className="text-neon-cyan hover:underline">
                {product.vendor.shopName}
              </Link>
            </p>
            {rating.average !== null && (
              <a href="#reviews-heading" className="mt-2 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <StarRating value={rating.average} />
                <span>
                  {formatRating(rating.average)} · {reviewCountLabel(rating.count)}
                </span>
              </a>
            )}
          </div>
          <VariantPicker basePriceCents={product.priceCents} variants={product.variants} />
          <Suspense fallback={<div className="h-8 w-44 animate-pulse rounded-md bg-card" aria-hidden />}>
            <SaveToWishlist productId={product.id} productPath={productPath} />
          </Suspense>
          {product.description && (
            <section aria-labelledby="description-heading" className="border-t border-border pt-6">
              <h2 id="description-heading" className="font-heading text-lg font-semibold">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{product.description}</p>
            </section>
          )}
        </div>
      </div>
      <Suspense fallback={<div className="mt-12 h-40 animate-pulse rounded-xl border border-border bg-card" aria-label="Loading reviews" />}>
        <ProductReviews productId={product.id} productPath={productPath} />
      </Suspense>
      <ProductJsonLd product={product} rating={rating} />
    </>
  );
}

/** schema.org Product data for search engines. */
function ProductJsonLd({ product, rating }: { product: ProductPageData; rating: RatingSummary }) {
  const { min, max } = priceRange(product.priceCents, product.variants);
  const inStock = product.variants.some((v) => v.stock > 0);
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(product.description && { description: product.description }),
    ...(product.images.length > 0 && { image: product.images.map((i) => i.url) }),
    brand: { "@type": "Brand", name: product.vendor.shopName },
    ...(rating.average !== null && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: rating.average, reviewCount: rating.count, bestRating: 5, worstRating: 1 },
    }),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "LKR",
      lowPrice: (min / 100).toFixed(2),
      highPrice: (max / 100).toFixed(2),
      offerCount: product.variants.length,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  // Escape "<" so product text can't close the script tag.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

function ProductSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-12" aria-busy="true" aria-label="Loading product">
      <div className="aspect-square animate-pulse rounded-xl border border-border bg-card" />
      <div className="flex flex-col gap-4">
        <div className="h-8 w-3/4 animate-pulse rounded bg-card" />
        <div className="h-6 w-1/3 animate-pulse rounded bg-card" />
      </div>
    </div>
  );
}
