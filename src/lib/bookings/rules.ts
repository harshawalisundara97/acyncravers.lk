import type { RentalBookingStatus, VendorStatus } from "@/generated/prisma/enums";
import { formatOrderNumber } from "@/lib/checkout/rules";

/**
 * Rental booking lifecycle (T-21): the customer requests dates → the shop quotes the final price +
 * deposit (and may re-quote) → the customer accepts (deposit by PayHere or on delivery) → CONFIRMED →
 * the shop marks it COMPLETED after the rental. The shop can decline and the customer can cancel
 * until it is confirmed. COMPLETED, DECLINED and CANCELLED are final.
 */
export const BOOKING_STATUSES = ["REQUESTED", "QUOTED", "CONFIRMED", "COMPLETED", "DECLINED", "CANCELLED"] as const;

export const OPEN_STATUSES = ["REQUESTED", "QUOTED"] as const satisfies RentalBookingStatus[];

/** Longest booking, how far ahead dates can be requested, and open requests per customer. */
export const MAX_BOOKING_DAYS = 30;
export const MAX_DAYS_AHEAD = 365;
export const MAX_OPEN_REQUESTS = 10;
/** A PayHere deposit checkout holds the dates this long (then they are free again; the quote stays). */
export const DEPOSIT_HOLD_MINUTES = 60;

const DAY = 24 * 60 * 60 * 1000;
const SL_OFFSET_MS = 330 * 60 * 1000; // Sri Lanka is UTC+05:30, no DST

export const STATUS_LABEL: Record<RentalBookingStatus, string> = {
  REQUESTED: "Requested",
  QUOTED: "Quoted",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

export const STATUS_TONE: Record<RentalBookingStatus, string> = {
  REQUESTED: "text-neon-lime",
  QUOTED: "text-neon-cyan",
  CONFIRMED: "text-neon-violet",
  COMPLETED: "text-primary",
  DECLINED: "text-destructive",
  CANCELLED: "text-destructive",
};

/** "RNT-261130-7K3QXM": like order numbers, with a rental prefix. */
export function formatBookingNumber(now: Date, randomBytes: Uint8Array): string {
  return formatOrderNumber(now, randomBytes).replace(/^ACR-/, "RNT-");
}

/** Today's date in Sri Lanka as a date at UTC midnight (how `@db.Date` values come back). */
export function sriLankaToday(now: Date): Date {
  const sl = new Date(now.getTime() + SL_OFFSET_MS);
  return new Date(Date.UTC(sl.getUTCFullYear(), sl.getUTCMonth(), sl.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

/** `<input type="date">` value ("2026-12-31") → date at UTC midnight, or null (rolled-over dates too). */
export function parseDateInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const date = new Date(`${m[0]}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && toDateInput(date) === m[0] ? date : null;
}

/** Date (UTC midnight) → "2026-12-31". */
export function toDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Inclusive day count: the same start and end date is a 1-day booking. */
export function rentalDays(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / DAY) + 1;
}

/** Earliest start date a customer can request (tomorrow, Sri Lanka time). */
export function earliestStart(now: Date): Date {
  return addDays(sriLankaToday(now), 1);
}

/** Why the dates can't be requested, or null when they are fine. */
export function dateProblem(start: Date, end: Date, now: Date): string | null {
  const earliest = earliestStart(now);
  if (start < earliest) return "Pick a start date from tomorrow onwards.";
  if (start > addDays(sriLankaToday(now), MAX_DAYS_AHEAD)) return `Pick a start date within the next ${MAX_DAYS_AHEAD} days.`;
  if (end < start) return "The end date must be on or after the start date.";
  if (rentalDays(start, end) > MAX_BOOKING_DAYS) return `A booking can be at most ${MAX_BOOKING_DAYS} days.`;
  return null;
}

/** Listed-price estimate: daily price × days × quantity (the shop quotes the final price). */
export function estimateCents(dailyPriceCents: number, days: number, quantity: number): number {
  return dailyPriceCents * days * quantity;
}

/** Suggested deposit for a quote: the rental's listed deposit per item × quantity. */
export function suggestedDepositCents(depositCents: number, quantity: number): number {
  return depositCents * quantity;
}

/**
 * Bookings that take stock for their dates: CONFIRMED ones, plus quoted ones whose PayHere deposit
 * checkout is still open (held). Overlapping `start..end` (inclusive).
 */
export function occupyingBookingWhere(rentalItemId: string, start: Date, end: Date, now: Date, excludeId?: string) {
  return {
    rentalItemId,
    ...(excludeId ? { id: { not: excludeId } } : {}),
    startDate: { lte: end },
    endDate: { gte: start },
    OR: [{ status: "CONFIRMED" as const }, { status: "QUOTED" as const, depositMethod: "PAYHERE" as const, depositHoldUntil: { gt: now } }],
  };
}

/** Most items booked on any single day of `start..end` (bookings that don't overlap a day don't count on it). */
export function peakBooked(bookings: { startDate: Date; endDate: Date; quantity: number }[], start: Date, end: Date): number {
  let peak = 0;
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const booked = bookings.reduce((sum, b) => (b.startDate <= day && b.endDate >= day ? sum + b.quantity : sum), 0);
    peak = Math.max(peak, booked);
  }
  return peak;
}

/** How many items are still free on every day of the range. */
export function availableQuantity(total: number, bookings: { startDate: Date; endDate: Date; quantity: number }[], start: Date, end: Date): number {
  return Math.max(0, total - peakBooked(bookings, start, end));
}

/** Whether a PayHere deposit checkout for this booking is open right now. */
export function hasActiveHold(b: { depositMethod: string | null; depositHoldUntil: Date | null }, now: Date): boolean {
  return b.depositMethod === "PAYHERE" && !!b.depositHoldUntil && b.depositHoldUntil > now;
}

/** "12 Dec 2026" or "12 – 14 Dec 2026" style range (dates are calendar days, shown as stored). */
export function formatDateRange(start: Date, end: Date): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-LK", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  return start.getTime() === end.getTime() ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

export function daysLabel(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** Deposit state in words for both sides. */
export function depositLabel(b: { depositCents: number | null; depositMethod: string | null; depositStatus: string | null }): string {
  if (!b.depositCents) return "No deposit";
  if (b.depositStatus === "PAID") return b.depositMethod === "PAYHERE" ? "Paid by card" : "Received by the shop";
  if (b.depositMethod === "ON_DELIVERY") return "Pay on delivery";
  if (b.depositMethod === "PAYHERE") return "Awaiting card payment";
  return "Not paid yet";
}

export function parseBookingStatus(value: string | string[] | undefined): RentalBookingStatus | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return (BOOKING_STATUSES as readonly string[]).includes(v ?? "") ? (v as RentalBookingStatus) : undefined;
}

/** Whether the shop can mark the booking completed (confirmed, and the rental has started). */
export function canComplete(b: { status: RentalBookingStatus; startDate: Date }, now: Date): boolean {
  return b.status === "CONFIRMED" && b.startDate <= sriLankaToday(now);
}

/** What `takesBookings` needs to know about a booking's rental. */
export const takesBookingsSelect = { hiddenAt: true, vendor: { select: { status: true } } } as const;

/** No new quotes or confirmations while an admin has the rental hidden or the shop suspended. */
export function takesBookings(rental: { hiddenAt: Date | null; vendor: { status: VendorStatus } }): boolean {
  return rental.hiddenAt === null && rental.vendor.status !== "SUSPENDED";
}
