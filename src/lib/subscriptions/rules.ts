import type { SubscriptionStatus } from "@/generated/prisma/enums";

/** Days a shop stays public after the paid period ends (owner, 2026-11-25). */
export const GRACE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Statuses that can keep a shop public (subject to the period end + grace). */
export const LIVE_STATUSES = ["ACTIVE", "PAST_DUE"] as const satisfies SubscriptionStatus[];

function isLiveStatus(status: SubscriptionStatus): boolean {
  return (LIVE_STATUSES as readonly SubscriptionStatus[]).includes(status);
}

/** Same day next month (UTC); clamps to the month's last day (Jan 31 → Feb 28/29). */
export function addMonths(date: Date, months = 1): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** Last moment a subscription keeps the shop public: period end + grace. */
export function graceEnd(periodEnd: Date): Date {
  return new Date(periodEnd.getTime() + GRACE_DAYS * DAY_MS);
}

/** Paid periods ending after this cutoff still count (period end > now − grace). */
export function visibilityCutoff(now: Date): Date {
  return new Date(now.getTime() - GRACE_DAYS * DAY_MS);
}

type SubLike = { status: SubscriptionStatus; currentPeriodEnd: Date | null };

/** Whether a subscription keeps its shop public right now (independent of the daily cron). */
export function isSubscriptionLive(sub: SubLike, now: Date): boolean {
  return isLiveStatus(sub.status) && sub.currentPeriodEnd !== null && sub.currentPeriodEnd > visibilityCutoff(now);
}

/**
 * Status the daily cron moves a subscription to: ACTIVE → PAST_DUE once the period ends,
 * then → EXPIRED after the grace period. Other statuses are left alone.
 */
export function nextStatus(sub: SubLike, now: Date): SubscriptionStatus {
  if (!isLiveStatus(sub.status) || !sub.currentPeriodEnd) return sub.status;
  if (sub.currentPeriodEnd <= visibilityCutoff(now)) return "EXPIRED";
  if (sub.currentPeriodEnd <= now) return "PAST_DUE";
  return sub.status;
}

/**
 * Period a verified payment buys: one month from the current period end while that is still
 * in the future (early renewal keeps the remaining days), otherwise one month from now.
 */
export function paidPeriod(currentPeriodEnd: Date | null, now: Date): { start: Date; end: Date } {
  const start = currentPeriodEnd && currentPeriodEnd > now ? currentPeriodEnd : now;
  return { start, end: addMonths(start) };
}

/** Prisma `where` for vendors whose shop is public: approved with a live subscription. */
export function visibleVendorWhere(now: Date) {
  return {
    status: "APPROVED" as const,
    subscriptions: {
      some: {
        status: { in: [...LIVE_STATUSES] },
        currentPeriodEnd: { gt: visibilityCutoff(now) },
      },
    },
  };
}

/** Prisma `where` for publicly visible products: active, not hidden by an admin, from a visible vendor. */
export function visibleProductWhere(now: Date) {
  return { status: "ACTIVE" as const, hiddenAt: null, vendor: visibleVendorWhere(now) };
}

export type ProductAllowance = { max: number; used: number; remaining: number };

/** Products a vendor may still create. No live plan → max 0. */
export function productAllowance(maxProducts: number | null, used: number): ProductAllowance {
  const max = Math.max(0, maxProducts ?? 0);
  return { max, used, remaining: Math.max(0, max - used) };
}

/** Integer LKR cents → "LKR 1,500.00". */
export function formatLkr(cents: number): string {
  return `LKR ${(cents / 100).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * What the vendor can do with a bank slip, given their latest subscription and whether a slip
 * is already under review. Plan changes are only allowed when nothing is live (out of T-06 scope).
 */
export type SlipGate =
  | { ok: true; mode: "new" | "reuse" | "renew" }
  | { ok: false; error: string };

export function slipGate(
  latest: (SubLike & { planId: string }) | null,
  planId: string,
  hasPendingPayment: boolean,
  now: Date,
): SlipGate {
  if (hasPendingPayment) return { ok: false, error: "A payment slip is already waiting for review." };
  if (!latest || latest.status === "EXPIRED" || latest.status === "CANCELLED") return { ok: true, mode: "new" };
  if (latest.status === "PENDING") return { ok: true, mode: "reuse" };
  if (!isSubscriptionLive(latest, now)) return { ok: true, mode: "new" };
  if (latest.planId !== planId) {
    return { ok: false, error: "Renew your current plan; plan changes are not available yet." };
  }
  return { ok: true, mode: "renew" };
}
