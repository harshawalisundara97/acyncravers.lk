import type { Metadata } from "next";
import Link from "next/link";
import { EMPTY_EVENT, EventForm } from "@/components/admin/event-form";

export const metadata: Metadata = { title: "Add event" };

/** The /admin layout already checked the ADMIN role; `createEvent` checks it again. */
export default function NewEventPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Link href="/admin/events" className="text-sm text-neon-cyan hover:underline">
        ← Events
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Add event</h1>
      <EventForm defaults={EMPTY_EVENT} />
    </div>
  );
}
