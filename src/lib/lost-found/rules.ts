import { matchEveryWord } from "@/lib/search";
import type { Prisma } from "@/generated/prisma/client";
import type { LostFoundCategory, LostFoundKind, LostFoundPostStatus, LostFoundReplyStatus } from "@/generated/prisma/enums";
import { addDays, sriLankaToday } from "@/lib/bookings/rules";
import { reviewerName } from "@/lib/reviews/rules";

/**
 * Lost & Found (T-39). One rule for both kinds of post: the owner proves the item is theirs, the
 * person holding it (the finder) confirms, and only then do both see each other's mobile number.
 * Lost post: poster = owner, replier = finder. Found post: poster = finder, replier = owner.
 */
export const KINDS = ["LOST", "FOUND"] as const satisfies LostFoundKind[];
export const CATEGORIES = ["PHONE", "SUNGLASSES", "BAG_WALLET", "KEYS_ID", "CLOTHING", "RAVE_GEAR", "OTHER"] as const satisfies LostFoundCategory[];
/** Replies still waiting for somebody's answer. */
export const WAITING_STATUSES = ["OWNER_CHECK", "FINDER_CHECK"] as const satisfies LostFoundReplyStatus[];
/** Posts that still count towards a person's limit. */
export const UNFINISHED_STATUSES = ["OPEN", "MATCHED"] as const satisfies LostFoundPostStatus[];

export const MAX_UNFINISHED_POSTS = 5;
export const MAX_WAITING_REPLIES = 10;
/** Posts leave the public list after this many days (their page still works). */
export const LISTED_DAYS = 90;
export const POST_PAGE_SIZE = 24;
const MAX_DAYS_BACK = 365;
const MAX_PAGE = 500;

export const KIND_LABEL: Record<LostFoundKind, string> = { LOST: "Lost", FOUND: "Found" };
export const CATEGORY_LABEL: Record<LostFoundCategory, string> = {
  PHONE: "Phone",
  SUNGLASSES: "Sunglasses",
  BAG_WALLET: "Bag or wallet",
  KEYS_ID: "Keys or ID",
  CLOTHING: "Clothing",
  RAVE_GEAR: "Rave gear",
  OTHER: "Something else",
};
export const POST_STATUS_LABEL: Record<LostFoundPostStatus, string> = {
  OPEN: "Open",
  MATCHED: "Matched",
  RETURNED: "Returned",
  CLOSED: "Closed",
};

/** A Sri Lankan mobile number typed in any common way (spaces, dashes, +94, 0094), not part of a longer number. */
const MOBILE = /(?<!\d)(?:(?:\+|00)?94|0)[\s().-]*7(?:[\s().-]*\d){8}(?!\d)/;
export function containsMobile(text: string): boolean {
  return MOBILE.test(text);
}

/** Public name: the first word of the account name. */
export function publicName(name: string | null | undefined): string {
  return name?.trim() ? reviewerName(name) : "Someone";
}

/** Why the lost/found date can't be used, or null. Dates are Sri Lanka calendar days. */
export function happenedProblem(date: Date, now: Date): string | null {
  const today = sriLankaToday(now);
  if (date > today) return "The date can't be in the future.";
  if (date < addDays(today, -MAX_DAYS_BACK)) return "Pick a date within the last year.";
  return null;
}

// ---------- Whose turn, and who sees what ----------

export type Side = "poster" | "replier";

/** A lost post's reply starts with the owner's check; a claim on a found post goes straight to the finder. */
export function firstReplyStatus(kind: LostFoundKind): "OWNER_CHECK" | "FINDER_CHECK" {
  return kind === "LOST" ? "OWNER_CHECK" : "FINDER_CHECK";
}

export function whoseTurn(kind: LostFoundKind, status: LostFoundReplyStatus): Side | null {
  if (status === "OWNER_CHECK") return kind === "LOST" ? "poster" : "replier";
  if (status === "FINDER_CHECK") return kind === "LOST" ? "replier" : "poster";
  return null;
}

type PostState = { userId: string; status: LostFoundPostStatus; hiddenAt: Date | null };

/** Hidden → its poster only. Open or matched → everyone. Returned or closed → the poster and people who replied. */
export function canViewPost(post: PostState, viewerId: string | null, hasReplied: boolean): boolean {
  if (viewerId === post.userId) return true;
  if (post.hiddenAt) return false;
  return post.status === "OPEN" || post.status === "MATCHED" || hasReplied;
}

type Person = { name: string | null };
export type ReplyViewPost = PostState & { kind: LostFoundKind; contactPhone: string; proofDetail: string | null; user: Person };
export type ReplyViewReply = {
  id: string;
  userId: string;
  status: LostFoundReplyStatus;
  message: string;
  contactPhone: string;
  createdAt: Date;
  user: Person;
};
export type ReplyView = {
  id: string;
  side: Side;
  status: LostFoundReplyStatus;
  message: string;
  createdAt: Date;
  otherName: string;
  myTurn: boolean;
  /** The owner's private detail, for the finder of a lost item to compare. */
  proof: string | null;
  /** The other person's number, only for the matched pair while the post is matched. */
  phone: string | null;
};

