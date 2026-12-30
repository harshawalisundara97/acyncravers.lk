import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductForm } from "@/components/products/product-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Edit product" };

const toLkr = (cents: number) => (cents / 100).toFixed(2);

export default function EditProductPage({ params }: PageProps<"/vendor/products/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <Link href="/vendor/products" className="text-sm text-neon-cyan hover:underline">
        ← Products
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Edit product</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditProduct params={params} />
      </Suspense>
    </div>
  );
}

async function EditProduct({ params }: { params: PageProps<"/vendor/products/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireRole(["VENDOR"], `/vendor/products/${id}`);
  // Ownership: only a product of the signed-in vendor's shop is found.
  const product = await db.product.findFirst({
    where: { id, vendor: { userId: user.id } },
    include: {
      variants: { orderBy: { createdAt: "asc" } },
      images: { orderBy: { sortOrder: "asc" }, select: { id: true, url: true } },
    },
  });
  if (!product) notFound();
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });

  return (
    <ProductForm
      // The browser first shows its earlier copy of this page: start again when the saved product or stock differs.
      key={[product.updatedAt.getTime(), ...product.variants.map((v) => `${v.id}:${v.stock}`)].join("|")}
      categories={categories}
      defaults={{
        id: product.id,
        name: product.name,
        description: product.description ?? "",
        categoryId: product.categoryId,
        price: toLkr(product.priceCents),
        status: product.status,
        variants: product.variants.map((v) => ({
          id: v.id,
          size: v.size ?? "",
          colour: v.colour ?? "",
          sku: v.sku ?? "",
          price: v.priceCents === null ? "" : toLkr(v.priceCents),
          stock: String(v.stock),
        })),
        images: product.images,
      }}
    />
  );
}
