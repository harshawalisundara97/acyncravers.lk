import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { BOOKING_STATUSES, STATUS_LABEL, STATUS_TONE, formatDateRange, parseBookingStatus } from "@/lib/bookings/rules";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bookings" };

const PAGE_SIZE = 20;

/** The vendor's rental booking requests, newest first, filterable by status. */
export default function VendorBookingsPage({ searchParams }: PageProps<"/vendor/bookings">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Rental bookings</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <BookingList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function listHref(status: string | undefined, page = 1) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/vendor/bookings?${qs}` : "/vendor/bookings";
}

async function BookingList({ searchParams }: Pick<PageProps<"/vendor/bookings">, "searchParams">) {
  const user = await requireRole(["VENDOR"], "/vendor/bookings");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!vendor) return <p className="mt-8 text-muted-foreground">No shop found for your account.</p>;

  const sp = await searchParams;
  const status = parseBookingStatus(sp.status);
  const page = parsePage(sp.page);
  const [counts, rows] = await Promise.all([
    db.rentalBooking.groupBy({ by: ["status"], where: { vendorId: vendor.id }, _count: { _all: true } }),
    db.rentalBooking.findMany({
      where: { vendorId: vendor.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
      select: {
        id: true,
        bookingNumber: true,
        status: true,
        rentalName: true,
        quantity: true,
        startDate: true,
        endDate: true,
        contactName: true,
        estimateCents: true,
        finalPriceCents: true,
        createdAt: true,
      },
    }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const total = counts.reduce((sum, c) => sum + c._count._all, 0);
  const hasMore = rows.length > PAGE_SIZE;
  const bookings = rows.slice(0, PAGE_SIZE);
  const tabs = [{ value: undefined, label: "All", count: total }, ...BOOKING_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: countOf(s) }))];

  return (
    <>
      <nav aria-label="Filter by status" className="mt-8 flex flex-wrap gap-2 text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={listHref(tab.value)}
            aria-current={tab.value === status ? "page" : undefined}
            className={cn(
              "rounded-full border border-border px-3 py-1 text-muted-foreground hover:text-neon-cyan",
              tab.value === status && "border-primary text-foreground",
            )}
          >
            {tab.label} <span className="tabular-nums">({tab.count})</span>
          </Link>
        ))}
      </nav>
      {bookings.length === 0 ? (
        <p className="mt-8 text-muted-foreground">{total === 0 ? "No booking requests yet." : "No bookings with this status."}</p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border">
          {bookings.map((b) => (
            <li key={b.id}>
              <Link href={`/vendor/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted/40">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {b.quantity} × {b.rentalName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {b.contactName} · {formatDateRange(b.startDate, b.endDate)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono">{b.bookingNumber}</span> · {formatOrderDate(b.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums">{formatLkr(b.finalPriceCents ?? b.estimateCents)}</p>
                  <p className={cn("text-xs font-medium", STATUS_TONE[b.status])}>{STATUS_LABEL[b.status]}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || hasMore) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between text-sm">
          {page > 1 ? (
            <Link href={listHref(status, page - 1)} className="text-neon-cyan hover:underline">
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          {hasMore && (
            <Link href={listHref(status, page + 1)} className="text-neon-cyan hover:underline">
              Older →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
