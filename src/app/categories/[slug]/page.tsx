import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { ProductBrowser } from "@/components/storefront/product-browser";
import { getCategory } from "@/lib/storefront/queries";

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.name,
    description: `Shop ${category.name.toLowerCase()} for raves and parties from Sri Lankan vendors on acyncravers.lk.`,
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<ListingSkeleton />}>
        <Category params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Category({ params, searchParams }: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link href="/shop" className="hover:text-neon-cyan">
          Shop
        </Link>
        {category.parent && (
          <>
            {" / "}
            <Link href={`/categories/${category.parent.slug}`} className="hover:text-neon-cyan">
              {category.parent.name}
            </Link>
          </>
        )}
      </nav>
      <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight md:text-4xl">{category.name}</h1>
      <ProductBrowser basePath={`/categories/${category.slug}`} searchParams={searchParams} fixed={{ category: category.slug }} />
    </>
  );
}
