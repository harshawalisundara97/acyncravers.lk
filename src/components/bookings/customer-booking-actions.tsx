"use client";

import { useActionState, useEffect, useState } from "react";
import { postToPayhere } from "@/components/subscriptions/payhere-checkout-form";
import { Button } from "@/components/ui/button";
import { keepInput } from "@/components/ui/keep-input";
import { acceptQuote, cancelBooking, type AcceptState, type SimpleState } from "@/lib/bookings/actions";
import { formatLkr } from "@/lib/subscriptions/rules";

/**
 * Customer's choices on an open booking: accept the quote (deposit by card through PayHere when
 * available, or on delivery) and/or cancel the request.
 */
export function CustomerBookingActions({
  bookingNumber,
  quote,
  canCancel,
  cardAvailable,
}: {
  bookingNumber: string;
  quote: { quotedAt: number; depositCents: number; method: "PAYHERE" | "ON_DELIVERY" | null } | null;
  canCancel: boolean;
  cardAvailable: boolean;
}) {
  const [acceptState, acceptAction, accepting] = useActionState<AcceptState, FormData>(acceptQuote, undefined);
  const [cancelState, cancelAction, cancelling] = useActionState<SimpleState, FormData>(cancelBooking, undefined);
  const [method, setMethod] = useState<"PAYHERE" | "ON_DELIVERY">(quote?.method === "PAYHERE" && cardAvailable ? "PAYHERE" : cardAvailable ? "PAYHERE" : "ON_DELIVERY");
  const payhere = acceptState?.payhere;
  useEffect(() => {
    if (payhere) postToPayhere(payhere.action, payhere.fields);
  }, [payhere]);

  const deposit = quote?.depositCents ?? 0;
  const busy = accepting || cancelling || !!payhere;
  const error = acceptState?.error ?? cancelState?.error;
  return (
    <div className="flex flex-col gap-4">
      {quote && (
        <form action={acceptAction} onReset={keepInput} className="flex flex-col gap-3">
          <input type="hidden" name="bookingNumber" value={bookingNumber} />
          <input type="hidden" name="quotedAt" value={quote.quotedAt} />
          {deposit > 0 && (
            <fieldset className="flex flex-col gap-2 text-sm">
              <legend className="mb-1 font-medium">Pay the {formatLkr(deposit)} deposit</legend>
              {cardAvailable && (
                <label className="flex items-center gap-2">
                  <input type="radio" name="depositMethod" value="PAYHERE" checked={method === "PAYHERE"} onChange={() => setMethod("PAYHERE")} />
                  Now by card (PayHere) — confirms the booking once paid
                </label>
              )}
              <label className="flex items-center gap-2">
                <input type="radio" name="depositMethod" value="ON_DELIVERY" checked={method === "ON_DELIVERY"} onChange={() => setMethod("ON_DELIVERY")} />
                On delivery, to the shop
              </label>
            </fieldset>
          )}
          <div>
            <Button type="submit" size="lg" className="px-5 shadow-glow-pink" disabled={busy}>
              {payhere ? "Opening PayHere…" : accepting ? "Confirming…" : deposit > 0 && method === "PAYHERE" ? "Accept and pay deposit" : "Accept quote"}
            </Button>
          </div>
        </form>
      )}
      {canCancel && (
        <form
          action={cancelAction}
          onSubmit={(e) => {
            if (!window.confirm("Cancel this booking request? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="bookingNumber" value={bookingNumber} />
          <Button type="submit" variant="outline" disabled={busy}>
            {cancelling ? "Cancelling…" : "Cancel request"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
