import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingSummary, bookingSummarySelect } from "@/components/bookings/booking-summary";
import { CustomerBookingActions } from "@/components/bookings/customer-booking-actions";
import { requireUser } from "@/lib/auth/guards";
import { hasActiveHold, takesBookings, takesBookingsSelect } from "@/lib/bookings/rules";
import { db } from "@/lib/db";
import { getCardCheckoutConfig } from "@/lib/payhere/config";
import { requestNow } from "@/lib/storefront/queries";
import { publicContactPhone } from "@/lib/vendors/contact";
import { ContactButtons } from "@/components/vendors/contact-buttons";

export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

/** One of the customer's bookings: status, quote, accept (deposit) / cancel; `?payhere=` banners. */
export default function BookingPage({ params, searchParams }: PageProps<"/bookings/[bookingNumber]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/bookings" className="text-sm text-neon-cyan hover:underline">
        ← Your bookings
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Booking params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const NEXT_STEP = {
  REQUESTED: "Request sent — the shop will reply with the final price and deposit. We'll text you.",
  QUOTED: "The shop sent a quote. Accept it to confirm your booking.",
  CONFIRMED: "Your booking is confirmed. The shop will be in touch about delivery or pickup.",
  COMPLETED: "This rental is completed. Any deposit refund is settled directly with the shop.",
  DECLINED: "The shop couldn't take this booking.",
  CANCELLED: "You cancelled this booking request.",
} as const;

async function Booking({ params, searchParams }: Pick<PageProps<"/bookings/[bookingNumber]">, "params" | "searchParams">) {
  const [{ bookingNumber }, { payhere }] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/bookings/${bookingNumber}`);
  const booking = await db.rentalBooking.findFirst({
    where: { bookingNumber, customerId: user.id },
    select: {
      ...bookingSummarySelect,
      quotedAt: true,
      depositHoldUntil: true,
      location: true,
      note: true,
      contactName: true,
      contactPhone: true,
      vendor: { select: { shopName: true, slug: true, isDemo: true, contactPhone: true } },
      rentalItem: { select: takesBookingsSelect },
    },
  });
  if (!booking) notFound();
  const now = await requestNow();

  let banner: { text: string; tone: string } | null = null;
  if (payhere === "return") {
    banner =
      booking.depositStatus === "PAID"
        ? { text: "Thank you — deposit paid. Your booking is confirmed.", tone: "border-neon-lime text-neon-lime" }
        : { text: "Confirming your deposit payment… refresh in a moment.", tone: "border-neon-cyan text-neon-cyan" };
  } else if (payhere === "cancelled" && booking.status === "QUOTED") {
    banner = { text: "Deposit payment not completed. You can try again or choose pay on delivery.", tone: "border-destructive text-destructive" };
  }

  const open = booking.status === "REQUESTED" || booking.status === "QUOTED";
  const phone = publicContactPhone(booking.vendor);
  const paused = open && !takesBookings(booking.rentalItem);
  const held = hasActiveHold(booking, now);
  const holdNote = held && booking.depositStatus === "PENDING" && payhere !== "return";
  return (
    <div className="mt-4 flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight md:text-3xl">Booking with {booking.vendor.shopName}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{NEXT_STEP[booking.status]}</p>
      </div>
      {banner && (
        <p role="status" className={`rounded-xl border p-4 text-sm ${banner.tone}`}>
          {banner.text}
        </p>
      )}
      <BookingSummary b={booking} />
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-heading text-base font-semibold">Your details</h2>
        <p className="mt-2">
          {booking.contactName} · {booking.contactPhone}
        </p>
        {booking.location && <p className="text-muted-foreground">{booking.location}</p>}
        {booking.note && <p className="mt-2 whitespace-pre-line text-muted-foreground">{booking.note}</p>}
      </section>
      {paused && (
        <p role="status" className="rounded-xl border border-destructive p-4 text-sm">
          This shop or rental isn&apos;t taking bookings right now, so this request can&apos;t be confirmed. You can cancel it below.
        </p>
      )}
      {holdNote && !paused && (
        <p className="text-sm text-muted-foreground">A card payment for the deposit was started. If you closed PayHere, you can start it again below.</p>
      )}
      {open && (
        <CustomerBookingActions
          bookingNumber={booking.bookingNumber}
          quote={
            booking.status === "QUOTED" && booking.quotedAt && !paused
              ? {
                  quotedAt: booking.quotedAt.getTime(),
                  depositCents: booking.depositCents ?? 0,
                  method: booking.depositMethod,
                }
              : null
          }
          canCancel
          cardAvailable={getCardCheckoutConfig() !== null}
        />
      )}
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">
        <p>
          Questions? {phone ? "Ask" : "Visit"}{" "}
          <Link href={`/shop/${booking.vendor.slug}`} className="text-neon-cyan hover:underline">
            {booking.vendor.shopName}
          </Link>
          , or{" "}
          <Link href="/help" className="text-neon-cyan hover:underline">
            get help from acyncravers.lk
          </Link>
          .
        </p>
        {phone && (
          <div className="text-foreground">
            <ContactButtons phone={phone} name={booking.vendor.shopName} message={`Hi ${booking.vendor.shopName}, I have a question about my booking ${booking.bookingNumber}: `} />
          </div>
        )}
      </div>
    </div>
  );
}
