import type { LostFoundKind } from "@/generated/prisma/enums";
import { KIND_LABEL } from "@/lib/lost-found/rules";
import { cn } from "@/lib/utils";

export function KindBadge({ kind, className }: { kind: LostFoundKind; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full border bg-background/80 px-2.5 py-0.5 text-xs font-semibold",
        kind === "LOST" ? "border-neon-pink text-neon-pink" : "border-neon-lime text-neon-lime",
        className,
      )}
    >
      {KIND_LABEL[kind]}
    </span>
  );
}
