"use client";

import { useActionState, useState, useTransition } from "react";
import { postToPayhere } from "@/components/subscriptions/payhere-checkout-form";
import { Button } from "@/components/ui/button";
import { cancelUnpaidOrder, resumeOrderPayment, type CancelUnpaidState } from "@/lib/checkout/actions";

/** Unpaid card order: pay again on PayHere (while allowed) or cancel it, giving its stock back. */
export function UnpaidOrderActions({ orderNumber, canPay }: { orderNumber: string; canPay: boolean }) {
  const [payError, setPayError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [paying, startPaying] = useTransition();
  const [cancelState, cancelAction, cancelling] = useActionState<CancelUnpaidState, FormData>(cancelUnpaidOrder, undefined);

  function pay() {
    setPayError(null);
    startPaying(async () => {
      const result = await resumeOrderPayment(orderNumber);
      if (!result.ok) {
        setPayError(result.error);
        return;
      }
      setRedirecting(true);
      postToPayhere(result.payhere.action, result.payhere.fields);
    });
  }

  const busy = paying || redirecting || cancelling;
  const error = payError ?? cancelState?.error;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        {canPay && (
          <Button type="button" size="lg" className="px-5 shadow-glow-pink" disabled={busy} onClick={pay}>
            {redirecting ? "Opening PayHere…" : paying ? "Preparing…" : "Pay now"}
          </Button>
        )}
        <form action={cancelAction}>
          <input type="hidden" name="orderNumber" value={orderNumber} />
          <Button type="submit" size="lg" variant="outline" className="px-5" disabled={busy}>
            {cancelling ? "Cancelling…" : "Cancel order"}
          </Button>
        </form>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
