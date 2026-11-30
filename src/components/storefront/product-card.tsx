import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { priceRange } from "@/lib/storefront/catalog";
import { formatLkr } from "@/lib/subscriptions/rules";

export type ProductCardProduct = {
  id: string;
  name: string;
  slug: string;
  priceCents: number;
  vendor: { shopName: string; slug: string };
  images: { url: string; alt: string | null }[];
  variants: { priceCents: number | null; stock: number }[];
};

export function productHref(p: { slug: string; vendor: { slug: string } }): string {
  return `/shop/${p.vendor.slug}/${p.slug}`;
}

export function ProductCard({ product }: { product: ProductCardProduct }) {
  const { min, max } = priceRange(product.priceCents, product.variants);
  const inStock = product.variants.some((v) => v.stock > 0);
  const cover = product.images[0];

  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-glow-cyan">
      <div className="relative aspect-square bg-muted">
        {cover ? (
          <Image
            src={cover.url}
            alt={cover.alt ?? product.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground" aria-hidden>
            <ImageOff className="size-8" />
          </div>
        )}
        {!inStock && (
          <span className="absolute top-2 left-2 rounded-full bg-background/80 px-2 py-0.5 text-xs text-muted-foreground">
            Sold out
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-medium">
          <Link href={productHref(product)} className="after:absolute after:inset-0 group-hover:text-neon-cyan">
            {product.name}
          </Link>
        </h3>
        <p className="truncate text-xs text-muted-foreground">{product.vendor.shopName}</p>
        <p className="mt-auto pt-1 font-heading text-sm font-semibold text-neon-lime">
          {min === max ? formatLkr(min) : `From ${formatLkr(min)}`}
        </p>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductCardProduct[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id} className="flex">
          <div className="flex w-full">
            <ProductCard product={p} />
          </div>
        </li>
      ))}
    </ul>
  );
}
