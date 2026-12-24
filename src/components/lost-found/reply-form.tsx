"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import type { LostFoundKind } from "@/generated/prisma/enums";
import { replyToPost, type FormState } from "@/lib/lost-found/actions";
import { photoJson } from "./post-form";

/** "I found it" on a lost post, or "it's mine" with proof on a found post. */
export function ReplyForm({ postId, kind, canUpload }: { postId: string; kind: LostFoundKind; canUpload: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(replyToPost, undefined);
  const [fields, setFields] = useState({ message: "", contactPhone: "" });
  const [photo, setPhoto] = useState<UploadedImage | null>(null);
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));
  const lost = kind === "LOST";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-4"
      aria-label={lost ? "I found this" : "This is mine"}
    >
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="photo" value={photoJson(photo)} />
      <div className="space-y-2">
        <Label htmlFor="message">{lost ? "Where and when did you find it?" : "How can you prove it's yours?"}</Label>
        <textarea
          id="message"
          name="message"
          rows={4}
          value={fields.message}
          onChange={set("message")}
          required
          minLength={10}
          maxLength={1000}
          className={textareaClass}
          placeholder={lost ? "Found it by the bar around 2 am. It has…" : "Describe something the post doesn't mention, like a scratch, a sticker or the lock screen"}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="contactPhone">Your mobile number</Label>
        <Input id="contactPhone" name="contactPhone" type="tel" value={fields.contactPhone} onChange={set("contactPhone")} required autoComplete="tel" placeholder="0771234567" className="h-9" />
        <p className="text-xs text-muted-foreground">Private. Shared only if it&apos;s a match.</p>
      </div>
      {canUpload && <ImageUpload folder="lost-found-replies" label="Photo (optional, private)" onUploaded={setPhoto} />}
      <p className="text-sm text-muted-foreground">You can reply once, so include everything that helps.</p>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="px-5 shadow-glow-pink" disabled={pending}>
        {pending ? "Sending…" : lost ? "I found this" : "This is mine"}
      </Button>
    </form>
  );
}
