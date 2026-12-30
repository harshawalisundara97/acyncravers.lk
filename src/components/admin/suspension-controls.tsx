import Link from "next/link";
import { ReasonField } from "@/components/admin/reason-field";
import { ActionForm } from "@/components/ui/action-form";
import { db } from "@/lib/db";
import { restoreVendor, suspendVendor } from "@/lib/vendors/actions";

/** Suspend or restore one shop, with the open work it must still finish. Only rendered inside admin pages. */
export async function SuspensionControls({ vendorId, suspended }: { vendorId: string; suspended: boolean }) {
  const [orders, bookings, returns] = await Promise.all([
    db.vendorOrder.count({ where: { vendorId, status: { in: ["PENDING", "CONFIRMED", "SHIPPED"] } } }),
    db.rentalBooking.count({ where: { vendorId, status: "CONFIRMED" } }),
    db.returnRequest.count({ where: { vendorOrder: { vendorId }, status: { in: ["REQUESTED", "APPROVED", "RECEIVED"] } } }),
  ]);
  return (
    <section className="mt-12">
      <h2 className="font-heading text-xl font-semibold">{suspended ? "Restore this shop" : "Suspend this shop"}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {suspended
          ? "The shop can sell again at once, if its plan is paid. The reason is kept in the audit log."
          : "Hides the shop, its products and rentals at once and stops new orders and bookings. The shop sees the reason. A plan that renews by card keeps renewing until the shop turns it off."}
      </p>
      <p className="mt-2 text-sm">
        Still open: {orders} {orders === 1 ? "order" : "orders"}, {bookings} confirmed {bookings === 1 ? "booking" : "bookings"}, {returns}{" "}
        {returns === 1 ? "return" : "returns"}. The shop can finish these.{" "}
        <Link href={`/admin/finance/${vendorId}`} className="text-neon-cyan hover:underline">
          Shop balance
        </Link>
      </p>
      <ActionForm
        key={String(suspended)}
        action={suspended ? restoreVendor : suspendVendor}
        submit={suspended ? "Restore shop" : "Suspend shop"}
        variant={suspended ? "default" : "destructive"}
        confirm={suspended ? undefined : "Suspend this shop now?"}
        className="mt-4 max-w-xl"
      >
        <input type="hidden" name="vendorId" value={vendorId} />
        <ReasonField id="suspension-reason" label={suspended ? "Reason (admins only)" : "Reason (shown to the shop)"} />
      </ActionForm>
    </section>
  );
}
