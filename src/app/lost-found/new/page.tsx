import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PostForm } from "@/components/lost-found/post-form";
import { requireUser } from "@/lib/auth/guards";
import { sriLankaToday, toDateInput } from "@/lib/bookings/rules";
import { pickableEvents } from "@/lib/lost-found/queries";
import { newPostHref, parseKind } from "@/lib/lost-found/rules";
import { requestNow } from "@/lib/storefront/queries";
import { getCloudinaryConfig } from "@/lib/uploads/cloudinary";

export const metadata: Metadata = { title: "Post a lost or found item", robots: { index: false } };

export default function NewLostFoundPage({ searchParams }: PageProps<"/lost-found/new">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Link href="/lost-found" className="text-sm text-neon-cyan hover:underline">
        ← Lost &amp; Found
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Post an item</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <NewPost searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPost({ searchParams }: Pick<PageProps<"/lost-found/new">, "searchParams">) {
  const kind = parseKind((await searchParams).kind) ?? "LOST";
  await requireUser(newPostHref(kind));
  const now = await requestNow();
  const events = await pickableEvents(now);
  return (
    <PostForm
      // Following a link to the other kind starts the form on that kind.
      key={kind}
      defaultKind={kind}
      events={events.map((e) => ({ id: e.id, title: e.title, day: toDateInput(sriLankaToday(e.startsAt)) }))}
      today={toDateInput(sriLankaToday(now))}
      canUpload={getCloudinaryConfig() !== null}
    />
  );
}
