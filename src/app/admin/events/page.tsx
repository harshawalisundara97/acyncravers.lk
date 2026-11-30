import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteEventButton } from "@/components/admin/delete-event-button";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { eventHref, eventPlace, formatEventWhen, hasEnded } from "@/lib/events/rules";

export const metadata: Metadata = { title: "Events" };

/** All events (drafts included), newest start first, with edit and delete. */
export default function AdminEventsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Events</h1>
        <Link href="/admin/events/new" className={buttonVariants({ className: "shadow-glow-pink" })}>
          Add event
        </Link>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Info-only listings shown at <Link href="/events" className="text-neon-cyan hover:underline">/events</Link> once published; tickets are sold on the
        organiser&apos;s own site. Times are Sri Lanka time.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <EventList />
      </Suspense>
    </div>
  );
}

async function EventList() {
  await requireRole(["ADMIN"], "/admin/events");
  const events = await db.event.findMany({
    orderBy: [{ startsAt: "desc" }, { id: "asc" }],
    take: 200,
    select: { id: true, title: true, slug: true, startsAt: true, endsAt: true, venue: true, city: true, status: true },
  });
  const now = new Date();
  if (events.length === 0) return <p className="mt-8 text-muted-foreground">No events yet.</p>;

  return (
    <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
      {events.map((e) => {
        const ended = hasEnded(e, now);
        return (
          <li key={e.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <Link href={`/admin/events/${e.id}`} className="block font-medium break-words hover:text-neon-cyan">
                {e.title}
              </Link>
              <p className="text-sm text-muted-foreground">
                {formatEventWhen(e)} · {eventPlace(e)}
              </p>
              <p className="text-xs">
                <span className={e.status === "PUBLISHED" ? "font-medium text-primary" : "font-medium text-muted-foreground"}>{e.status}</span>
                <span className="text-muted-foreground"> · {ended ? "Past" : "Upcoming"}</span>
                {e.status === "PUBLISHED" && (
                  <Link href={eventHref(e)} className="ml-2 text-neon-cyan hover:underline">
                    View page
                  </Link>
                )}
              </p>
            </div>
            <div className="flex items-start gap-2 self-end sm:self-center">
              <Link href={`/admin/events/${e.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Edit
              </Link>
              <DeleteEventButton id={e.id} title={e.title} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
