import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KindBadge } from "@/components/lost-found/kind-badge";
import { PostControls, ProofForm } from "@/components/lost-found/post-actions";
import { CategoryArt } from "@/components/lost-found/post-card";
import { ReplyCard } from "@/components/lost-found/reply-card";
import { ReplyForm } from "@/components/lost-found/reply-form";
import { buttonVariants } from "@/components/ui/button";
import { signInPath } from "@/lib/auth/roles";
import { getPostForViewer, publicPostTitle, type PostForViewer } from "@/lib/lost-found/queries";
import { CATEGORY_LABEL, formatDay, POST_STATUS_LABEL } from "@/lib/lost-found/rules";
import { getCloudinaryConfig } from "@/lib/uploads/cloudinary";

type Props = PageProps<"/lost-found/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await publicPostTitle((await params).id)) ?? "Lost & Found", robots: { index: false } };
}

/** One post: public details, the poster's private replies and controls, or a visitor's own reply. */
export default function LostFoundPostPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Link href="/lost-found" className="text-sm text-neon-cyan hover:underline">
        ← Lost &amp; Found
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Post params={params} />
      </Suspense>
    </div>
  );
}

async function Post({ params }: Pick<Props, "params">) {
  const post = await getPostForViewer((await params).id);
  if (!post) notFound();
  const facts = [
    ["Item", CATEGORY_LABEL[post.category]],
    ["Event", post.eventSlug ? <Link key="event" href={`/events/${post.eventSlug}`} className="text-neon-cyan hover:underline">{post.eventName}</Link> : post.eventName],
    ["Date", formatDay(post.happenedOn)],
    ...(post.spot ? [["Where", post.spot]] : []),
    ["Posted by", post.posterName],
  ] as const;

  return (
    <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted">
        {post.photoUrl ? (
          <Image src={post.photoUrl} alt={`Photo of ${post.title}`} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-contain" />
        ) : (
          <CategoryArt category={post.category} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <KindBadge kind={post.kind} />
            {post.status !== "OPEN" && <span className="text-sm text-muted-foreground">{POST_STATUS_LABEL[post.status]}</span>}
          </div>
          <h1 className="mt-3 font-heading text-2xl font-bold tracking-tight break-words md:text-3xl">{post.title}</h1>
          <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line">{post.description}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-border bg-card p-4 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {post.hiddenReason && (
          <p role="note" className="rounded-xl border border-destructive p-4 text-sm">
            An admin hid this post, so nobody else can see it. Reason: {post.hiddenReason}
          </p>
        )}
        {post.isPoster ? <PosterPanel post={post} /> : <VisitorPanel post={post} />}
      </div>
    </div>
  );
}

function PosterPanel({ post }: { post: PostForViewer }) {
  return (
    <>
      {post.proofDetail && (
        <section className="rounded-xl border border-neon-cyan/50 p-4 text-sm">
          <h2 className="font-heading text-base font-semibold">Your private detail</h2>
          <p className="mt-1 break-words">{post.proofDetail}</p>
          <p className="mt-1 text-xs text-muted-foreground">Only you see this, until you say a find is yours.</p>
          {post.status === "OPEN" && post.replies.length === 0 && (
            <div className="mt-2">
              <ProofForm key={post.proofDetail} postId={post.id} proofDetail={post.proofDetail} />
            </div>
          )}
        </section>
      )}
      <section className="space-y-4" aria-labelledby="replies-heading">
        <h2 id="replies-heading" className="font-heading text-lg font-semibold">
          Replies
        </h2>
        {post.replies.length === 0 ? (
          <p className="text-sm text-muted-foreground">No replies yet. Share this page with people who were there.</p>
        ) : (
          post.replies.map((r) => <ReplyCard key={r.id} reply={r} kind={post.kind} postStatus={post.status} />)
        )}
      </section>
      <PostControls postId={post.id} status={post.status} />
    </>
  );
}

function VisitorPanel({ post }: { post: PostForViewer }) {
  const mine = post.replies[0];
  if (mine) return <ReplyCard reply={mine} kind={post.kind} postStatus={post.status} />;
  if (post.status !== "OPEN") return <p className="text-sm text-muted-foreground">This post is matched with someone, so it isn&apos;t taking replies right now.</p>;
  const lost = post.kind === "LOST";
  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="reply-heading">
      <h2 id="reply-heading" className="font-heading text-lg font-semibold">
        {lost ? "Did you find it?" : "Is it yours?"}
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        {lost ? "Tell the owner. Only they will see your reply." : "Prove it to the finder. Only they will see your reply."}
      </p>
      {post.signedIn ? (
        <ReplyForm postId={post.id} kind={post.kind} canUpload={getCloudinaryConfig() !== null} />
      ) : (
        <Link href={signInPath(`/lost-found/${post.id}`)} className={buttonVariants({ size: "lg", className: "px-4 shadow-glow-pink" })}>
          Sign in to reply
        </Link>
      )}
    </section>
  );
}
