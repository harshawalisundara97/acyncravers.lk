import { slugify } from "@/lib/vendors/application";

/** Sri Lanka has no DST: every event time is entered and shown at +05:30. */
const SL_OFFSET = "+05:30";
export const MAX_LINEUP = 30;
export const MAX_LINEUP_NAME = 80;
/** Past events shown under "Past events" on `/events`. */
export const PAST_EVENTS_SHOWN = 12;

/** URL slug for an event title (falls back to "event" when nothing ASCII is left). */
export function eventSlugBase(title: string): string {
  const slug = slugify(title);
  return slug === "shop" && !/shop/i.test(title) ? "event" : slug;
}

/** `<input type="datetime-local">` value ("2026-12-31T21:00") in Sri Lanka time → Date, or null. */
export function parseSriLankaDateTime(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const date = new Date(`${value.trim()}:00${SL_OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;
  // Reject rolled-over dates such as 2026-02-31.
  const back = toSriLankaInput(date);
  return back === `${String(y).padStart(4, "0")}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` ? date : null;
}

/** Date → `datetime-local` value in Sri Lanka time (for edit forms). */
export function toSriLankaInput(date: Date): string {
  const sl = new Date(date.getTime() + 330 * 60_000);
  return sl.toISOString().slice(0, 16);
}

/** Lineup textarea → names: one per line (commas also split), trimmed, blanks and repeats dropped. */
export function parseLineup(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of text.split(/[\n,]/)) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return names;
}

/** True for an absolute http(s) URL — anything else (javascript:, mailto:, relative) is refused. */
export function isTicketUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** An event has ended once its end (or its start, when it has no end) has passed. */
export function hasEnded(event: { startsAt: Date; endsAt: Date | null }, now: Date): boolean {
  return (event.endsAt ?? event.startsAt).getTime() < now.getTime();
}

/** Prisma `where` for public events: PUBLISHED only. */
export function visibleEventWhere() {
  return { status: "PUBLISHED" as const };
}

/** Upcoming = not ended yet: end in the future, or no end and start in the future. */
export function upcomingEventWhere(now: Date) {
  return {
    ...visibleEventWhere(),
    OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
  };
}

export function pastEventWhere(now: Date) {
  return {
    ...visibleEventWhere(),
    OR: [{ endsAt: { lt: now } }, { endsAt: null, startsAt: { lt: now } }],
  };
}

export function eventHref(e: { slug: string }): string {
  return `/events/${e.slug}`;
}

const dateFmt: Intl.DateTimeFormatOptions = { timeZone: "Asia/Colombo", weekday: "short", day: "numeric", month: "short", year: "numeric" };
const timeFmt: Intl.DateTimeFormatOptions = { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

/** "Thu, 31 Dec 2026 · 21:00 – 04:00" (the end date is added when the event runs 24 hours or more). */
export function formatEventWhen(event: { startsAt: Date; endsAt: Date | null }): string {
  const day = (d: Date) => d.toLocaleDateString("en-GB", dateFmt);
  const time = (d: Date) => d.toLocaleTimeString("en-GB", timeFmt);
  const start = `${day(event.startsAt)} · ${time(event.startsAt)}`;
  if (!event.endsAt) return start;
  const sameDay = day(event.startsAt) === day(event.endsAt);
  const hoursApart = (event.endsAt.getTime() - event.startsAt.getTime()) / 3_600_000;
  if (sameDay || hoursApart < 24) return `${start} – ${time(event.endsAt)}`;
  return `${start} – ${day(event.endsAt)} · ${time(event.endsAt)}`;
}

/** "Venue, City". */
export function eventPlace(event: { venue: string; city: string | null }): string {
  return event.city ? `${event.venue}, ${event.city}` : event.venue;
}
