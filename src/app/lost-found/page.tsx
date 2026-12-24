import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { selectClass } from "@/components/lost-found/field-class";
import { PostGrid } from "@/components/lost-found/post-card";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCurrentUser } from "@/lib/auth/guards";
import { countMyTurn, listedEventNames, listPosts } from "@/lib/lost-found/queries";
import { CATEGORIES, CATEGORY_LABEL, newPostHref, pageCount, parsePostFilters, postsHref, toParam } from "@/lib/lost-found/rules";
import { requestNow } from "@/lib/storefront/queries";

export const metadata: Metadata = {
  title: "Lost & Found",
  description: "Lost your phone, sunglasses or rave gear at a party in Sri Lanka? Post it, or help someone get theirs back.",
  alternates: { canonical: "/lost-found" },
};

/** Community lost and found posts from events: open ones from the last 90 days, newest first. */
export default function LostFoundPage({ searchParams }: PageProps<"/lost-found">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Lost &amp; Found</h1>
          <p className="mt-2 text-muted-foreground">Left something at the party, or picked something up? Post it here. Numbers stay private until there&apos;s a match.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={newPostHref("LOST")} className={buttonVariants({ size: "lg", className: "px-4 shadow-glow-pink" })}>
            I lost something
          </Link>
          <Link href={newPostHref("FOUND")} className={buttonVariants({ size: "lg", variant: "outline", className: "px-4" })}>
            I found something
          </Link>
        </div>
      </div>
      <Suspense fallback={null}>
        <MyTurn />
      </Suspense>
      <Suspense fallback={<ListingSkeleton />}>
        <Posts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Signed-in people: a way back to their posts, and how many replies need their answer. */
async function MyTurn() {
  const user = await getCurrentUser();
  if (!user) return null;
  const waiting = await countMyTurn(user.id);
  return (
    <p className={`mt-6 rounded-xl border p-4 text-sm ${waiting > 0 ? "border-neon-pink" : "border-border text-muted-foreground"}`}>
      {waiting > 0 && `${waiting} ${waiting === 1 ? "reply needs" : "replies need"} your answer. `}
      <Link href="/lost-found/mine" className="text-neon-cyan hover:underline">
        My posts and replies →
      </Link>
    </p>
  );
}

async function Posts({ searchParams }: Pick<PageProps<"/lost-found">, "searchParams">) {
  const filters = parsePostFilters(await searchParams);
  const now = await requestNow();
  const [{ total, posts }, eventNames] = await Promise.all([listPosts(filters, now), listedEventNames(now)]);
  const pages = pageCount(total);
  const current = Math.min(filters.page, pages);
  const filtered = Boolean(filters.kind || filters.category || filters.event || filters.q);
  const link = "rounded-lg border border-border px-3 py-1.5 text-sm hover:border-neon-cyan hover:text-neon-cyan";

  return (
    <>
      <form action="/lost-found" method="get" role="search" className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <Input name="q" type="search" defaultValue={filters.q} placeholder="Search items or events" maxLength={100} aria-label="Search lost and found" className="h-9 sm:col-span-2 lg:col-span-1" />
        <select name="kind" defaultValue={filters.kind ? toParam(filters.kind) : ""} aria-label="Lost or found" className={selectClass}>
          <option value="">Lost and found</option>
          <option value="lost">Lost</option>
          <option value="found">Found</option>
        </select>
        <select name="type" defaultValue={filters.category ? toParam(filters.category) : ""} aria-label="Item type" className={selectClass}>
          <option value="">Any item</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={toParam(c)}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <select name="event" defaultValue={filters.event ?? ""} aria-label="Event" className={selectClass}>
          <option value="">Any event</option>
          {eventNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonVariants({ size: "lg", className: "px-4" })}>
          Search
        </button>
      </form>
      <p className="mt-6 mb-4 text-sm text-muted-foreground" role="status">
        {total === 0 ? "No posts found." : `${total} ${total === 1 ? "post" : "posts"}`}
        {pages > 1 && ` · page ${current} of ${pages}`}
      </p>
      {total === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">
          <p>{filtered ? "Nothing matches these filters." : "Nothing here yet. Be the first to post."}</p>
          {filtered && (
            <Link href="/lost-found" className="mt-3 inline-block text-neon-cyan hover:underline">
              Clear filters
            </Link>
          )}
        </div>
      ) : (
        <PostGrid posts={posts} />
      )}
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
          {current > 1 && (
            <Link href={postsHref(filters, current - 1)} className={link} rel="prev">
              ← Previous
            </Link>
          )}
          <span className="text-sm text-muted-foreground">
            {current} / {pages}
          </span>
          {current < pages && (
            <Link href={postsHref(filters, current + 1)} className={link} rel="next">
              Next →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
