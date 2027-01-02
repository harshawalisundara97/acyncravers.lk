import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LostFoundModeration } from "@/components/admin/lost-found-moderation";
import { KindBadge } from "@/components/lost-found/kind-badge";
import type { Prisma } from "@/generated/prisma/client";
import { parseSearch } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { CATEGORY_LABEL, formatDay, POST_STATUS_LABEL } from "@/lib/lost-found/rules";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";
import { matchEveryWord } from "@/lib/search";

export const metadata: Metadata = { title: "Lost & Found posts" };

const PAGE_SIZE = 50;

export default function AdminLostFoundPage({ searchParams }: PageProps<"/admin/lost-found">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Lost &amp; Found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Hidden posts are visible only to the person who posted them. Private replies, proof and phone numbers are not shown here.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Posts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Posts({ searchParams }: { searchParams: PageProps<"/admin/lost-found">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/lost-found");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const hiddenOnly = params.hidden === "1";
  const id = typeof params.id === "string" ? params.id : undefined;
  const page = parsePage(params.page);

  const where: Prisma.LostFoundPostWhereInput = {
    ...(id ? { id } : {}),
    ...(hiddenOnly ? { hiddenAt: { not: null } } : {}),
    ...(q
      ? {
          AND: matchEveryWord<Prisma.LostFoundPostWhereInput>(q, (contains) => [
            { title: contains },
            { description: contains },
            { eventName: contains },
            { user: { email: contains } },
          ]),
        }
      : {}),
  };
  const [total, posts] = await Promise.all([
    db.lostFoundPost.count({ where }),
    db.lostFoundPost.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      // Never select contactPhone or proofDetail: they are private to the people in a match.
      select: {
        id: true,
        kind: true,
        category: true,
        title: true,
        description: true,
        eventName: true,
        happenedOn: true,
        spot: true,
        photoUrl: true,
        status: true,
        createdAt: true,
        hiddenAt: true,
        hiddenReason: true,
        user: { select: { name: true, email: true } },
        _count: { select: { replies: true } },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) =>
    `/admin/lost-found?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(hiddenOnly ? { hidden: "1" } : {}),
      page: String(p),
    })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="q" className="sr-only">
          Search posts
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Item, event or poster email"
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
        {total} {total === 1 ? "post" : "posts"}
      </p>
      {posts.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No posts match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {posts.map((p) => (
            <li key={p.id} className="grid gap-3 p-4 md:grid-cols-[1fr_16rem]">
              <div className="flex min-w-0 gap-4">
                {p.photoUrl && (
                  <a href={p.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
                    <Image src={p.photoUrl} alt={`Photo of ${p.title}`} width={80} height={80} className="size-20 rounded-md border border-border object-cover" />
                  </a>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <KindBadge kind={p.kind} />
                    <span className="min-w-0 font-medium break-words">{p.title}</span>
                    <span className="text-sm text-muted-foreground">{POST_STATUS_LABEL[p.status]}</span>
                  </div>
                  <p className="mt-1 text-sm break-words text-muted-foreground">
                    {CATEGORY_LABEL[p.category]} · {p.eventName} · {formatDay(p.happenedOn)}
                    {p.spot && ` · ${p.spot}`}
                  </p>
                  <p className="text-sm break-words text-muted-foreground">
                    by {p.user.name ?? "—"} ({p.user.email ?? "no email"}) · {formatOrderDate(p.createdAt)} · {p._count.replies}{" "}
                    {p._count.replies === 1 ? "reply" : "replies"}
                  </p>
                  <p className="mt-2 text-sm break-words whitespace-pre-line">{p.description}</p>
                  {p.hiddenAt && (
                    <p className="mt-1 text-sm text-destructive">
                      Hidden {formatOrderDate(p.hiddenAt)}: {p.hiddenReason}
                    </p>
                  )}
                </div>
              </div>
              <LostFoundModeration postId={p.id} hidden={Boolean(p.hiddenAt)} />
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
