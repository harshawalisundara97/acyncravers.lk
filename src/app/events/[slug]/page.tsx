import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, ExternalLink, MapPin } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { eventPlace, formatEventWhen, hasEnded } from "@/lib/events/rules";
import { metaDescription } from "@/lib/storefront/catalog";
import { getVisibleEvent, requestNow } from "@/lib/storefront/queries";

type Props = PageProps<"/events/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await getVisibleEvent(slug);
  if (!event) return { title: "Event not found", robots: { index: false } };
  const description = metaDescription(event.description, `${event.title} — ${formatEventWhen(event)} at ${eventPlace(event)}.`);
  return {
    title: event.title,
    description,
    alternates: { canonical: `/events/${event.slug}` },
    openGraph: {
      title: event.title,
      description,
      type: "website",
      ...(event.posterUrl && { images: [{ url: event.posterUrl, alt: `${event.title} poster` }] }),
    },
  };
}

/** A published event: poster, when/where, lineup, description and the organiser's ticket link. */
export default function EventPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Suspense fallback={<EventSkeleton />}>
        <EventDetail params={params} />
      </Suspense>
    </div>
  );
}

async function EventDetail({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const event = await getVisibleEvent(slug);
  if (!event) notFound();
  const ended = hasEnded(event, await requestNow());

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link href="/events" className="hover:text-neon-cyan">
          ← Events
        </Link>
      </nav>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-border bg-muted">
          {event.posterUrl ? (
            <Image src={event.posterUrl} alt={`${event.title} poster`} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center p-8 text-center font-heading text-3xl font-bold text-neon-pink" aria-hidden>
              {event.title}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <h1 className="font-heading text-2xl font-bold tracking-tight break-words md:text-4xl">{event.title}</h1>
          <dl className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 size-5 shrink-0 text-neon-lime" aria-hidden />
              <div>
                <dt className="sr-only">When</dt>
                <dd>{formatEventWhen(event)}</dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0 text-neon-cyan" aria-hidden />
              <div className="min-w-0">
                <dt className="sr-only">Where</dt>
                <dd className="break-words">{eventPlace(event)}</dd>
              </div>
            </div>
          </dl>
          {ended ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground" role="note">
              This event has ended.
            </p>
          ) : event.ticketUrl ? (
            <a href={event.ticketUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", className: "shadow-glow-pink" })}>
              Get tickets
              <ExternalLink className="size-4" aria-hidden />
              <span className="sr-only">(opens the organiser&apos;s site in a new tab)</span>
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">Ticket details coming soon.</p>
          )}
          {event.lineup.length > 0 && (
            <section aria-labelledby="lineup-heading" className="border-t border-border pt-6">
              <h2 id="lineup-heading" className="font-heading text-lg font-semibold">
                Lineup
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {event.lineup.map((name) => (
                  <li key={name} className="rounded-full border border-border px-3 py-1 text-sm break-all">
                    {name}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {event.description && (
            <section aria-labelledby="about-heading" className="border-t border-border pt-6">
              <h2 id="about-heading" className="font-heading text-lg font-semibold">
                About
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{event.description}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function EventSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-12" aria-busy="true" aria-label="Loading event">
      <div className="aspect-[4/5] animate-pulse rounded-xl border border-border bg-card" />
      <div className="flex flex-col gap-4">
        <div className="h-8 w-3/4 animate-pulse rounded bg-card" />
        <div className="h-6 w-1/2 animate-pulse rounded bg-card" />
      </div>
    </div>
  );
}
