import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductModeration } from "@/components/admin/product-moderation";
import type { Prisma } from "@/generated/prisma/client";
import { parseSearch } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";
import { matchEveryWord } from "@/lib/search";
import { formatLkr } from "@/lib/subscriptions/rules";

export const metadata: Metadata = { title: "Products" };

const PAGE_SIZE = 50;

export default function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Products</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Hidden products are off the storefront and can&apos;t be ordered, whatever their status. The vendor sees the reason.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Products searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/products");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const hiddenOnly = params.hidden === "1";
  const id = typeof params.id === "string" ? params.id : undefined;
  const page = parsePage(params.page);

  const where: Prisma.ProductWhereInput = {
    ...(id ? { id } : {}),
    ...(hiddenOnly ? { hiddenAt: { not: null } } : {}),
    ...(q
      ? {
          AND: matchEveryWord<Prisma.ProductWhereInput>(q, (contains) => [
            { name: contains },
            { vendor: { shopName: contains } },
          ]),
        }
      : {}),
  };
  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        priceCents: true,
        hiddenAt: true,
        hiddenReason: true,
        vendor: { select: { id: true, shopName: true, slug: true } },
        category: { select: { name: true } },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) =>
    `/admin/products?${new URLSearchParams({ ...(q ? { q } : {}), ...(hiddenOnly ? { hidden: "1" } : {}), page: String(p) })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="q" className="sr-only">
          Search products or shops
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Product or shop name"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="hidden" value="1" defaultChecked={hiddenOnly} /> Hidden only
        </label>
        <button type="submit" className="rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted">
          Filter
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {total} {total === 1 ? "product" : "products"}
      </p>
      {products.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No products match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {products.map((p) => (
            <li key={p.id} className="grid gap-3 p-4 md:grid-cols-[1fr_16rem]">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {p.status === "ACTIVE" && !p.hiddenAt ? (
                    <Link href={`/shop/${p.vendor.slug}/${p.slug}`} className="hover:text-neon-cyan">
                      {p.name}
                    </Link>
                  ) : (
                    p.name
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  <Link href={`/admin/vendors/${p.vendor.id}`} className="hover:text-foreground">
                    {p.vendor.shopName}
                  </Link>{" "}
                  · {p.category.name} · {formatLkr(p.priceCents)} · {p.status}
                </p>
                {p.hiddenAt && (
                  <p className="text-sm text-destructive">
                    Hidden {formatOrderDate(p.hiddenAt)}: {p.hiddenReason}
                  </p>
                )}
              </div>
              <ProductModeration productId={p.id} hidden={Boolean(p.hiddenAt)} />
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
          {page > 1 && <Link href={link(page - 1)} className="text-neon-cyan hover:underline">← Previous</Link>}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={link(page + 1)} className="text-neon-cyan hover:underline">Next →</Link>}
        </nav>
      )}
    </>
  );
}
