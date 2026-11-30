import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { BookingRequestForm } from "@/components/bookings/booking-request-form";
import { getCurrentUser } from "@/lib/auth/guards";
import { signInPath } from "@/lib/auth/roles";
import { MAX_DAYS_AHEAD, addDays, earliestStart, sriLankaToday, toDateInput } from "@/lib/bookings/rules";
import { db } from "@/lib/db";
import { requestNow } from "@/lib/storefront/queries";

/** Rental page booking box: sign-in prompt, own-shop note, or the request form. Request-time (session). */
export async function BookingPanel({ rental, href }: { rental: { id: string; dailyPriceCents: number; quantity: number }; href: string }) {
  const [user, now] = await Promise.all([getCurrentUser(), requestNow()]);
  const box = "rounded-xl border border-border bg-card p-4";
  const intro = (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-neon-cyan" aria-hidden />
      Pick your dates and the shop replies with the final price and deposit. Nothing is charged until you accept.
    </p>
  );
  if (!user) {
    return (
      <section aria-labelledby="book-heading" className={`${box} flex flex-col gap-3`}>
        <h2 id="book-heading" className="font-heading text-lg font-semibold">Request a booking</h2>
        {intro}
        <Link href={signInPath(href)} className="text-neon-cyan hover:underline">
          Sign in to request dates →
        </Link>
      </section>
    );
  }
  const owner = await db.rentalItem.findFirst({ where: { id: rental.id, vendor: { userId: user.id } }, select: { id: true } });
  if (owner) {
    return (
      <p className={`${box} text-sm text-muted-foreground`} role="note">
        This is your shop&apos;s rental. Booking requests appear in{" "}
        <Link href="/vendor/bookings" className="text-neon-cyan hover:underline">
          your bookings
        </Link>
        .
      </p>
    );
  }
  return (
    <section aria-labelledby="book-heading" className={`${box} flex flex-col gap-4`}>
      <h2 id="book-heading" className="font-heading text-lg font-semibold">Request a booking</h2>
      {intro}
      <BookingRequestForm
        rental={rental}
        minDate={toDateInput(earliestStart(now))}
        maxDate={toDateInput(addDays(sriLankaToday(now), MAX_DAYS_AHEAD))}
        defaults={{ contactName: user.name ?? "" }}
        returnTo={href}
      />
    </section>
  );
}
