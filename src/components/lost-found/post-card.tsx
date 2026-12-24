import Image from "next/image";
import Link from "next/link";
import { Backpack, Glasses, KeyRound, PackageSearch, Shirt, Smartphone, Sparkles, type LucideIcon } from "lucide-react";
import type { LostFoundCategory } from "@/generated/prisma/enums";
import type { PostCardData } from "@/lib/lost-found/queries";
import { CATEGORY_LABEL, formatDay } from "@/lib/lost-found/rules";
import { KindBadge } from "./kind-badge";

const CATEGORY_ICON: Record<LostFoundCategory, LucideIcon> = {
  PHONE: Smartphone,
  SUNGLASSES: Glasses,
  BAG_WALLET: Backpack,
  KEYS_ID: KeyRound,
  CLOTHING: Shirt,
  RAVE_GEAR: Sparkles,
  OTHER: PackageSearch,
};

/** Stands in for a missing photo. */
export function CategoryArt({ category, className }: { category: LostFoundCategory; className?: string }) {
  const Icon = CATEGORY_ICON[category];
  return (
    <div className={`flex size-full items-center justify-center ${className ?? ""}`} aria-hidden>
      <Icon className="size-12 text-muted-foreground" strokeWidth={1.25} />
    </div>
  );
}

function PostCard({ post }: { post: PostCardData }) {
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-glow-cyan">
      <div className="relative aspect-[4/3] bg-muted">
        {post.photoUrl ? (
          <Image src={post.photoUrl} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw" className="object-cover" />
        ) : (
          <CategoryArt category={post.category} />
        )}
        <KindBadge kind={post.kind} className="absolute top-3 left-3" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h2 className="font-heading text-base font-semibold break-words">
          <Link href={`/lost-found/${post.id}`} className="after:absolute after:inset-0 group-hover:text-neon-cyan">
            {post.title}
          </Link>
        </h2>
        <p className="text-sm break-words text-muted-foreground">{post.eventName}</p>
        <p className="mt-auto pt-2 text-xs text-muted-foreground">
          {CATEGORY_LABEL[post.category]} · {formatDay(post.happenedOn)}
        </p>
      </div>
    </article>
  );
}

export function PostGrid({ posts }: { posts: PostCardData[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {posts.map((p) => (
        <li key={p.id} className="flex">
          <PostCard post={p} />
        </li>
      ))}
    </ul>
  );
}