/** Everything `viewerId` may see of one reply; null for anyone but its two sides. */
export function replyView(post: ReplyViewPost, reply: ReplyViewReply, viewerId: string | null): ReplyView | null {
  const side: Side | null = viewerId === null ? null : viewerId === post.userId ? "poster" : viewerId === reply.userId ? "replier" : null;
  if (!side) return null;
  const matched = reply.status === "MATCHED" && post.status === "MATCHED" && !post.hiddenAt;
  const checking = reply.status === "FINDER_CHECK" && !post.hiddenAt;
  return {
    id: reply.id,
    side,
    status: reply.status,
    message: reply.message,
    createdAt: reply.createdAt,
    otherName: publicName(side === "poster" ? reply.user.name : post.user.name),
    myTurn: post.status === "OPEN" && !post.hiddenAt && whoseTurn(post.kind, reply.status) === side,
    proof: post.kind === "LOST" && side === "replier" && (checking || matched) ? post.proofDetail : null,
    phone: matched ? (side === "poster" ? reply.contactPhone : post.contactPhone) : null,
  };
}

/** Prisma `where` for replies waiting for this person's answer. */
export function myTurnWhere(userId: string) {
  const open = { status: "OPEN", hiddenAt: null } as const;
  return {
    OR: [
      { status: "OWNER_CHECK", post: { ...open, kind: "LOST", userId } },
      { status: "FINDER_CHECK", post: { ...open, kind: "FOUND", userId } },
      { status: "FINDER_CHECK", userId, post: { ...open, kind: "LOST" } },
    ],
  } satisfies Prisma.LostFoundReplyWhereInput;
}

// ---------- Public list ----------

export type PostFilters = { kind?: LostFoundKind; category?: LostFoundCategory; event?: string; q?: string; page: number };

/** URL spelling of a kind or item type: BAG_WALLET ↔ "bag-wallet". */
export const toParam = (value: string) => value.toLowerCase().replaceAll("_", "-");
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const pick = <T extends string>(value: string | undefined, allowed: readonly T[]) => allowed.find((a) => toParam(a) === value);
const cleanText = (value: string | undefined, max: number) => value?.trim().slice(0, max) || undefined;

/** "lost" / "found" from the URL, or undefined. */
export function parseKind(value: string | string[] | undefined): LostFoundKind | undefined {
  return pick(first(value), KINDS);
}

/** `?kind=&type=&event=&q=&page=`; bad values are dropped so a hand-edited URL still works. */
export function parsePostFilters(raw: Record<string, string | string[] | undefined>): PostFilters {
  const kind = parseKind(raw.kind);
  const category = pick(first(raw.type), CATEGORIES);
  const event = cleanText(first(raw.event), 120);
  const q = cleanText(first(raw.q), 100);
  const n = Number(first(raw.page));
  return {
    ...(kind && { kind }),
    ...(category && { category }),
    ...(event && { event }),
    ...(q && { q }),
    page: Number.isInteger(n) && n >= 1 && n <= MAX_PAGE ? n : 1,
  };
}

/** Posts on the public list: open, not hidden by an admin, and recent. */
export function listedPostWhere(now: Date) {
  return { status: "OPEN" as const, hiddenAt: null, createdAt: { gte: addDays(now, -LISTED_DAYS) } };
}

export function postListWhere(filters: PostFilters, now: Date): Prisma.LostFoundPostWhereInput {
  return {
    ...listedPostWhere(now),
    ...(filters.kind && { kind: filters.kind }),
    ...(filters.category && { category: filters.category }),
    ...(filters.event && { eventName: filters.event }),
    ...(filters.q && {
      AND: matchEveryWord<Prisma.LostFoundPostWhereInput>(filters.q, (contains) => [
        { title: contains },
        { description: contains },
        { eventName: contains },
        { spot: contains },
      ]),
    }),
  };
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / POST_PAGE_SIZE));
}

/** `/lost-found` URL keeping the filters, with page 1 left out. */
export function postsHref(filters: PostFilters, page = filters.page): string {
  const params = new URLSearchParams();
  if (filters.kind) params.set("kind", toParam(filters.kind));
  if (filters.category) params.set("type", toParam(filters.category));
  if (filters.event) params.set("event", filters.event);
  if (filters.q) params.set("q", filters.q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/lost-found?${qs}` : "/lost-found";
}

export function newPostHref(kind: LostFoundKind): string {
  return `/lost-found/new?kind=${toParam(kind)}`;
}

/** "20 Dec 2026" for a calendar day stored at UTC midnight. */
export function formatDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/** Where a reply stands, in words for one side. */
export function replyStatusText(kind: LostFoundKind, view: { side: Side; status: LostFoundReplyStatus; myTurn: boolean }, postStatus: LostFoundPostStatus): string {
  switch (view.status) {
    case "MATCHED":
      return postStatus === "RETURNED" ? "Returned" : "It's a match";
    case "DECLINED":
      return "Not a match";
    case "CLOSED":
      return "Closed";
    default:
      if (postStatus === "MATCHED") return "On hold: this post is matched with someone else";
      if (view.myTurn) return whoIsFinder(kind) === view.side ? "Your turn: does the proof match?" : "Your turn: is this yours?";
      return whoseTurn(kind, view.status) === whoIsFinder(kind) ? "Waiting for the finder to check" : "Waiting for the owner to check";
  }
}

/** The person holding the item: whoever posted a found item, or whoever replied to a lost one. */
export function whoIsFinder(kind: LostFoundKind): Side {
  return kind === "FOUND" ? "poster" : "replier";
}
