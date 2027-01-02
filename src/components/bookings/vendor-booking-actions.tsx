"use client";

import { useActionState } from "react";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import type { RentalBookingStatus } from "@/generated/prisma/enums";
import { completeBooking, declineBooking, markDepositReceived, quoteBooking, type SimpleState } from "@/lib/bookings/actions";

const lkrInput = (cents: number | null) => (cents == null ? "" : (cents / 100).toFixed(2).replace(/\.00$/, ""));

function ErrorLine({ state }: { state: SimpleState }) {
  return state?.error ? (
    <p role="alert" className="text-sm text-destructive">
      {state.error}
    </p>
  ) : null;
}

/** Shop's next steps on a booking: quote / re-quote, decline, deposit received, completed. */
export function VendorBookingActions({
  booking,
}: {
  booking: {
    id: string;
    status: RentalBookingStatus;
    finalPriceCents: number | null;
    depositCents: number | null;
    suggestedPriceCents: number;
    suggestedDepositCents: number;
    vendorNote: string | null;
    collectDeposit: boolean;
    canComplete: boolean;
  };
}) {
  const [quoteState, quoteAction, quoting] = useActionState<SimpleState, FormData>(quoteBooking, undefined);
  const [declineState, declineAction, declining] = useActionState<SimpleState, FormData>(declineBooking, undefined);
  const [depositState, depositAction, collecting] = useActionState<SimpleState, FormData>(markDepositReceived, undefined);
  const [completeState, completeAction, completing] = useActionState<SimpleState, FormData>(completeBooking, undefined);
  const open = booking.status === "REQUESTED" || booking.status === "QUOTED";
  const busy = quoting || declining || collecting || completing;

  return (
    <div className="flex flex-col gap-6">
      {open && (
        <form action={quoteAction} onReset={keepRefusedInput(quoteState)} className="flex flex-col gap-3" aria-label="Quote">
          <input type="hidden" name="id" value={booking.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="finalPrice">Final price (LKR)</Label>
              <Input id="finalPrice" name="finalPrice" inputMode="decimal" required defaultValue={lkrInput(booking.finalPriceCents ?? booking.suggestedPriceCents)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deposit">Deposit (LKR, 0 = none)</Label>
              <Input id="deposit" name="deposit" inputMode="decimal" defaultValue={lkrInput(booking.depositCents ?? booking.suggestedDepositCents)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vendorNote">Note to the customer (optional)</Label>
            <textarea id="vendorNote" name="vendorNote" rows={2} maxLength={500} defaultValue={booking.vendorNote ?? ""} className={textareaClass} placeholder="Delivery, setup, pickup times…" />
          </div>
          <div>
            <Button type="submit" disabled={busy} className="shadow-glow-pink">
              {quoting ? "Sending…" : booking.status === "QUOTED" ? "Update quote" : "Send quote"}
            </Button>
          </div>
          <ErrorLine state={quoteState} />
        </form>
      )}

      {open && (
        <form
          action={declineAction}
          onReset={keepRefusedInput(declineState)}
          className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end"
          aria-label="Decline"
          onSubmit={(e) => {
            if (!window.confirm("Decline this booking? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={booking.id} />
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="reason">Reason for declining</Label>
            <Input id="reason" name="reason" required minLength={2} maxLength={300} placeholder="e.g. Already booked on those dates" />
          </div>
          <Button type="submit" variant="outline" disabled={busy} className="text-destructive">
            Decline
          </Button>
        </form>
      )}
      {open && <ErrorLine state={declineState} />}

      {booking.collectDeposit && (
        <form action={depositAction}>
          <input type="hidden" name="id" value={booking.id} />
          <Button type="submit" variant="outline" disabled={busy}>
            Deposit received
          </Button>
          <ErrorLine state={depositState} />
        </form>
      )}

      {booking.status === "CONFIRMED" && (
        <form action={completeAction} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={booking.id} />
          <div>
            <Button type="submit" disabled={busy || !booking.canComplete} className="shadow-glow-pink">
              Mark completed
            </Button>
          </div>
          {!booking.canComplete && <p className="text-xs text-muted-foreground">Available from the start date.</p>}
          <ErrorLine state={completeState} />
        </form>
      )}
    </div>
  );
}
