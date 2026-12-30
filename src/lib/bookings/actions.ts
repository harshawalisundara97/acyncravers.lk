"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole, requireUser } from "@/lib/auth/guards";
import type { PayhereForm } from "@/lib/checkout/payhere";
import { db } from "@/lib/db";
import { notifyBooking } from "@/lib/notifications/notify";
import { getCardCheckoutConfig, notifyUrl, siteUrl } from "@/lib/payhere/config";
import { visibleRentalWhere } from "@/lib/rentals/rules";
import { formatOrderDate } from "@/lib/orders/rules";
import { bookingDepositForm } from "./payhere";
import {
  DEPOSIT_HOLD_MINUTES,
  MAX_OPEN_REQUESTS,
  OPEN_STATUSES,
  STATUS_LABEL,
  canComplete,
  dateProblem,
  estimateCents,
  formatBookingNumber,
  hasActiveHold,
  rentalDays,
  takesBookings,
  takesBookingsSelect,
} from "./rules";
import { bookingAcceptSchema, bookingDeclineSchema, bookingIdSchema, bookingNumberSchema, bookingQuoteSchema, bookingRequestSchema } from "./schemas";
import { availableFor, lockRentalRow } from "./server";

const text = (v: FormDataEntryValue | null, max = 2000) => (typeof v === "string" ? v.slice(0, max) : undefined);
const firstIssue = (issues: { message: string }[], fallback: string) => issues[0]?.message ?? fallback;
const PAUSED = "This shop or rental isn't taking bookings right now.";
const CHANGED = "This booking was just updated. Reload to see its current status.";
const holdMessage = (until: Date) => `The customer is paying the deposit by card right now (until ${formatOrderDate(until)}). Try again after that.`;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

// ---------- Customer ----------

export type RequestValues = Partial<Record<"startDate" | "endDate" | "quantity" | "contactName" | "contactPhone" | "location" | "note", string>>;
export type RequestState = { error?: string; values?: RequestValues } | undefined;

/**
 * Signed-in customer asks a shop for dates on a public rental. Checked: dates (tomorrow onwards,
 * ≤ 30 days), quantity free on those dates, not the customer's own shop, open-request cap.
 * Prices are snapshotted; the shop quotes the final price + deposit next.
 */
