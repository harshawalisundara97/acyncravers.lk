import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import { STATUS_LABEL, STATUS_TONE, formatDateRange } from "@/lib/bookings/rules";
import { db } from "@/lib/db";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your bookings", robots: { index: false } };

/** The signed-in customer's rental booking requests, newest first. */
export default function BookingsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Your bookings</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <BookingList />
      </Suspense>
    </div>
  );
}

async function BookingList() {
  const user = await requireUser("/bookings");
  const bookings = await db.rentalBooking.findMany({
    where: { customerId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      bookingNumber: true,
      status: true,
      rentalName: true,
      quantity: true,
      startDate: true,
      endDate: true,
      estimateCents: true,
      finalPriceCents: true,
      vendor: { select: { shopName: true } },
    },
  });
  if (bookings.length === 0) {
    return (
      <p className="mt-8 text-muted-foreground">
        No bookings yet.{" "}
        <Link href="/rentals" className="text-neon-cyan hover:underline">
          Browse rentals →
        </Link>
      </p>
    );
  }
  return (
    <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link href={`/bookings/${b.bookingNumber}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted/40">
            <div className="min-w-0">
              <p className="truncate font-medium">
                {b.quantity} × {b.rentalName}
              </p>
              <p className="text-sm text-muted-foreground">
                {b.vendor.shopName} · {formatDateRange(b.startDate, b.endDate)}
              </p>
              <p className="font-mono text-xs text-muted-foreground">{b.bookingNumber}</p>
            </div>
            <div className="text-right">
              <p className="tabular-nums">{formatLkr(b.finalPriceCents ?? b.estimateCents)}</p>
              <p className={cn("text-xs font-medium", STATUS_TONE[b.status])}>{STATUS_LABEL[b.status]}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
