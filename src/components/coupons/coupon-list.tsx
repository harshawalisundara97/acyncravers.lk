import { couponStatus, couponValueLabel, formatExpiry, type CouponRow } from "@/lib/coupons/rules";
import { cn } from "@/lib/utils";
import { CouponToggle, type CouponScope } from "./coupon-form";

export type CouponListItem = CouponRow & { shopName?: string | null };

const STATUS_TONE = {
  active: "text-primary",
  inactive: "text-muted-foreground",
  expired: "text-muted-foreground",
  "used up": "text-neon-lime",
} as const;

/** Coupons with value, scope, expiry, uses and status; each can be switched off/on. */
export function CouponList({ coupons, scope, now }: { coupons: CouponListItem[]; scope: CouponScope; now: Date }) {
  if (coupons.length === 0) return <p className="text-muted-foreground">No coupons yet.</p>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {coupons.map((c) => {
        const status = couponStatus(c, now);
        return (
          <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="break-all font-mono font-semibold">{c.code}</p>
              <p className="text-sm">
                {couponValueLabel(c.type, c.value)}
                {scope === "admin" && (
                  <span className="text-muted-foreground"> · {c.vendorId ? `shop: ${c.shopName ?? "unknown"}` : "all shops"}</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {c.expiresAt ? `Until ${formatExpiry(c.expiresAt)}` : "No expiry"} · used {c.usedCount}
                {c.usageLimit !== null ? ` of ${c.usageLimit}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className={cn("inline-block text-sm font-medium first-letter:uppercase", STATUS_TONE[status])}>{status}</span>
              <CouponToggle scope={scope} id={c.id} active={c.isActive} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
