import "server-only";
import type { db } from "@/lib/db";
import type { CouponRow } from "./rules";

type CouponClient = Pick<typeof db, "coupon">;

const COUPON_SELECT = {
  id: true,
  code: true,
  vendorId: true,
  type: true,
  value: true,
  expiresAt: true,
  usageLimit: true,
  usedCount: true,
  isActive: true,
} as const;

/** Look up a coupon by its (already normalised, upper-case) code. */
export function loadCoupon(client: CouponClient, code: string): Promise<CouponRow | null> {
  return client.coupon.findUnique({ where: { code }, select: COUPON_SELECT });
}

/**
 * Take one use of a coupon inside the order transaction. The update only matches while the
 * coupon is still active, unexpired and under its limit (Postgres re-checks the WHERE after a
 * concurrent update commits), so two buyers racing for the last use can't both get it.
 */
export async function claimCouponUse(client: CouponClient, coupon: CouponRow, now: Date): Promise<boolean> {
  const { count } = await client.coupon.updateMany({
    where: {
      id: coupon.id,
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}),
    },
    data: { usedCount: { increment: 1 } },
  });
  return count === 1;
}
