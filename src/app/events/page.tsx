import type { Metadata } from "next";
import { Suspense } from "react";
import { EventGrid } from "@/components/events/event-card";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { listEvents, requestNow } from "@/lib/storefront/queries";

export const metadata: Metadata = {
  title: "Events",
  description: "Upcoming EDM parties, raves and festivals in Sri Lanka — dates, venues, lineups and ticket links on acyncravers.lk.",
  alternates: { canonical: "/events" },
};

/** Public events: upcoming (soonest first) and recent past ones. Published only. */
export default function EventsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Events</h1>
      <p className="mt-2 text-muted-foreground">Parties, raves and festivals around Sri Lanka. Tickets are sold by each organiser.</p>
      <Suspense fallback={<ListingSkeleton />}>
        <EventLists />
      </Suspense>
    </div>
  );
}

async function EventLists() {
  const { upcoming, past } = await listEvents(await requestNow());
  return (
    <>
      <section aria-labelledby="upcoming-heading" className="mt-8">
        <h2 id="upcoming-heading" className="mb-4 font-heading text-xl font-semibold">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">No upcoming events yet — check back soon.</p>
        ) : (
          <EventGrid events={upcoming} />
        )}
      </section>
      {past.length > 0 && (
        <section aria-labelledby="past-heading" className="mt-12">
          <h2 id="past-heading" className="mb-4 font-heading text-xl font-semibold text-muted-foreground">
            Past events
          </h2>
          <EventGrid events={past} past />
        </section>
      )}
    </>
  );
}
