import type { LostFoundKind, LostFoundPostStatus } from "@/generated/prisma/enums";
import type { PostForViewer } from "@/lib/lost-found/queries";
import { replyStatusText, whoIsFinder } from "@/lib/lost-found/rules";
import { formatOrderDate } from "@/lib/orders/rules";
import { AnswerButtons } from "./post-actions";

/** One private reply, as its poster or its author sees it (already filtered by `replyView`). */
export function ReplyCard({ reply, kind, postStatus }: { reply: PostForViewer["replies"][number]; kind: LostFoundKind; postStatus: LostFoundPostStatus }) {
  return (
    <article className={`space-y-3 rounded-xl border bg-card p-4 ${reply.myTurn ? "border-neon-pink" : reply.phone ? "border-neon-lime" : "border-border"}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-heading text-base font-semibold">{reply.side === "poster" ? reply.otherName : "Your reply"}</h3>
        <p className="text-xs text-muted-foreground">{formatOrderDate(reply.createdAt)}</p>
      </header>
      <p className={`text-sm font-medium ${reply.myTurn ? "text-neon-pink" : reply.status === "MATCHED" ? "text-neon-lime" : "text-muted-foreground"}`}>
        {replyStatusText(kind, reply, postStatus)}
      </p>
      <p className="text-sm break-words whitespace-pre-line">{reply.message}</p>
      {reply.photoUrl && (
        // Short-lived signed link to a private photo, so it can't go through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={reply.photoUrl} alt="Photo sent with this reply" className="max-h-64 rounded-md border border-border object-contain" />
      )}
      {reply.proof && (
        <div className="rounded-lg border border-neon-cyan/50 p-3 text-sm">
          <p className="text-muted-foreground">{reply.otherName}&apos;s private detail</p>
          <p className="mt-1 break-words">{reply.proof}</p>
        </div>
      )}
      {reply.phone && (
        <div className="rounded-lg border border-neon-lime/50 p-3 text-sm">
          <p>
            Call {reply.otherName}:{" "}
            <a href={`tel:${reply.phone}`} className="font-medium text-neon-lime hover:underline">
              {reply.phone}
            </a>
          </p>
          <p className="mt-1 text-muted-foreground">Meet in a public place and never pay first.</p>
        </div>
      )}
      {reply.myTurn && <AnswerButtons replyId={reply.id} asFinder={whoIsFinder(kind) === reply.side} />}
    </article>
  );
}
