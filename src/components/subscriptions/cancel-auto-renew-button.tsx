"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cancelAutoRenew } from "@/lib/subscriptions/actions";

/** Turns PayHere auto-renew off (after a confirm); the current paid period is kept. */
export function CancelAutoRenewButton({ paidUntil }: { paidUntil: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!window.confirm(`Turn off auto-renew? Your plan stays active until ${paidUntil}, then your shop is hidden unless you renew.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelAutoRenew();
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="mt-4 space-y-2">
      <Button type="button" variant="outline" onClick={onClick} disabled={pending}>
        {pending ? "Turning off…" : "Turn off auto-renew"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
