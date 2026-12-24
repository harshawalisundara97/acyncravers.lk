import "server-only";
import { cache } from "react";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { visibleEventWhere } from "@/lib/events/rules";
import {
  canViewPost,
  listedPostWhere,
  myTurnWhere,
  POST_PAGE_SIZE,
  postListWhere,
  publicName,
  replyView,
  whoseTurn,
  type PostFilters,
} from "./rules";
import { replyPhotoUrl } from "./server";

/** Public card fields only: never the phone number or the private proof detail. */
const cardSelect = {
  id: true,
  kind: true,
  category: true,
  title: true,
  eventName: true,
  happenedOn: true,
  spot: true,
  photoUrl: true,
  status: true,
} as const;

export async function listPosts(filters: PostFilters, now: Date) {
  const where = postListWhere(filters, now);
  const [total, posts] = await Promise.all([
    db.lostFoundPost.count({ where }),
    db.lostFoundPost.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (filters.page - 1) * POST_PAGE_SIZE,
      take: POST_PAGE_SIZE,
      select: cardSelect,
    }),
  ]);
  return { total, posts };
}
export type PostCardData = Awaited<ReturnType<typeof listPosts>>["posts"][number];

/** Event names that have posts on the list, for the event filter. */
export async function listedEventNames(now: Date): Promise<string[]> {
  const rows = await db.lostFoundPost.findMany({
    where: listedPostWhere(now),
    distinct: ["eventName"],
    orderBy: { eventName: "asc" },
    take: 100,
    select: { eventName: true },
  });
  return rows.map((r) => r.eventName);
}

/** Published events that have started, newest first, for the post form. */
export function pickableEvents(now: Date) {
  return db.event.findMany({
    where: { ...visibleEventWhere(), startsAt: { lte: now } },
    orderBy: [{ startsAt: "desc" }, { id: "asc" }],
    take: 50,
    select: { id: true, title: true, startsAt: true },
  });
}

const loadPost = cache((id: string) =>
  db.lostFoundPost.findUnique({
    where: { id },
    select: {
      ...cardSelect,
      userId: true,
      description: true,
      contactPhone: true,
      proofDetail: true,
      hiddenAt: true,
      hiddenReason: true,
      createdAt: true,
      user: { select: { name: true } },
      event: { select: { slug: true, status: true } },
    },
  }),
);

/** Title for the page metadata, only when anyone may open the post. */
export async function publicPostTitle(id: string): Promise<string | null> {
  const post = await loadPost(id);
  return post && canViewPost(post, null, false) ? post.title : null;
}

/**
 * A post as the current visitor may see it, or null. Private fields are filtered here: the proof goes
 * only to its owner, and each reply goes through `replyView`.
 */
export async function getPostForViewer(id: string) {
  const [post, viewer] = await Promise.all([loadPost(id), getCurrentUser()]);
  if (!post) return null;
  const viewerId = viewer?.id ?? null;
  const isPoster = viewerId === post.userId;
  const replies = viewerId
    ? await db.lostFoundReply.findMany({
        where: { postId: id, ...(isPoster ? {} : { userId: viewerId }) },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: { id: true, userId: true, status: true, message: true, contactPhone: true, photoRef: true, createdAt: true, user: { select: { name: true } } },
      })
    : [];
  if (!canViewPost(post, viewerId, replies.length > 0)) return null;
  return {
    id: post.id,
    kind: post.kind,
    category: post.category,
    title: post.title,
    description: post.description,
    eventName: post.eventName,
    eventSlug: post.event?.status === "PUBLISHED" ? post.event.slug : null,
    happenedOn: post.happenedOn,
    spot: post.spot,
    photoUrl: post.photoUrl,
    status: post.status,
    createdAt: post.createdAt,
    posterName: publicName(post.user.name),
    signedIn: viewerId !== null,
    isPoster,
    hiddenReason: isPoster && post.hiddenAt ? (post.hiddenReason ?? "No reason given.") : null,
    proofDetail: isPoster ? post.proofDetail : null,
    replies: replies.flatMap((r) => {
      const view = replyView(post, r, viewerId);
      return view ? [{ ...view, photoUrl: replyPhotoUrl(r.photoRef) }] : [];
    }),
  };
}
export type PostForViewer = NonNullable<Awaited<ReturnType<typeof getPostForViewer>>>;

/** How many replies wait for this person's answer. */
export function countMyTurn(userId: string): Promise<number> {
  return db.lostFoundReply.count({ where: myTurnWhere(userId) });
}

/** The person's own posts, those needing an answer first. */
export async function myPosts(userId: string) {
  const posts = await db.lostFoundPost.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 100,
    select: { ...cardSelect, hiddenAt: true, replies: { select: { status: true } } },
  });
  return posts
    .map(({ replies, hiddenAt, ...post }) => ({
      ...post,
      hidden: hiddenAt !== null,
      replyCount: replies.length,
      waiting: post.status === "OPEN" && !hiddenAt ? replies.filter((r) => whoseTurn(post.kind, r.status) === "poster").length : 0,
    }))
    .sort((a, b) => Number(b.waiting > 0) - Number(a.waiting > 0));
}

/** The person's replies to other people's posts, those needing an answer first. */
export async function myReplies(userId: string) {
  const replies = await db.lostFoundReply.findMany({
    where: { userId, post: { hiddenAt: null } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 100,
    select: { id: true, status: true, post: { select: cardSelect } },
  });
  return replies
    .map((r) => ({ ...r, myTurn: r.post.status === "OPEN" && whoseTurn(r.post.kind, r.status) === "replier" }))
    .sort((a, b) => Number(b.myTurn) - Number(a.myTurn));
}
