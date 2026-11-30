import type { CouponType } from "@/generated/prisma/enums";

/** A coupon as read from the DB (T-18). `vendorId` null = admin-wide. FIXED `value` is in LKR cents. */
export type CouponRow = {
  id: string;
  code: string;
  vendorId: string | null;
  type: CouponType;
  value: number;
  expiresAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
};

export const COUPON_CODE_PATTERN = /^[A-Z0-9-]{3,20}$/;

/** Codes are case-insensitive: stored and compared upper-case. */
export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Why a coupon can't be used right now (null = usable), whatever the cart holds. */
export function couponUnusableReason(coupon: CouponRow, now: Date): string | null {
  return UNUSABLE_MESSAGE[couponStatus(coupon, now)];
}

/** Discount on one subtotal: percent rounds down to the cent; never more than the subtotal. */
export function discountOn(type: CouponType, value: number, subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  const raw = type === "PERCENT" ? Math.floor((subtotalCents * value) / 100) : value;
  return Math.max(0, Math.min(raw, subtotalCents));
}

/**
 * Split a fixed amount over shop parts in proportion to their subtotals. Each part gets its
 * floor share; the cents left over go to the parts with the largest remainders (then in order),
 * so the shares always add up to exactly `min(amount, total)` and no part exceeds its subtotal.
 */
export function splitFixed(amountCents: number, subtotals: number[]): number[] {
  const total = subtotals.reduce((s, n) => s + n, 0);
  if (total <= 0 || amountCents <= 0) return subtotals.map(() => 0);
  const amount = Math.min(amountCents, total);
  const shares = subtotals.map((sub) => Math.floor((amount * sub) / total));
  let left = amount - shares.reduce((s, n) => s + n, 0);
  const order = subtotals
    .map((sub, i) => ({ i, rem: (amount * sub) % total }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left === 0) break;
    if (shares[i] < subtotals[i]) {
      shares[i] += 1;
      left -= 1;
    }
  }
  return shares;
}

type Part = { vendorId: string; subtotalCents: number };

/**
 * Discount per shop part (same order as `parts`), or null when the coupon doesn't apply to this
 * cart. A shop coupon discounts only that shop's part; an admin coupon covers every part
 * (percent per part, fixed split by subtotal).
 */
export function allocateDiscount(coupon: Pick<CouponRow, "vendorId" | "type" | "value">, parts: Part[]): number[] | null {
  if (parts.length === 0) return null;
  if (coupon.vendorId !== null) {
    if (!parts.some((p) => p.vendorId === coupon.vendorId)) return null;
    return parts.map((p) => (p.vendorId === coupon.vendorId ? discountOn(coupon.type, coupon.value, p.subtotalCents) : 0));
  }
  if (coupon.type === "PERCENT") return parts.map((p) => discountOn("PERCENT", coupon.value, p.subtotalCents));
  return splitFixed(coupon.value, parts.map((p) => p.subtotalCents));
}

/** "10% off" / "LKR 500.00 off". */
export function couponValueLabel(type: CouponType, value: number): string {
  if (type === "PERCENT") return `${value}% off`;
  return `LKR ${(value / 100).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} off`;
}

export type CouponStatus = "active" | "inactive" | "expired" | "used up";

const UNUSABLE_MESSAGE: Record<CouponStatus, string | null> = {
  active: null,
  inactive: "This coupon is no longer active.",
  expired: "This coupon has expired.",
  "used up": "This coupon has been fully used.",
};

/** Status shown in the admin / vendor coupon lists. */
export function couponStatus(coupon: CouponRow, now: Date): CouponStatus {
  if (!coupon.isActive) return "inactive";
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime()) return "expired";
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return "used up";
  return "active";
}

/** An expiry date "YYYY-MM-DD" means the code works until the end of that day, Sri Lanka time. */
export function expiryFromDate(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T23:59:59.999+05:30`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject dates that roll over (e.g. 2026-02-30).
  const back = new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return back === date ? d : null;
}

/** Expiry shown to admins/vendors, e.g. "31 Dec 2026" (the last day it works). */
export function formatExpiry(d: Date): string {
  return d.toLocaleDateString("en-LK", { timeZone: "Asia/Colombo", dateStyle: "medium" });
}
