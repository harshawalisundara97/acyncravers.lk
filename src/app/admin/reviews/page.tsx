import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReviewModeration } from "@/components/admin/review-moderation";
import { StarRating } from "@/components/reviews/star-rating";
import type { Prisma } from "@/generated/prisma/client";
import { parseOption, parseSearch } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";

export const metadata: Metadata = { title: "Reviews" };

const PAGE_SIZE = 50;
const RATINGS = ["1", "2", "3", "4", "5"] as const;

export default function AdminReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Reviews</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Hidden reviews are not shown on the storefront and don&apos;t count towards product or shop ratings.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Reviews searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Reviews({ searchParams }: { searchParams: PageProps<"/admin/reviews">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/reviews");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const hiddenOnly = params.hidden === "1";
  const rating = parseOption(params.rating, RATINGS);
  const id = typeof params.id === "string" ? params.id : undefined;
  const page = parsePage(params.page);

  const where: Prisma.ReviewWhereInput = {
    ...(id ? { id } : {}),
    ...(hiddenOnly ? { hiddenAt: { not: null } } : {}),
    ...(rating ? { rating: Number(rating) } : {}),
    ...(q
      ? {
          OR: [
            { comment: { contains: q, mode: "insensitive" } },
            { product: { name: { contains: q, mode: "insensitive" } } },
            { vendor: { shopName: { contains: q, mode: "insensitive" } } },
            { customer: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [total, reviews] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        hiddenAt: true,
        hiddenReason: true,
        product: { select: { id: true, name: true, slug: true } },
        vendor: { select: { shopName: true, slug: true } },
        customer: { select: { name: true, email: true } },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) =>
    `/admin/reviews?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(hiddenOnly ? { hidden: "1" } : {}),
      ...(rating ? { rating } : {}),
      page: String(p),
    })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="q" className="sr-only">
          Search reviews
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Text, product, shop or reviewer email"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30"
        />
        <label htmlFor="rating" className="sr-only">
          Rating
        </label>
        <select
          id="rating"
          name="rating"
          defaultValue={rating ?? ""}
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
        >
          <option value="">Any rating</option>
          {RATINGS.map((r) => (
            <option key={r} value={r}>
              {r} {r === "1" ? "star" : "stars"}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="hidden" value="1" defaultChecked={hiddenOnly} /> Hidden only
        </label>
        <button type="submit" className="rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted">
          Filter
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {total} {total === 1 ? "review" : "reviews"}
      </p>
      {reviews.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No reviews match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {reviews.map((r) => (
            <li key={r.id} className="grid gap-3 p-4 md:grid-cols-[1fr_16rem]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StarRating value={r.rating} />
                  <Link href={`/admin/products?id=${r.product.id}`} className="truncate font-medium hover:text-neon-cyan">
                    {r.product.name}
                  </Link>
                </div>
                <p className="text-sm text-muted-foreground">
                  {r.vendor.shopName} · by {r.customer.name ?? "—"} ({r.customer.email ?? "no email"}) · {formatOrderDate(r.createdAt)}
                  {r.updatedAt.getTime() - r.createdAt.getTime() > 1000 && " · edited"}
                </p>
                {r.comment && <p className="mt-2 whitespace-pre-line text-sm break-words">{r.comment}</p>}
                {r.hiddenAt && (
                  <p className="mt-1 text-sm text-destructive">
                    Hidden {formatOrderDate(r.hiddenAt)}: {r.hiddenReason}
                  </p>
                )}
              </div>
              <ReviewModeration reviewId={r.id} hidden={Boolean(r.hiddenAt)} />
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
