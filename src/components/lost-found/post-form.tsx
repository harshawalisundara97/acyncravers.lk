"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import type { LostFoundKind } from "@/generated/prisma/enums";
import { createPost, type FormState } from "@/lib/lost-found/actions";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/lost-found/rules";
import { selectClass } from "./field-class";

const OTHER_EVENT = "other";

/** Signed upload result → the JSON the server actions verify. */
export function photoJson(photo: UploadedImage | null): string {
  return JSON.stringify(photo ? [{ publicId: photo.publicId, version: photo.version, format: photo.format, signature: photo.signature }] : []);
}

/** One form for both kinds of post. */
export function PostForm({
  defaultKind,
  events,
  today,
  canUpload,
}: {
  defaultKind: LostFoundKind;
  /** Events that have started, newest first; `day` is a date-input value. */
  events: { id: string; title: string; day: string }[];
  today: string;
  canUpload: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createPost, undefined);
  const [kind, setKind] = useState<LostFoundKind>(defaultKind);
  const [photo, setPhoto] = useState<UploadedImage | null>(null);
  const [fields, setFields] = useState({
    category: "",
    title: "",
    description: "",
    event: events.length > 0 ? "" : OTHER_EVENT,
    eventName: "",
    happenedOn: "",
    spot: "",
    contactPhone: "",
    proofDetail: "",
  });
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));
  const lost = kind === "LOST";
  const typedEvent = fields.event === OTHER_EVENT;

  return (
    <form
      // Submit without React's automatic form reset, which would show the selects back at their first option after a refused save.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-6"
      aria-label={lost ? "Post a lost item" : "Post a found item"}
    >
      <input type="hidden" name="photo" value={photoJson(photo)} />
      <input type="hidden" name="eventId" value={typedEvent ? "" : fields.event} />

      <fieldset>
        <legend className="sr-only">What happened?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["LOST", "FOUND"] as const).map((k) => (
            <label
              key={k}
              className={`cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50 ${
                kind === k ? (k === "LOST" ? "border-neon-pink text-neon-pink" : "border-neon-lime text-neon-lime") : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "LOST" ? "I lost something" : "I found something"}
            </label>
          ))}
        </div>
      </fieldset>

      {!lost && (
        <p className="rounded-lg border border-neon-lime/50 p-3 text-sm" role="note">
          Leave out one detail only the owner would know, so they can prove it&apos;s theirs. Don&apos;t photograph IDs, bank cards or lock screens.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="category">What is it?</Label>
          <select id="category" name="category" value={fields.category} onChange={set("category")} required className={selectClass}>
            <option value="">Choose…</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" value={fields.title} onChange={set("title")} required minLength={3} maxLength={80} placeholder={lost ? "Black iPhone 15" : "Phone found near the bar"} className="h-9" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          value={fields.description}
          onChange={set("description")}
          required
          minLength={5}
          maxLength={1000}
          className={textareaClass}
          placeholder={lost ? "Colour, brand, case, anything that helps people spot it" : "What it looks like, without giving everything away"}
        />
        <p className="text-xs text-muted-foreground">Everyone can read this, so leave your number out.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          {events.length > 0 && (
            <>
              <Label htmlFor="event">Event</Label>
              <select
                id="event"
                value={fields.event}
                onChange={(e) => {
                  const event = events.find((x) => x.id === e.target.value);
                  setFields((f) => ({ ...f, event: e.target.value, happenedOn: f.happenedOn || (event?.day ?? "") }));
                }}
                required
                className={selectClass}
              >
                <option value="">Choose…</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
                <option value={OTHER_EVENT}>Another event</option>
              </select>
            </>
          )}
          {typedEvent && (
            <>
              <Label htmlFor="eventName">Event name</Label>
              <Input id="eventName" name="eventName" value={fields.eventName} onChange={set("eventName")} required maxLength={120} placeholder="Name of the party" className="h-9" />
            </>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="happenedOn">{lost ? "Date you lost it" : "Date you found it"}</Label>
          <Input id="happenedOn" name="happenedOn" type="date" max={today} value={fields.happenedOn} onChange={set("happenedOn")} required className="h-9" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="spot">Where at the venue (optional)</Label>
          <Input id="spot" name="spot" value={fields.spot} onChange={set("spot")} maxLength={100} placeholder="Near the main stage" className="h-9" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="contactPhone">Your mobile number</Label>
          <Input id="contactPhone" name="contactPhone" type="tel" value={fields.contactPhone} onChange={set("contactPhone")} required autoComplete="tel" placeholder="0771234567" className="h-9" />
          <p className="text-xs text-muted-foreground">Private. Shared only with the person you match with.</p>
        </div>
      </div>

      {lost && (
        <div className="space-y-2 rounded-lg border border-neon-cyan/50 p-4">
          <Label htmlFor="proofDetail">Private detail that proves it&apos;s yours</Label>
          <Input id="proofDetail" name="proofDetail" value={fields.proofDetail} onChange={set("proofDetail")} required minLength={5} maxLength={300} placeholder="My lock screen is a brown dog" className="h-9" />
          <p className="text-xs text-muted-foreground">
            Never public. A finder sees it only after you say their find is yours. You can&apos;t change it once someone replies.
          </p>
        </div>
      )}

      {canUpload &&
        (photo ? (
          <div className="space-y-2">
            <Image src={photo.url} alt="Your photo" width={photo.width} height={photo.height} className="h-40 w-auto rounded-md border border-border object-contain" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setPhoto(null)}>
              Remove photo
            </Button>
          </div>
        ) : (
          <ImageUpload folder="lost-found" label="Photo (optional)" onUploaded={setPhoto} />
        ))}

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
        {pending ? "Posting…" : lost ? "Post lost item" : "Post found item"}
      </Button>
    </form>
  );
}
