"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { approveVendorApplication, rejectVendorApplication, type FormState } from "@/lib/vendors/actions";
import { textareaClass } from "./vendor-application-form";

/** Admin approve / reject controls for one pending application. */
export function ReviewActions({ vendorId }: { vendorId: string }) {
  const [approveState, approve, approving] = useActionState<FormState, FormData>(approveVendorApplication, undefined);
  const [rejectState, reject, rejecting] = useActionState<FormState, FormData>(rejectVendorApplication, undefined);
  const busy = approving || rejecting;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <form action={approve} className="space-y-3">
        <input type="hidden" name="vendorId" value={vendorId} />
        <p className="text-sm text-muted-foreground">Approving makes this user a vendor.</p>
        {approveState?.error && (
          <p role="alert" className="text-sm text-destructive">
            {approveState.error}
          </p>
        )}
        <Button type="submit" className="shadow-glow-cyan" disabled={busy}>
          {approving ? "Approving…" : "Approve"}
        </Button>
      </form>

      <form action={reject} onReset={keepRefusedInput(rejectState)} className="space-y-3">
        <input type="hidden" name="vendorId" value={vendorId} />
        <Label htmlFor="reason">Rejection reason (shown to the applicant)</Label>
        <textarea id="reason" name="reason" rows={3} required minLength={5} maxLength={500} className={textareaClass} />
        {rejectState?.error && (
          <p role="alert" className="text-sm text-destructive">
            {rejectState.error}
          </p>
        )}
        <Button type="submit" variant="destructive" disabled={busy}>
          {rejecting ? "Rejecting…" : "Reject"}
        </Button>
      </form>
    </div>
  );
}
