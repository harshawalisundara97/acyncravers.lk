import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArchiveButton } from "@/components/products/archive-button";
import { FeatureButton } from "@/components/products/feature-button";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { featuredAllowance, limitError, productFeatureError } from "@/lib/products/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { getFeaturedSlots, getProductAllowance } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Products" };

/** Vendor's own products with plan allowance, edit and archive/restore. */
export default function VendorProductsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Products</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <ProductList />
      </Suspense>
    </div>
  );
}

const statusTone = { DRAFT: "text-muted-foreground", ACTIVE: "text-primary", ARCHIVED: "text-destructive" } as const;

async function ProductList() {
  const user = await requireRole(["VENDOR"], "/vendor/products");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (!vendor || vendor.status !== "APPROVED") {
    return <p className="mt-8 text-muted-foreground">Your vendor account is not approved, so you can&apos;t manage products.</p>;
  }

  const now = new Date();
  const [allowance, slots, products] = await Promise.all([
    getProductAllowance(vendor.id, now),
    getFeaturedSlots(vendor.id, now),
    db.product.findMany({
      where: { vendorId: vendor.id },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: {
        category: { select: { name: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
        variants: { select: { stock: true } },
      },
    }),
  ]);
  const blocked = limitError(allowance);
  const featured = featuredAllowance(slots, products.filter((p) => p.isFeatured).length);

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
          <Link href="/vendor/products/new" className={buttonVariants({ className: "shadow-glow-pink" })}>
            Add product
          </Link>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-border bg-card p-6" aria-labelledby="featured-slots">
        <p id="featured-slots" className="font-heading font-semibold">
          {featured.used} of {featured.max} featured slots used
        </p>
        <p className="text-sm text-muted-foreground">
          {featured.max === 0
            ? "Your current plan has no featured slots. Upgrade your plan to show products in the home page Featured row."
            : featured.remaining === 0
              ? "All your featured slots are in use. Unfeature a product to feature another, or upgrade your plan."
              : "Featured products appear in the Featured row on the home page. Only active products can be featured."}
        </p>
        {featured.over > 0 && (
          <p className="mt-2 text-sm text-destructive" role="status">
            {featured.max === 0
              ? "None of your featured products are shown right now."
              : `Only your ${featured.max} earliest featured ${featured.max === 1 ? "product is" : "products are"} shown.`}{" "}
            Unfeature {featured.over} to match your plan.
          </p>
        )}
      </section>

      {products.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No products yet.</p>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
          {products.map((p) => {
            const stock = p.variants.reduce((sum, v) => sum + v.stock, 0);
            return (
              <li key={p.id} className="flex items-center gap-4 p-4">
                {p.images[0] ? (
                  <Image src={p.images[0].url} alt="" width={64} height={64} className="size-16 shrink-0 rounded-md border border-border object-cover" />
                ) : (
                  <div className="size-16 shrink-0 rounded-md border border-dashed border-border" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <Link href={`/vendor/products/${p.id}`} className="block truncate font-medium hover:text-neon-cyan">
                    {p.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatLkr(p.priceCents)} · {p.category.name} · {stock} in stock · {p.variants.length}{" "}
                    {p.variants.length === 1 ? "variant" : "variants"}
                  </p>
                  <p className={`text-xs font-medium ${statusTone[p.status]}`}>
                    {p.status}
                    {p.isFeatured && <span className="ml-2 text-neon-cyan">★ Featured</span>}
                  </p>
                  {p.hiddenAt && (
                    <p className="text-xs text-destructive">
                      Hidden from the shop by the admin team{p.hiddenReason ? `: ${p.hiddenReason}` : "."}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {p.isFeatured ? (
                    <FeatureButton id={p.id} featured />
                  ) : (
                    p.status !== "ARCHIVED" &&
                    (productFeatureError(p) === null && featured.remaining > 0 ? (
                      <FeatureButton id={p.id} featured={false} />
                    ) : p.status === "DRAFT" && featured.max > 0 ? (
                      <p className="max-w-32 text-right text-xs text-muted-foreground">Activate to feature</p>
                    ) : null)
                  )}
                  <ArchiveButton id={p.id} archived={p.status === "ARCHIVED"} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
