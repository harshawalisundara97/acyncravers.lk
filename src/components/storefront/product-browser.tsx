import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SORTS,
  centsToLkrParam,
  pageCount,
  parseStorefrontFilters,
  storefrontHref,
  type StorefrontFilters,
} from "@/lib/storefront/catalog";
import { getFilterOptions, listProducts, requestNow } from "@/lib/storefront/queries";
import { ProductGrid } from "./product-card";

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

type Fixed = { category?: string; vendor?: string };

/**
 * Filterable, paginated product listing shared by /shop, category pages and shop pages.
 * `fixed` pins a filter from the URL path (e.g. the category page), hiding its control.
 * Filters submit as a plain GET form, so they work without JavaScript.
 */
export async function ProductBrowser({
  basePath,
  searchParams,
  fixed = {},
}: {
  basePath: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  fixed?: Fixed;
}) {
  const parsed = parseStorefrontFilters(await searchParams);
  // Path-pinned filters override the query string and stay out of generated links.
  const linkFilters: StorefrontFilters = {
    ...parsed,
    ...(fixed.category && { category: undefined }),
    ...(fixed.vendor && { vendor: undefined }),
  };
  const filters: StorefrontFilters = { ...parsed, ...fixed };
  const now = await requestNow();
  const [{ total, products }, options] = await Promise.all([listProducts(filters, now), getFilterOptions(now)]);
  const pages = pageCount(total);
  const active =
    Boolean(linkFilters.q || linkFilters.category || linkFilters.vendor) ||
    linkFilters.minCents !== undefined ||
    linkFilters.maxCents !== undefined;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[15rem_1fr]">
      <details open={active || undefined} className="group rounded-xl border border-border bg-card p-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4 text-neon-cyan" /> Search &amp; filters
        </summary>
        <FilterForm idPrefix="m" basePath={basePath} filters={linkFilters} fixed={fixed} options={options} />
      </details>
      <aside className="hidden lg:block" aria-label="Filters">
        <FilterForm idPrefix="d" basePath={basePath} filters={linkFilters} fixed={fixed} options={options} />
      </aside>

      <section aria-labelledby="products-heading" className="min-w-0">
        <h2 id="products-heading" className="sr-only">
          Products
        </h2>
        <p className="mb-4 text-sm text-muted-foreground" role="status">
          {total === 0 ? "No products found." : `${total} ${total === 1 ? "product" : "products"}`}
          {pages > 1 && ` · page ${Math.min(filters.page, pages)} of ${pages}`}
        </p>
        {total === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">
            <p>Nothing matches yet.</p>
            {active && (
              <Link href={basePath} className="mt-3 inline-block text-neon-cyan hover:underline">
                Clear filters
              </Link>
            )}
          </div>
        ) : (
          <ProductGrid products={products} />
        )}
        {pages > 1 && <Pagination basePath={basePath} filters={linkFilters} pages={pages} />}
      </section>
    </div>
  );
}

function FilterForm({
  idPrefix,
  basePath,
  filters,
  fixed,
  options,
}: {
  idPrefix: string;
  basePath: string;
  filters: StorefrontFilters;
  fixed: Fixed;
  options: Awaited<ReturnType<typeof getFilterOptions>>;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <form action={basePath} method="get" className="mt-4 flex flex-col gap-4 lg:mt-0">
      <div className="grid gap-1.5">
        <Label htmlFor={id("q")}>Search</Label>
        <Input id={id("q")} name="q" type="search" defaultValue={filters.q} placeholder="Glow sticks, LED…" maxLength={100} />
      </div>
      {!fixed.category && (
        <div className="grid gap-1.5">
          <Label htmlFor={id("category")}>Category</Label>
          <select id={id("category")} name="category" defaultValue={filters.category ?? ""} className={selectClass}>
            <option value="">All categories</option>
            {options.categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.parentId ? `— ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!fixed.vendor && (
        <div className="grid gap-1.5">
          <Label htmlFor={id("vendor")}>Shop</Label>
          <select id={id("vendor")} name="vendor" defaultValue={filters.vendor ?? ""} className={selectClass}>
            <option value="">All shops</option>
            {options.vendors.map((v) => (
              <option key={v.slug} value={v.slug}>
                {v.shopName}
              </option>
            ))}
          </select>
        </div>
      )}
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Price (LKR)</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input
            name="min"
            inputMode="decimal"
            aria-label="Minimum price (LKR)"
            placeholder="Min"
            defaultValue={filters.minCents === undefined ? undefined : centsToLkrParam(filters.minCents)}
          />
          <Input
            name="max"
            inputMode="decimal"
            aria-label="Maximum price (LKR)"
            placeholder="Max"
            defaultValue={filters.maxCents === undefined ? undefined : centsToLkrParam(filters.maxCents)}
          />
        </div>
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor={id("sort")}>Sort by</Label>
        <select id={id("sort")} name="sort" defaultValue={filters.sort} className={selectClass}>
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className={buttonVariants({ className: "flex-1 shadow-glow-pink" })}>
          Apply
        </button>
        <Link href={basePath} className="text-sm text-muted-foreground hover:text-neon-cyan">
          Clear
        </Link>
      </div>
    </form>
  );
}

function Pagination({ basePath, filters, pages }: { basePath: string; filters: StorefrontFilters; pages: number }) {
  const current = Math.min(filters.page, pages);
  const link = "rounded-lg border border-border px-3 py-1.5 text-sm hover:border-neon-cyan hover:text-neon-cyan";
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
      {current > 1 ? (
        <Link href={storefrontHref(basePath, filters, { page: current - 1 })} className={link} rel="prev">
          ← Previous
        </Link>
      ) : null}
      <span className="text-sm text-muted-foreground">
        {current} / {pages}
      </span>
      {current < pages ? (
        <Link href={storefrontHref(basePath, filters, { page: current + 1 })} className={link} rel="next">
          Next →
        </Link>
      ) : null}
    </nav>
  );
}
