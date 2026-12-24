import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KindBadge } from "@/components/lost-found/kind-badge";
import { requireUser } from "@/lib/auth/guards";
import { myPosts, myReplies } from "@/lib/lost-found/queries";
import { formatDay, POST_STATUS_LABEL, replyStatusText } from "@/lib/lost-found/rules";

export const metadata: Metadata = { title: "My lost & found", robots: { index: false } };

export default function MyLostFoundPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/lost-found" className="text-sm text-neon-cyan hover:underline">
        ← Lost &amp; Found
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">My posts and replies</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Mine />
      </Suspense>
    </div>
  );
}

async function Mine() {
  const user = await requireUser("/lost-found/mine");
  const [posts, replies] = await Promise.all([myPosts(user.id), myReplies(user.id)]);
  return (
    <>
      <Section
        title="My posts"
        empty="You haven't posted anything yet."
        rows={posts.map((p) => ({
          key: p.id,
          post: p,
          note: p.hidden
            ? "Hidden by an admin"
            : p.waiting > 0
              ? `${p.waiting} ${p.waiting === 1 ? "reply needs" : "replies need"} your answer`
              : `${POST_STATUS_LABEL[p.status]} · ${p.replyCount} ${p.replyCount === 1 ? "reply" : "replies"}`,
          attention: p.waiting > 0,
        }))}
      />
      <Section
        title="My replies"
        empty="You haven't replied to a post yet."
        rows={replies.map((r) => ({
          key: r.id,
          post: r.post,
          note: replyStatusText(r.post.kind, { side: "replier", status: r.status, myTurn: r.myTurn }, r.post.status),
          attention: r.myTurn,
        }))}
      />
    </>
  );
}

type Row = { key: string; post: Pick<Awaited<ReturnType<typeof myPosts>>[number], "id" | "kind" | "title" | "eventName" | "happenedOn">; note: string; attention: boolean };

function Section({ title, empty, rows }: { title: string; empty: string; rows: Row[] }) {
  return (
    <section className="mt-10">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
          {rows.map(({ key, post, note, attention }) => (
            <li key={key}>
              <Link href={`/lost-found/${post.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 hover:bg-muted/40">
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <KindBadge kind={post.kind} />
                    <span className="truncate font-medium">{post.title}</span>
                  </span>
                  <span className="mt-1 block text-sm break-words text-muted-foreground">
                    {post.eventName} · {formatDay(post.happenedOn)}
                  </span>
                </span>
                <span className={`text-sm ${attention ? "font-medium text-neon-pink" : "text-muted-foreground"}`}>{note}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
