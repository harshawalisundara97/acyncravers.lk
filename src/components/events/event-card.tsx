import Image from "next/image";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { eventHref, eventPlace, formatEventWhen } from "@/lib/events/rules";

export type EventCardEvent = {
  id: string;
  title: string;
  slug: string;
  startsAt: Date;
  endsAt: Date | null;
  venue: string;
  city: string | null;
  posterUrl: string | null;
};

export function EventCard({ event, past = false }: { event: EventCardEvent; past?: boolean }) {
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-glow-cyan">
      <div className={`relative aspect-[4/5] bg-muted ${past ? "opacity-70" : ""}`}>
        {event.posterUrl ? (
          <Image src={event.posterUrl} alt={`${event.title} poster`} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center p-6 text-center font-heading text-xl font-bold text-neon-pink" aria-hidden>
            {event.title}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-heading text-lg font-semibold break-words">
          <Link href={eventHref(event)} className="after:absolute after:inset-0 group-hover:text-neon-cyan">
            {event.title}
          </Link>
        </h3>
        <p className="flex items-start gap-2 text-sm text-neon-lime">
          <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{formatEventWhen(event)}</span>
        </p>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="break-words">{eventPlace(event)}</span>
        </p>
      </div>
    </article>
  );
}

export function EventGrid({ events, past = false }: { events: EventCardEvent[]; past?: boolean }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => (
        <li key={e.id} className="flex">
          <EventCard event={e} past={past} />
        </li>
      ))}
    </ul>
  );
}
