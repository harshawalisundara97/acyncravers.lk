"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "@/lib/admin/audit";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { planImages } from "@/lib/products/images";
import { nextFreeSlug } from "@/lib/products/rules";
import { eventSlugBase } from "./rules";
import { eventIdSchema, eventSchema, type EventInput } from "./schemas";

export type FormState = { error?: string; ok?: boolean } | undefined;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

function parseJson(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function parseEvent(formData: FormData) {
  const text = (key: string) => formData.get(key) ?? undefined;
  return eventSchema.safeParse({
    title: text("title"),
    startsAt: text("startsAt"),
    endsAt: text("endsAt"),
    venue: text("venue"),
    city: text("city"),
    lineup: text("lineup"),
    description: text("description"),
    ticketUrl: text("ticketUrl"),
    status: text("status"),
    poster: parseJson(formData.get("poster")) ?? [],
  });
}

function eventData(input: EventInput) {
  return {
    title: input.title,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    venue: input.venue,
    city: input.city,
    lineup: input.lineup,
    description: input.description,
    ticketUrl: input.ticketUrl,
    status: input.status,
  };
}

const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Check the event details.";

/** New event (admin only, audited). The poster must be this admin's own signed upload. */
export async function createEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"], "/admin/events/new");
  const parsed = parseEvent(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;
  const poster = await planImages(input.poster, new Set(), admin.id, "events");
  if (!poster.ok) return { error: poster.error };

  const base = eventSlugBase(input.title);
  const taken = await db.event.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
  try {
    await db.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: { ...eventData(input), slug: nextFreeSlug(base, taken.map((e) => e.slug)), posterUrl: poster.plan.create[0]?.url ?? null },
      });
      await recordAudit(tx, admin, "event.create", { type: "Event", id: event.id }, input.title);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another event with this title was saved at the same time. Try again." };
    throw error;
  }
  redirect("/admin/events");
}

/** Edits an event; the slug stays. Poster: kept (`{ id: <event id> }`), replaced by a new upload, or removed. */
export async function updateEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"], "/admin/events");
  const id = eventIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown event." };
  const parsed = parseEvent(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const event = await db.event.findUnique({ where: { id: id.data.id }, select: { id: true, posterUrl: true } });
  if (!event) return { error: "Unknown event." };
  const poster = await planImages(input.poster, new Set(event.posterUrl ? [event.id] : []), admin.id, "events");
  if (!poster.ok) return { error: poster.error };
  const posterUrl = poster.plan.keep.length > 0 ? event.posterUrl : (poster.plan.create[0]?.url ?? null);

  await db.$transaction(async (tx) => {
    await tx.event.update({ where: { id: event.id }, data: { ...eventData(input), posterUrl } });
    await recordAudit(tx, admin, "event.update", { type: "Event", id: event.id }, `${input.title} (${input.status.toLowerCase()})`);
  });
  redirect("/admin/events");
}

/** Deletes an event for good; the audit row keeps its title. */
export async function deleteEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"], "/admin/events");
  const id = eventIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown event." };
  const deleted = await db.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: id.data.id }, select: { id: true, title: true } });
    if (!event) return false;
    await tx.event.delete({ where: { id: event.id } });
    await recordAudit(tx, admin, "event.delete", { type: "Event", id: event.id }, event.title);
    return true;
  });
  if (!deleted) return { error: "This event was already deleted." };
  refresh();
  return { ok: true };
}
