import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only star display; the number is announced via the label. */
export function StarRating({ value, className, size = "size-4" }: { value: number; className?: string; size?: string }) {
  const rounded = Math.round(value);
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} className={cn("inline-flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(size, n <= rounded ? "fill-neon-lime text-neon-lime" : "text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}
