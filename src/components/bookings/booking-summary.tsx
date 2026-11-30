import type { RentalBookingStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL, STATUS_TONE, daysLabel, depositLabel, formatDateRange } from "@/lib/bookings/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

export type BookingSummaryData = {
  bookingNumber: string;
  status: RentalBookingStatus;
  rentalName: string;
  quantity: number;
  startDate: Date;
  endDate: Date;
  days: number;
  estimateCents: number;
  finalPriceCents: number | null;
  depositCents: number | null;
  depositMethod: string | null;
  depositStatus: string | null;
  vendorNote: string | null;
  declineReason: string | null;
};

/** Booking facts shared by the customer and shop pages. */
export function BookingSummary({ b }: { b: BookingSummaryData }) {
  const quoted = b.finalPriceCents != null;
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-sm">{b.bookingNumber}</p>
        <p className={cn("text-sm font-medium", STATUS_TONE[b.status])}>{STATUS_LABEL[b.status]}</p>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Rental</dt>
          <dd className="break-words">
            {b.quantity} × {b.rentalName}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Dates</dt>
          <dd>
            {formatDateRange(b.startDate, b.endDate)} · {daysLabel(b.days)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{quoted ? "Quoted price" : "Estimate (listed price)"}</dt>
          <dd className="font-heading text-base font-semibold text-neon-lime tabular-nums">{formatLkr(quoted ? b.finalPriceCents! : b.estimateCents)}</dd>
        </div>
        {quoted && (
          <div>
            <dt className="text-xs text-muted-foreground">Deposit</dt>
            <dd className="tabular-nums">
              {b.depositCents ? `${formatLkr(b.depositCents)} · ` : ""}
              {depositLabel(b)}
            </dd>
          </div>
        )}
      </dl>
      {b.vendorNote && (
        <p className="mt-4 text-sm">
          <span className="text-muted-foreground">Note from the shop: </span>
          <span className="whitespace-pre-line">{b.vendorNote}</span>
        </p>
      )}
      {b.declineReason && (
        <p className="mt-4 text-sm">
          <span className="text-muted-foreground">Declined: </span>
          {b.declineReason}
        </p>
      )}
    </section>
  );
}

export const bookingSummarySelect = {
  bookingNumber: true,
  status: true,
  rentalName: true,
  quantity: true,
  startDate: true,
  endDate: true,
  days: true,
  estimateCents: true,
  finalPriceCents: true,
  depositCents: true,
  depositMethod: true,
  depositStatus: true,
  vendorNote: true,
  declineReason: true,
} as const;