export async function requestBooking(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const rentalId = text(formData.get("rentalId"), 40);
  const user = await requireUser(typeof formData.get("returnTo") === "string" ? text(formData.get("returnTo"), 300) : "/rentals");
  const values: RequestValues = {
    startDate: text(formData.get("startDate"), 20),
    endDate: text(formData.get("endDate"), 20),
    quantity: text(formData.get("quantity"), 10),
    contactName: text(formData.get("contactName"), 100),
    contactPhone: text(formData.get("contactPhone"), 30),
    location: text(formData.get("location"), 250),
    note: text(formData.get("note"), 1100),
  };
  const parsed = bookingRequestSchema.safeParse({ rentalId, ...values });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues, "Check the booking details."), values };
  const input = parsed.data;

  const now = new Date();
  const problem = dateProblem(input.startDate, input.endDate, now);
  if (problem) return { error: problem, values };

  const rental = await db.rentalItem.findFirst({
    where: { ...visibleRentalWhere(now), id: input.rentalId },
    select: { id: true, name: true, quantity: true, dailyPriceCents: true, vendorId: true, vendor: { select: { userId: true } } },
  });
  if (!rental) return { error: "This rental is no longer available.", values };
  if (rental.vendor.userId === user.id) return { error: "You can't book a rental from your own shop.", values };
  if (input.quantity > rental.quantity) return { error: `The shop has ${rental.quantity} of these.`, values };

  const open = await db.rentalBooking.count({ where: { customerId: user.id, status: { in: [...OPEN_STATUSES] } } });
  if (open >= MAX_OPEN_REQUESTS) return { error: `You have ${open} open booking requests. Wait for replies or cancel one first.`, values };

  const free = await availableFor(rental, input.startDate, input.endDate, now);
  if (free < input.quantity) {
    return { error: free === 0 ? "It's already booked on those dates. Try other dates." : `Only ${free} free on those dates.`, values };
  }

  const days = rentalDays(input.startDate, input.endDate);
  let booking: { id: string; bookingNumber: string } | null = null;
  for (let attempt = 0; attempt < 3 && !booking; attempt++) {
    try {
      booking = await db.rentalBooking.create({
        data: {
          bookingNumber: formatBookingNumber(now, randomBytes(6)),
          rentalItemId: rental.id,
          vendorId: rental.vendorId,
          customerId: user.id,
          rentalName: rental.name,
          dailyPriceCents: rental.dailyPriceCents,
          quantity: input.quantity,
          startDate: input.startDate,
          endDate: input.endDate,
          days,
          estimateCents: estimateCents(rental.dailyPriceCents, days, input.quantity),
          contactName: input.contactName,
          contactPhone: input.contactPhone,
          location: input.location,
          note: input.note,
        },
        select: { id: true, bookingNumber: true },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error; // booking number clash: try another
    }
  }
  if (!booking) return { error: "Couldn't save the request. Please try again.", values };

  const id = booking.id;
  after(() => notifyBooking(id, "requested"));
  redirect(`/bookings/${booking.bookingNumber}`);
}

/** The signed-in customer's own booking by number. */
async function ownBooking(userId: string, bookingNumber: string) {
  return db.rentalBooking.findFirst({
    where: { bookingNumber, customerId: userId },
    select: {
      id: true,
      bookingNumber: true,
      status: true,
      quantity: true,
      startDate: true,
      endDate: true,
      quotedAt: true,
      depositCents: true,
      depositMethod: true,
      depositHoldUntil: true,
      rentalName: true,
      contactName: true,
      contactPhone: true,
      location: true,
      rentalItem: { select: { id: true, quantity: true } },
    },
  });
}

export type AcceptState = { error?: string; payhere?: PayhereForm; ok?: boolean } | undefined;

/**
 * Customer accepts the shop's quote. No deposit or "pay on delivery" → CONFIRMED now. PayHere →
 * the dates are held for 60 min and signed checkout fields come back; the notify confirms it.
 * Availability is re-checked under the rental-row lock, so two customers can't take the same items.
 */
export async function acceptQuote(_prev: AcceptState, formData: FormData): Promise<AcceptState> {
  const parsed = bookingAcceptSchema.safeParse({
    bookingNumber: text(formData.get("bookingNumber"), 40),
    quotedAt: text(formData.get("quotedAt"), 20),
    depositMethod: text(formData.get("depositMethod"), 20) || "ON_DELIVERY",
  });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues, "Check the details.") };
  const user = await requireUser(`/bookings/${parsed.data.bookingNumber}`);
  const booking = await ownBooking(user.id, parsed.data.bookingNumber);
  if (!booking) return { error: "Unknown booking." };
  if (booking.status !== "QUOTED" || booking.quotedAt?.getTime() !== parsed.data.quotedAt) return { error: CHANGED };

  const deposit = booking.depositCents ?? 0;
  const card = deposit > 0 && parsed.data.depositMethod === "PAYHERE";
  const config = card ? getCardCheckoutConfig() : null;
  if (card && !config) return { error: "Card payment isn't available right now. Choose pay on delivery." };
  if (card && !user.email) return { error: "Your account needs an email address for the PayHere receipt." };

  const now = new Date();
  const result = await db.$transaction(async (tx) => {
    await lockRentalRow(tx, booking.rentalItem.id);
    await tx.$queryRaw`SELECT id FROM "RentalBooking" WHERE id = ${booking.id} FOR UPDATE`;
    const fresh = await tx.rentalBooking.findUnique({
      where: { id: booking.id },
      select: { status: true, quotedAt: true, depositMethod: true, depositHoldUntil: true, rentalItem: { select: takesBookingsSelect } },
    });
    if (!fresh || fresh.status !== "QUOTED" || fresh.quotedAt?.getTime() !== parsed.data.quotedAt) return { error: CHANGED };
    if (!takesBookings(fresh.rentalItem)) return { error: PAUSED };
    if (!card && deposit > 0 && hasActiveHold(fresh, now)) {
      return { error: `A card payment for the deposit is still open (until ${formatOrderDate(fresh.depositHoldUntil!)}). Finish it, or choose pay on delivery after that.` };
    }
    const free = await availableFor(booking.rentalItem, booking.startDate, booking.endDate, now, { excludeBookingId: booking.id, client: tx });
    if (free < booking.quantity) return { error: "Sorry — those dates were just booked by someone else. Ask the shop about other dates." };

    if (card) {
      const holdUntil = new Date(now.getTime() + DEPOSIT_HOLD_MINUTES * 60_000);
      await tx.rentalBooking.update({ where: { id: booking.id }, data: { depositMethod: "PAYHERE", depositStatus: "PENDING", depositHoldUntil: holdUntil } });
      return { card: true as const };
    }
    await tx.rentalBooking.update({
      where: { id: booking.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: now,
        depositHoldUntil: null,
        depositMethod: deposit > 0 ? "ON_DELIVERY" : null,
        depositStatus: deposit > 0 ? "PENDING" : null,
      },
    });
    return { card: false as const };
  });
  if ("error" in result) return { error: result.error };

  if (result.card) {
    return {
      payhere: bookingDepositForm({
        config: config!,
        booking: { ...booking, depositCents: deposit },
        email: user.email!,
        siteUrl: siteUrl(),
        notifyUrl: notifyUrl(),
        now,
      }),
    };
  }
  after(() => notifyBooking(booking.id, "confirmed"));
  refresh();
  return { ok: true };
}

