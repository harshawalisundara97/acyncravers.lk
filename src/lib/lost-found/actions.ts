"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { LostFoundPostStatus, LostFoundReplyStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { visibleEventWhere } from "@/lib/events/rules";
import { notifyLostFound, type LostFoundEvent } from "@/lib/notifications/notify";
import { planImages } from "@/lib/products/images";
import {
  firstReplyStatus,
  happenedProblem,
  LISTED_DAYS,
  MAX_UNFINISHED_POSTS,
  MAX_WAITING_REPLIES,
  newPostHref,
  parseKind,
  UNFINISHED_STATUSES,
  WAITING_STATUSES,
  whoseTurn,
  type Side,
} from "./rules";
import { answerSchema, finishSchema, lostFoundPostSchema, lostFoundReplySchema, proofSchema } from "./schemas";
import { lockPost, replyPhotoRef } from "./server";

export type FormState = { error?: string; ok?: boolean } | undefined;

const CHANGED = "This was just updated. Reload to see where it stands.";
const NOT_AVAILABLE = "This post isn't available any more.";
const DAY = 24 * 60 * 60 * 1000;
const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Check the details.";
const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value.slice(0, 5000) : undefined;
};

function photoField(formData: FormData): unknown {
  const raw = text(formData, "photo");
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Why nobody can reply to or answer on this post right now, or null. */
function postProblem(post: { status: LostFoundPostStatus; hiddenAt: Date | null } | null): string | null {
  if (!post || post.hiddenAt) return NOT_AVAILABLE;
  if (post.status === "MATCHED") return "This post is already matched with someone.";
  return post.status === "OPEN" ? null : "This post is closed.";
}

/** Signed-in person posts something they lost or found. */
export async function createPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser(newPostHref(parseKind(text(formData, "kind")?.toLowerCase()) ?? "LOST"));
  const parsed = lostFoundPostSchema.safeParse({
    ...Object.fromEntries(
      ["kind", "category", "title", "description", "eventId", "eventName", "happenedOn", "spot", "contactPhone", "proofDetail"].map((k) => [k, text(formData, k)]),
    ),
    photo: photoField(formData),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;
  const now = new Date();
  const problem = happenedProblem(input.happenedOn, now);
  if (problem) return { error: problem };

  let eventName = input.eventName;
  if (input.eventId) {
    const event = await db.event.findFirst({
      where: { ...visibleEventWhere(), id: input.eventId, startsAt: { lte: now } },
      select: { id: true, title: true },
    });
    if (!event) return { error: "That event isn't listed any more. Choose another or type its name." };
    eventName = event.title;
  }

  const photo = await planImages(input.photo, new Set(), user.id, "lost-found");
  if (!photo.ok) return { error: photo.error };
  const unfinished = await db.lostFoundPost.count({ where: { userId: user.id, status: { in: [...UNFINISHED_STATUSES] } } });
  if (unfinished >= MAX_UNFINISHED_POSTS) return { error: `You already have ${unfinished} open posts. Close one first.` };

  const post = await db.lostFoundPost.create({
    data: {
      userId: user.id,
      kind: input.kind,
      category: input.category,
      title: input.title,
      description: input.description,
      eventId: input.eventId,
      eventName: eventName!,
      happenedOn: input.happenedOn,
      spot: input.spot,
      photoUrl: photo.plan.create[0]?.url ?? null,
      contactPhone: input.contactPhone,
      proofDetail: input.proofDetail,
    },
    select: { id: true },
  });
  redirect(`/lost-found/${post.id}`);
}

/** "I found it" on a lost post, or a claim with proof on a found post. One per person per post. */
export async function replyToPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const postId = text(formData, "postId")?.slice(0, 40) ?? "";
  const user = await requireUser(`/lost-found/${encodeURIComponent(postId)}`);
  const parsed = lostFoundReplySchema.safeParse({
    postId,
    message: text(formData, "message"),
    contactPhone: text(formData, "contactPhone"),
    photo: photoField(formData),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const post = await db.lostFoundPost.findFirst({ where: { id: input.postId }, select: { id: true, userId: true } });
  if (!post) return { error: NOT_AVAILABLE };
  if (post.userId === user.id) return { error: "You can't reply to your own post." };
  const photo = await replyPhotoRef(input.photo[0], user.id);
  if (!photo.ok) return { error: photo.error };
  // Old unanswered replies stop counting, so posts nobody looks after can't block someone for good.
  const waiting = await db.lostFoundReply.count({
    where: { userId: user.id, status: { in: [...WAITING_STATUSES] }, createdAt: { gte: new Date(Date.now() - LISTED_DAYS * DAY) } },
  });
  if (waiting >= MAX_WAITING_REPLIES) return { error: `You have ${waiting} replies waiting for an answer. Try again once some are answered.` };

  let result: { error: string } | { id: string };
  try {
    result = await db.$transaction(async (tx) => {
      await lockPost(tx, post.id);
      const fresh = await tx.lostFoundPost.findUnique({ where: { id: post.id }, select: { kind: true, status: true, hiddenAt: true } });
      const problem = postProblem(fresh);
      if (problem) return { error: problem };
      return tx.lostFoundReply.create({
        data: {
          postId: post.id,
          userId: user.id,
          message: input.message,
          contactPhone: input.contactPhone,
          photoRef: photo.ref,
          status: firstReplyStatus(fresh!.kind),
        },
        select: { id: true },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "You've already replied to this post." };
    throw error;
  }
  if ("error" in result) return result;
  const { id } = result;
  after(() => notifyLostFound(id, "received"));
  refresh();
  return { ok: true };
}

/**
 * Yes / no from the person whose turn it is. The owner of a lost item says "that's mine" first; the
 * finder's yes is always the one that matches the post and shares the numbers. A no is final.
 */
export async function answerReply(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = answerSchema.safeParse({ id: text(formData, "id"), answer: text(formData, "answer") });
  if (!parsed.success) return { error: "Unknown reply." };
  const user = await requireUser("/lost-found/mine");
  const { id, answer } = parsed.data;
  const own = await db.lostFoundReply.findFirst({
    where: { id, OR: [{ userId: user.id }, { post: { userId: user.id } }] },
    select: { id: true, postId: true },
  });
  if (!own) return { error: "Unknown reply." };

  const result = await db.$transaction(async (tx): Promise<{ error: string } | { event: LostFoundEvent; to?: Side }> => {
    await lockPost(tx, own.postId);
    const reply = await tx.lostFoundReply.findUnique({
      where: { id },
      select: { status: true, post: { select: { id: true, userId: true, kind: true, status: true, hiddenAt: true } } },
    });
    const problem = postProblem(reply?.post ?? null);
    if (!reply || problem) return { error: problem ?? NOT_AVAILABLE };
    const side: Side = reply.post.userId === user.id ? "poster" : "replier";
    if (whoseTurn(reply.post.kind, reply.status) !== side) return { error: CHANGED };

    const move = (status: LostFoundReplyStatus) => tx.lostFoundReply.update({ where: { id }, data: { status } });
    if (answer === "no") {
      await move("DECLINED");
      return { event: "declined", to: side === "poster" ? "replier" : "poster" };
    }
    if (reply.status === "OWNER_CHECK") {
      await move("FINDER_CHECK");
      return { event: "claimed" };
    }
    await move("MATCHED");
    await tx.lostFoundPost.update({ where: { id: reply.post.id }, data: { status: "MATCHED" } });
    return { event: "matched" };
  });
  if ("error" in result) return result;
  after(() => notifyLostFound(id, result.event, result.to));
  refresh();
  return { ok: true };
}

/** What each outcome needs, sets, and closes. The matched reply stays as history on a returned post. */
const OUTCOMES = {
  returned: { from: ["MATCHED"], to: "RETURNED", closes: [...WAITING_STATUSES] },
  close: { from: ["OPEN", "MATCHED"], to: "CLOSED", closes: [...WAITING_STATUSES, "MATCHED"] },
  reopen: { from: ["MATCHED"], to: "OPEN", closes: ["MATCHED"] },
} satisfies Record<string, { from: LostFoundPostStatus[]; to: LostFoundPostStatus; closes: LostFoundReplyStatus[] }>;

/** The poster marks the item returned, closes the post, or reopens it when a handover fell through. */
export async function finishPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = finishSchema.safeParse({ id: text(formData, "id"), outcome: text(formData, "outcome") });
  if (!parsed.success) return { error: "Unknown post." };
  const user = await requireUser("/lost-found/mine");
  const { id } = parsed.data;
  const { from, to, closes } = OUTCOMES[parsed.data.outcome];
  const own = await db.lostFoundPost.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!own) return { error: "Unknown post." };

  const done = await db.$transaction(async (tx) => {
    await lockPost(tx, id);
    const post = await tx.lostFoundPost.findUnique({ where: { id }, select: { status: true } });
    if (!post || !(from as LostFoundPostStatus[]).includes(post.status)) return false;
    await tx.lostFoundPost.update({ where: { id }, data: { status: to } });
    await tx.lostFoundReply.updateMany({ where: { postId: id, status: { in: closes } }, data: { status: "CLOSED" } });
    return true;
  });
  if (!done) return { error: CHANGED };
  refresh();
  return { ok: true };
}

/** The owner rewrites the private detail, only before anyone has replied (so it can't be copied from a reply). */
export async function updateProof(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = proofSchema.safeParse({ id: text(formData, "id"), proofDetail: text(formData, "proofDetail") });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const user = await requireUser("/lost-found/mine");
  const { id, proofDetail } = parsed.data;
  const own = await db.lostFoundPost.findFirst({ where: { id, userId: user.id, kind: "LOST" }, select: { id: true } });
  if (!own) return { error: "Unknown post." };

  const error = await db.$transaction(async (tx) => {
    await lockPost(tx, id);
    const post = await tx.lostFoundPost.findUnique({ where: { id }, select: { status: true } });
    if (post?.status !== "OPEN") return CHANGED;
    if ((await tx.lostFoundReply.count({ where: { postId: id } })) > 0) return "Someone has already replied, so the private detail can't be changed.";
    await tx.lostFoundPost.update({ where: { id }, data: { proofDetail } });
    return null;
  });
  if (error) return { error };
  refresh();
  return { ok: true };
}
