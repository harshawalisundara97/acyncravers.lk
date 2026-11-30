import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingSummary, bookingSummarySelect } from "@/components/bookings/booking-summary";
import { VendorBookingActions } from "@/components/bookings/vendor-booking-actions";
import { requireRole } from "@/lib/auth/guards";
import { canComplete, estimateCents, hasActiveHold, suggestedDepositCents } from "@/lib/bookings/rules";
import { db } from "@/lib/db";
import { formatOrderDate } from "@/lib/orders/rules";
import { requestNow } from "@/lib/storefront/queries";

export const metadata: Metadata = { title: "Booking" };

/** One of the vendor's bookings: customer request, quote / decline, deposit, completion. */
export default function VendorBookingPage({ params }: PageProps<"/vendor/bookings/[id]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <Link href="/vendor/bookings" className="text-sm text-neon-cyan hover:underline">
        ← Bookings
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Booking params={params} />
      </Suspense>
    </div>
  );
}

async function Booking({ params }: Pick<PageProps<"/vendor/bookings/[id]">, "params">) {
  const { id } = await params;
  const user = await requireRole(["VENDOR"], `/vendor/bookings/${id}`);
  const booking = await db.rentalBooking.findFirst({
    where: { id, vendor: { userId: user.id } },
    select: {
      ...bookingSummarySelect,
      id: true,
      dailyPriceCents: true,
      contactName: true,
      contactPhone: true,
      location: true,
      note: true,
      createdAt: true,
      depositHoldUntil: true,
      customer: { select: { email: true } },
      rentalItem: { select: { depositCents: true, quantity: true } },
    },
  });
  if (!booking) notFound();
  const now = await requestNow();
  const held = hasActiveHold(booking, now);

  return (
    <div className="mt-4 flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold tracking-tight md:text-3xl">Booking {booking.bookingNumber}</h1>
      <BookingSummary b={booking} />
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-heading text-base font-semibold">Customer</h2>
        <p className="mt-2">
          {booking.contactName} · <a href={`tel:${booking.contactPhone}`} className="text-neon-cyan hover:underline">{booking.contactPhone}</a>
          {booking.customer.email && <> · {booking.customer.email}</>}
        </p>
        {booking.location && <p className="text-muted-foreground">Location: {booking.location}</p>}
        {booking.note && <p className="mt-2 whitespace-pre-line text-muted-foreground">{booking.note}</p>}
        <p className="mt-2 text-xs text-muted-foreground">Requested {formatOrderDate(booking.createdAt)}</p>
      </section>
      {held && (
        <p role="status" className="rounded-xl border border-neon-cyan p-4 text-sm text-neon-cyan">
          The customer is paying the deposit by card (until {formatOrderDate(booking.depositHoldUntil!)}). The quote can&apos;t be changed meanwhile.
        </p>
      )}
      <VendorBookingActions
        booking={{
          id: booking.id,
          status: booking.status,
          finalPriceCents: booking.finalPriceCents,
          depositCents: booking.depositCents,
          suggestedPriceCents: estimateCents(booking.dailyPriceCents, booking.days, booking.quantity),
          suggestedDepositCents: suggestedDepositCents(booking.rentalItem.depositCents, booking.quantity),
          vendorNote: booking.vendorNote,
          collectDeposit:
            (booking.status === "CONFIRMED" || booking.status === "COMPLETED") && booking.depositMethod === "ON_DELIVERY" && booking.depositStatus === "PENDING",
          canComplete: canComplete(booking, now),
        }}
      />
    </div>
  );
}