export type SimpleState = { error?: string; ok?: boolean } | undefined;

/** Customer withdraws a request or a quote before confirming. */
export async function cancelBooking(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const parsed = bookingNumberSchema.safeParse({ bookingNumber: text(formData.get("bookingNumber"), 40) });
  if (!parsed.success) return { error: "Unknown booking." };
  const user = await requireUser(`/bookings/${parsed.data.bookingNumber}`);
  const booking = await ownBooking(user.id, parsed.data.bookingNumber);
  if (!booking) return { error: "Unknown booking." };
  if (!(OPEN_STATUSES as readonly string[]).includes(booking.status)) {
    return { error: `A booking that is "${STATUS_LABEL[booking.status]}" can't be cancelled here. Contact the shop.` };
  }
  const now = new Date();
  const { count } = await db.rentalBooking.updateMany({
    where: { id: booking.id, status: booking.status },
    data: { status: "CANCELLED", closedAt: now, depositHoldUntil: null },
  });
  if (count !== 1) return { error: CHANGED };
  after(() => notifyBooking(booking.id, "cancelled"));
  refresh();
  return { ok: true };
}

// ---------- Shop ----------

/** One of the signed-in vendor's own bookings. */
async function shopBooking(userId: string, id: string) {
  return db.rentalBooking.findFirst({
    where: { id, vendor: { userId } },
    select: { id: true, status: true, startDate: true, depositCents: true, depositMethod: true, depositStatus: true, depositHoldUntil: true, rentalItem: { select: takesBookingsSelect } },
  });
}

/** Shop sends (or changes) the quote: final price + deposit. Not while the customer is paying by card. */
export async function quoteBooking(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const user = await requireRole(["VENDOR"], "/vendor/bookings");
  const parsed = bookingQuoteSchema.safeParse({
    id: text(formData.get("id"), 40),
    finalPrice: text(formData.get("finalPrice"), 20),
    deposit: text(formData.get("deposit"), 20),
    vendorNote: text(formData.get("vendorNote"), 600),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues, "Check the quote.") };
  const booking = await shopBooking(user.id, parsed.data.id);
  if (!booking) return { error: "Unknown booking." };
  if (!(OPEN_STATUSES as readonly string[]).includes(booking.status)) {
    return { error: `A booking that is "${STATUS_LABEL[booking.status]}" can't be quoted.` };
  }
  if (!takesBookings(booking.rentalItem)) return { error: "You can't quote while your shop is suspended or this rental is hidden." };
  const now = new Date();
  if (hasActiveHold(booking, now)) return { error: holdMessage(booking.depositHoldUntil!) };

  const { count } = await db.rentalBooking.updateMany({
    where: { id: booking.id, status: booking.status, OR: [{ depositHoldUntil: null }, { depositHoldUntil: { lte: now } }] },
    data: {
      status: "QUOTED",
      finalPriceCents: parsed.data.finalPrice,
      depositCents: parsed.data.deposit,
      vendorNote: parsed.data.vendorNote,
      quotedAt: now,
      depositMethod: null,
      depositStatus: null,
      depositHoldUntil: null,
    },
  });
  if (count !== 1) return { error: CHANGED };
  after(() => notifyBooking(booking.id, "quoted"));
  refresh();
  return { ok: true };
}

