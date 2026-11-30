import "server-only";
import { classifyOrderNotify } from "@/lib/checkout/payhere";
import { db } from "@/lib/db";
import { parseAmountCents } from "@/lib/payhere/hash";
import { bookingIdFromPayhereId } from "./payhere";
import { availableQuantity, occupyingBookingWhere } from "./rules";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
type Client = Pick<Tx, "rentalBooking">;

/** Serialises confirmations / holds for one rental so two bookings can't take the same items. */
export async function lockRentalRow(tx: Pick<Tx, "$queryRaw">, rentalItemId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "RentalItem" WHERE id = ${rentalItemId} FOR UPDATE`;
}

/** Items of a rental still free on every day of `start..end` (confirmed + held bookings count). */
export async function availableFor(
  rental: { id: string; quantity: number },
  start: Date,
  end: Date,
  now: Date,
  options: { excludeBookingId?: string; client?: Client } = {},
): Promise<number> {
  const client = options.client ?? db;
  const bookings = await client.rentalBooking.findMany({
    where: occupyingBookingWhere(rental.id, start, end, now, options.excludeBookingId),
    select: { startDate: true, endDate: true, quantity: true },
  });
  return availableQuantity(rental.quantity, bookings, start, end);
}

export type BookingNotifyOutcome =
  | { outcome: "paid"; bookingId: string }
  | { outcome: "paid-late" | "duplicate" | "released" | "ignored"; bookingId?: string };

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * Applies a PayHere notification for a rental deposit whose `md5sig` was ALREADY verified.
 * Paid (status 2, LKR, exactly the quoted deposit) on a QUOTED booking with a PayHere deposit →
 * CONFIRMED + deposit PAID (idempotent by payment id), if the items are still free (they are while
 * the hold lasts). Cancelled/failed → the hold is dropped (the quote stays, the customer can retry).
 * A payment for a booking that was meanwhile cancelled/declined/re-quoted or whose dates were
 * taken is recorded (deposit PAID + ref) but logged for a manual refund.
 */
export async function applyBookingPayhereNotify(fields: Record<string, string | undefined>, now: Date): Promise<BookingNotifyOutcome> {
  const bookingId = bookingIdFromPayhereId(fields.order_id ?? "");
  if (!bookingId) return { outcome: "ignored" };
  const event = classifyOrderNotify(fields, parseAmountCents);
  if (event.kind === "ignore") {
    console.warn(`[payhere] deposit notify ignored (${event.reason}) for booking ${bookingId}`);
    return { outcome: "ignored", bookingId };
  }

  try {
    return await db.$transaction(async (tx): Promise<BookingNotifyOutcome> => {
      const head = await tx.rentalBooking.findUnique({ where: { id: bookingId }, select: { rentalItemId: true } });
      if (!head) {
        console.warn(`[payhere] deposit notify for missing booking ${bookingId}`);
        return { outcome: "ignored", bookingId };
      }
      // Same lock order as accepting a quote: rental row first, then the booking row.
      await lockRentalRow(tx, head.rentalItemId);
      await tx.$queryRaw`SELECT id FROM "RentalBooking" WHERE id = ${bookingId} FOR UPDATE`;
      const b = await tx.rentalBooking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          bookingNumber: true,
          status: true,
          quantity: true,
          startDate: true,
          endDate: true,
          depositCents: true,
          depositMethod: true,
          depositStatus: true,
          payhereRef: true,
          rentalItem: { select: { id: true, quantity: true } },
        },
      });
      if (!b) return { outcome: "ignored", bookingId };

      if (event.kind === "failed") {
        if (b.status !== "QUOTED" || b.depositMethod !== "PAYHERE" || b.depositStatus !== "PENDING") return { outcome: "ignored", bookingId };
        await tx.rentalBooking.update({ where: { id: b.id }, data: { depositHoldUntil: null } });
        return { outcome: "released", bookingId };
      }

      if (b.payhereRef === event.paymentId) return { outcome: "duplicate", bookingId };
      if (b.depositStatus === "PAID" || b.depositStatus === "REFUNDED") {
        console.error(`[payhere] second deposit payment ${event.paymentId} for booking ${b.bookingNumber} — refund by hand`);
        return { outcome: "duplicate", bookingId };
      }
      if (event.amountCents !== b.depositCents) {
        console.error(`[payhere] deposit ${event.amountCents} ≠ quoted ${b.depositCents} for booking ${b.bookingNumber} — refund by hand`);
        return { outcome: "ignored", bookingId };
      }

      const paid = { depositStatus: "PAID" as const, payhereRef: event.paymentId, depositHoldUntil: null };
      const confirmable =
        b.status === "QUOTED" &&
        b.depositMethod === "PAYHERE" &&
        (await availableFor(b.rentalItem, b.startDate, b.endDate, now, { excludeBookingId: b.id, client: tx })) >= b.quantity;
      if (!confirmable) {
        await tx.rentalBooking.update({ where: { id: b.id }, data: paid });
        console.error(`[payhere] deposit for booking ${b.bookingNumber} paid but it can't be confirmed (${b.status}) — refund or sort out by hand`);
        return { outcome: "paid-late", bookingId };
      }
      await tx.rentalBooking.update({ where: { id: b.id }, data: { ...paid, status: "CONFIRMED", confirmedAt: now } });
      return { outcome: "paid", bookingId };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { outcome: "duplicate", bookingId };
    throw error;
  }
}
