"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { createEvent, updateEvent, type FormState } from "@/lib/events/actions";
import { MAX_LINEUP } from "@/lib/events/rules";

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

export type EventFormDefaults = {
  id?: string;
  title: string;
  /** `datetime-local` values in Sri Lanka time. */
  startsAt: string;
  endsAt: string;
  venue: string;
  city: string;
  /** One name per line. */
  lineup: string;
  description: string;
  ticketUrl: string;
  status: "DRAFT" | "PUBLISHED";
  posterUrl: string | null;
};

export const EMPTY_EVENT: EventFormDefaults = {
  title: "",
  startsAt: "",
  endsAt: "",
  venue: "",
  city: "",
  lineup: "",
  description: "",
  ticketUrl: "",
  status: "DRAFT",
  posterUrl: null,
};

type Poster = { kind: "keep"; url: string } | { kind: "upload"; upload: UploadedImage } | null;

/** Admin create / edit form for one event. Times are Sri Lanka time. */
export function EventForm({ defaults }: { defaults: EventFormDefaults }) {
  const editing = Boolean(defaults.id);
  const [state, formAction, pending] = useActionState<FormState, FormData>(editing ? updateEvent : createEvent, undefined);
  const [fields, setFields] = useState({
    title: defaults.title,
    startsAt: defaults.startsAt,
    endsAt: defaults.endsAt,
    venue: defaults.venue,
    city: defaults.city,
    lineup: defaults.lineup,
    description: defaults.description,
    ticketUrl: defaults.ticketUrl,
    status: defaults.status,
  });
  const [poster, setPoster] = useState<Poster>(defaults.posterUrl ? { kind: "keep", url: defaults.posterUrl } : null);
  const set = (field: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [field]: e.target.value }));

  const posterJson = JSON.stringify(
    !poster
      ? []
      : poster.kind === "keep"
        ? [{ id: defaults.id }]
        : [{ publicId: poster.upload.publicId, version: poster.upload.version, format: poster.upload.format, signature: poster.upload.signature }],
  );
  const posterUrl = poster ? (poster.kind === "keep" ? poster.url : poster.upload.url) : null;

  return (
    <form
      // Submit without React's automatic form reset: it would put the controlled Visibility select back to its
      // first option on screen after a refused save, while the state still holds the admin's choice.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-8"
    >
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="poster" value={posterJson} />

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" value={fields.title} onChange={set("title")} required minLength={2} maxLength={120} placeholder="Neon Jungle NYE" />
          {editing && <p className="text-xs text-muted-foreground">The page address stays the same if you change the title.</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="startsAt">Starts (Sri Lanka time)</Label>
            <Input id="startsAt" name="startsAt" type="datetime-local" value={fields.startsAt} onChange={set("startsAt")} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="endsAt">Ends (optional)</Label>
            <Input id="endsAt" name="endsAt" type="datetime-local" value={fields.endsAt} onChange={set("endsAt")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="venue">Venue</Label>
            <Input id="venue" name="venue" value={fields.venue} onChange={set("venue")} required minLength={2} maxLength={200} placeholder="Mount Lavinia Beach" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">City (optional)</Label>
            <Input id="city" name="city" value={fields.city} onChange={set("city")} maxLength={80} placeholder="Colombo" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="lineup">Lineup</Label>
          <textarea id="lineup" name="lineup" rows={5} value={fields.lineup} onChange={set("lineup")} className={textareaClass} placeholder={"One artist per line\nDJ Example\nAnother Act"} />
          <p className="text-xs text-muted-foreground">One name per line, up to {MAX_LINEUP}.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <textarea id="description" name="description" rows={5} maxLength={5000} value={fields.description} onChange={set("description")} className={textareaClass} placeholder="Age limit, dress code, gates open…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <div className="space-y-2">
            <Label htmlFor="ticketUrl">Ticket link (optional)</Label>
            <Input id="ticketUrl" name="ticketUrl" type="url" inputMode="url" value={fields.ticketUrl} onChange={set("ticketUrl")} maxLength={500} placeholder="https://tickets.example.lk/neon-jungle" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Visibility</Label>
            <select id="status" name="status" value={fields.status} onChange={set("status")} className={selectClass}>
              <option value="DRAFT">Draft (hidden)</option>
              <option value="PUBLISHED">Published</option>
            </select>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Poster</h2>
        {posterUrl ? (
          <div className="w-40 space-y-1">
            <Image src={posterUrl} alt="Event poster" width={160} height={200} className="h-50 w-40 rounded-md border border-border object-cover" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setPoster(null)}>
              Remove poster
            </Button>
          </div>
        ) : (
          <ImageUpload folder="events" label="Upload poster" onUploaded={(upload) => setPoster({ kind: "upload", upload })} />
        )}
      </section>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Create event"}
      </Button>
    </form>
  );
}
