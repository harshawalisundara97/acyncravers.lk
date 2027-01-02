"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import type { LostFoundPostStatus } from "@/generated/prisma/enums";
import { answerReply, finishPost, updateProof, type FormState } from "@/lib/lost-found/actions";

function ErrorLine({ state }: { state: FormState }) {
  return state?.error ? (
    <p role="alert" className="text-sm text-destructive">
      {state.error}
    </p>
  ) : null;
}

const confirmFirst = (question: string) => (e: React.FormEvent) => {
  if (!window.confirm(question)) e.preventDefault();
};

/** Yes / no for the person whose turn it is: the owner checking a find, or the finder checking the proof. */
export function AnswerButtons({ replyId, asFinder }: { replyId: string; asFinder: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(answerReply, undefined);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {asFinder
          ? "If the proof fits the item, confirm. You'll both see each other's number."
          : "Say yes only if their details really fit. They will then see your private detail and can confirm to see your number."}
      </p>
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="id" value={replyId} />
          <input type="hidden" name="answer" value="yes" />
          <Button type="submit" size="lg" disabled={pending} className="px-4 shadow-glow-pink">
            {asFinder ? "It matches, share numbers" : "That's mine"}
          </Button>
        </form>
        <form action={action} onSubmit={confirmFirst("Say this isn't a match? This can't be undone.")}>
          <input type="hidden" name="id" value={replyId} />
          <input type="hidden" name="answer" value="no" />
          <Button type="submit" size="lg" variant="outline" disabled={pending} className="px-4">
            {asFinder ? "Doesn't match" : "Not mine"}
          </Button>
        </form>
      </div>
      <ErrorLine state={state} />
    </div>
  );
}

/** The poster's controls: returned / reopen after a match, close any time before that. */
export function PostControls({ postId, status }: { postId: string; status: LostFoundPostStatus }) {
  const [state, action, pending] = useActionState<FormState, FormData>(finishPost, undefined);
  const button = (outcome: string, label: string, variant: "default" | "outline" | "ghost", question?: string) => (
    <form action={action} onSubmit={question ? confirmFirst(question) : undefined}>
      <input type="hidden" name="id" value={postId} />
      <input type="hidden" name="outcome" value={outcome} />
      <Button type="submit" variant={variant} disabled={pending}>
        {label}
      </Button>
    </form>
  );
  if (status !== "OPEN" && status !== "MATCHED") return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "MATCHED" && button("returned", "Mark as returned", "default")}
        {status === "MATCHED" && button("reopen", "Reopen the post", "outline", "Reopen this post? The current match will be closed.")}
        {button("close", "Close post", "ghost", "Close this post? People won't be able to see it or reply any more.")}
      </div>
      <ErrorLine state={state} />
    </div>
  );
}

/** The owner's private detail, editable until someone replies. */
export function ProofForm({ postId, proofDetail }: { postId: string; proofDetail: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProof, undefined);
  return (
    <details>
      <summary className="cursor-pointer text-sm text-neon-cyan">Change it</summary>
      <form action={action} onReset={keepRefusedInput(state)} className="mt-3 space-y-2">
        <input type="hidden" name="id" value={postId} />
        <Label htmlFor="proofDetail">Private detail</Label>
        <Input id="proofDetail" name="proofDetail" defaultValue={proofDetail} required minLength={5} maxLength={300} />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <ErrorLine state={state} />
      </form>
    </details>
  );
}
