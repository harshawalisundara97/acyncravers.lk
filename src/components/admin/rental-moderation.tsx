import { ReasonField } from "@/components/admin/reason-field";
import { ActionForm } from "@/components/ui/action-form";
import { hideRental, unhideRental } from "@/lib/admin/actions";

/** Hide (with a reason the shop sees) or unhide one rental. */
export function RentalModeration({ rentalId, hidden }: { rentalId: string; hidden: boolean }) {
  if (hidden) {
    return (
      <ActionForm action={unhideRental} submit="Unhide" variant="outline">
        <input type="hidden" name="id" value={rentalId} />
      </ActionForm>
    );
  }
  return (
    <details>
      <summary className="cursor-pointer text-sm text-destructive">Hide from the storefront…</summary>
      <ActionForm action={hideRental} submit="Hide rental" variant="destructive" className="mt-2">
        <input type="hidden" name="id" value={rentalId} />
        <ReasonField id={`hide-rental-${rentalId}`} label="Reason (shown to the shop)" />
      </ActionForm>
    </details>
  );
}
