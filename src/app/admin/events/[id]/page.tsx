import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventForm } from "@/components/admin/event-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { toSriLankaInput } from "@/lib/events/rules";

export const metadata: Metadata = { title: "Edit event" };

export default function EditEventPage({ params }: PageProps<"/admin/events/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Link href="/admin/events" className="text-sm text-neon-cyan hover:underline">
        ← Events
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Edit event</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditEvent params={params} />
      </Suspense>
    </div>
  );
}

async function EditEvent({ params }: { params: PageProps<"/admin/events/[id]">["params"] }) {
  const { id } = await params;
  await requireRole(["ADMIN"], `/admin/events/${id}`);
  const event = await db.event.findUnique({ where: { id } });
  if (!event) notFound();
  return (
    <EventForm
      defaults={{
        id: event.id,
        title: event.title,
        startsAt: toSriLankaInput(event.startsAt),
        endsAt: event.endsAt ? toSriLankaInput(event.endsAt) : "",
        venue: event.venue,
        city: event.city ?? "",
        lineup: event.lineup.join("\n"),
        description: event.description ?? "",
        ticketUrl: event.ticketUrl ?? "",
        status: event.status,
        posterUrl: event.posterUrl,
      }}
    />
  );
}
