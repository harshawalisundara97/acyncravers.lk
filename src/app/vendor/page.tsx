import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { vendorVisibleOrderWhere } from "@/lib/orders/rules";
import { getLiveSubscription, getProductAllowance } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Vendor dashboard" };

/** Vendor dashboard: subscription status, product allowance and links; more arrives with later tasks. */
export default function VendorPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Vendor dashboard</h1>
      <Suspense fallback={<p className="mt-4 text-muted-foreground">Loading…</p>}>
        <Overview />
      </Suspense>
    </div>
  );
}

async function Overview() {
  const user = await requireRole(["VENDOR"], "/vendor");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, shopName: true } });
  if (!vendor) return <p className="mt-4 text-muted-foreground">Signed in as {user.email}. No shop found.</p>;
  const now = new Date();
  const [live, allowance, pendingOrders, newBookings] = await Promise.all([
    getLiveSubscription(vendor.id, now),
    getProductAllowance(vendor.id, now),
    db.vendorOrder.count({ where: { vendorId: vendor.id, status: "PENDING", ...vendorVisibleOrderWhere() } }),
    db.rentalBooking.count({ where: { vendorId: vendor.id, status: "REQUESTED" } }),
  ]);

  return (
    <>
      <p className="mt-4 text-muted-foreground">
        {vendor.shopName} · signed in as {user.email}
      </p>
      <section className="mt-8 rounded-xl border border-border bg-card p-6" role="status">
        <h2 className="font-heading text-lg font-semibold">
          {live?.currentPeriodEnd
            ? `${live.plan.name} plan · paid until ${live.currentPeriodEnd.toLocaleDateString("en-LK")}`
            : "No active plan — your shop is hidden"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Listings (products + rentals): {allowance.used} of {allowance.max} used · {allowance.remaining} left
        </p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/vendor/subscription" className="text-neon-cyan hover:underline">
            {live ? "Manage subscription →" : "Choose a plan →"}
          </Link>
          <Link href="/vendor/products" className="text-neon-cyan hover:underline">
            Manage products →
          </Link>
          <Link href="/vendor/rentals" className="text-neon-cyan hover:underline">
            Rentals →
          </Link>
          <Link href="/vendor/bookings" className="text-neon-cyan hover:underline">
            {newBookings > 0 ? `Bookings (${newBookings} to quote) →` : "Bookings →"}
          </Link>
          <Link href="/vendor/orders" className="text-neon-cyan hover:underline">
            {pendingOrders > 0 ? `Orders (${pendingOrders} to confirm) →` : "Orders →"}
          </Link>
          <Link href="/vendor/coupons" className="text-neon-cyan hover:underline">
            Coupons →
          </Link>
        </div>
      </section>
    </>
  );
}