/** Shop declines a request or withdraws its quote (with a reason for the customer). */
export async function declineBooking(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const user = await requireRole(["VENDOR"], "/vendor/bookings");
  const parsed = bookingDeclineSchema.safeParse({ id: text(formData.get("id"), 40), reason: text(formData.get("reason"), 400) });
  if (!parsed.success) return { error: firstIssue(parsed.error.issues, "Check the details.") };
  const booking = await shopBooking(user.id, parsed.data.id);
  if (!booking) return { error: "Unknown booking." };
  if (!(OPEN_STATUSES as readonly string[]).includes(booking.status)) {
    return { error: `A booking that is "${STATUS_LABEL[booking.status]}" can't be declined.` };
  }
  const now = new Date();
  if (hasActiveHold(booking, now)) return { error: holdMessage(booking.depositHoldUntil!) };
  const { count } = await db.rentalBooking.updateMany({
    where: { id: booking.id, status: booking.status, OR: [{ depositHoldUntil: null }, { depositHoldUntil: { lte: now } }] },
    data: { status: "DECLINED", declineReason: parsed.data.reason, closedAt: now, depositHoldUntil: null },
  });
  if (count !== 1) return { error: CHANGED };
  after(() => notifyBooking(booking.id, "declined"));
  refresh();
  return { ok: true };
}

/** Shop collected a pay-on-delivery deposit. */
export async function markDepositReceived(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const user = await requireRole(["VENDOR"], "/vendor/bookings");
  const parsed = bookingIdSchema.safeParse({ id: text(formData.get("id"), 40) });
  if (!parsed.success) return { error: "Unknown booking." };
  const booking = await shopBooking(user.id, parsed.data.id);
  if (!booking) return { error: "Unknown booking." };
  if (!["CONFIRMED", "COMPLETED"].includes(booking.status) || booking.depositMethod !== "ON_DELIVERY" || booking.depositStatus !== "PENDING") {
    return { error: "There is no deposit to collect on this booking." };
  }
  const { count } = await db.rentalBooking.updateMany({
    where: { id: booking.id, depositMethod: "ON_DELIVERY", depositStatus: "PENDING" },
    data: { depositStatus: "PAID" },
  });
  if (count !== 1) return { error: CHANGED };
  refresh();
  return { ok: true };
}

/** Shop marks a confirmed booking completed (from its start date on). */
export async function completeBooking(_prev: SimpleState, formData: FormData): Promise<SimpleState> {
  const user = await requireRole(["VENDOR"], "/vendor/bookings");
  const parsed = bookingIdSchema.safeParse({ id: text(formData.get("id"), 40) });
  if (!parsed.success) return { error: "Unknown booking." };
  const booking = await shopBooking(user.id, parsed.data.id);
  if (!booking) return { error: "Unknown booking." };
  const now = new Date();
  if (!canComplete(booking, now)) {
    return { error: booking.status === "CONFIRMED" ? "You can mark it completed from the start date." : `A booking that is "${STATUS_LABEL[booking.status]}" can't be completed.` };
  }
  const { count } = await db.rentalBooking.updateMany({
    where: { id: booking.id, status: "CONFIRMED" },
    data: { status: "COMPLETED", completedAt: now },
  });
  if (count !== 1) return { error: CHANGED };
  after(() => notifyBooking(booking.id, "completed"));
  refresh();
  return { ok: true };
}
