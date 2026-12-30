import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { requestNow } from "@/lib/storefront/queries";
import { visibleProductWhere, visibleVendorWhere } from "@/lib/subscriptions/rules";

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Admin dashboard</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

type Tile = { label: string; value: number; href: string; attention?: boolean };

async function Dashboard() {
  const admin = await requireRole(["ADMIN"], "/admin");
  const now = await requestNow();
  const [
    pendingVendors,
    approvedVendors,
    liveShops,
    pendingPayments,
    liveProducts,
    hiddenProducts,
    hiddenRentals,
    suspendedShops,
    openVendorOrders,
    codToCollect,
    returnsOpen,
    returnsToReview,
    orders,
    users,
  ] = await Promise.all([
    db.vendor.count({ where: { status: "PENDING" } }),
    db.vendor.count({ where: { status: "APPROVED" } }),
    db.vendor.count({ where: visibleVendorWhere(now) }),
    db.subscriptionPayment.count({ where: { status: "PENDING" } }),
    db.product.count({ where: visibleProductWhere(now) }),
    db.product.count({ where: { hiddenAt: { not: null } } }),
    db.rentalItem.count({ where: { hiddenAt: { not: null } } }),
    db.vendor.count({ where: { status: "SUSPENDED" } }),
    db.vendorOrder.count({ where: { status: { in: ["PENDING", "CONFIRMED", "SHIPPED"] } } }),
    db.vendorOrder.count({
      where: { status: "DELIVERED", codCollectedAt: null, order: { paymentMethod: "COD", paymentStatus: "PENDING" } },
    }),
    db.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "RECEIVED"] } } }),
    db.returnRequest.count({ where: { status: "REJECTED", escalatedAt: { not: null } } }),
    db.order.count(),
    db.user.count(),
  ]);

  const tiles: Tile[] = [
    { label: "Applications to review", value: pendingVendors, href: "/admin/vendors", attention: pendingVendors > 0 },
    { label: "Slips to verify", value: pendingPayments, href: "/admin/subscriptions", attention: pendingPayments > 0 },
    { label: "Approved vendors", value: approvedVendors, href: "/admin/vendors?status=APPROVED" },
    { label: "Shops live now", value: liveShops, href: "/admin/vendors?status=APPROVED" },
    { label: "Products on the storefront", value: liveProducts, href: "/admin/products" },
    { label: "Hidden products", value: hiddenProducts, href: "/admin/products?hidden=1" },
    { label: "Hidden rentals", value: hiddenRentals, href: "/admin/rentals?hidden=1" },
    { label: "Suspended shops", value: suspendedShops, href: "/admin/vendors?status=SUSPENDED" },
    { label: "Shop orders in progress", value: openVendorOrders, href: "/admin/orders?progress=open" },
    { label: "Delivered, cash not recorded", value: codToCollect, href: "/admin/finance", attention: codToCollect > 0 },
    { label: "Returns open with shops", value: returnsOpen, href: "/admin/returns" },
    { label: "Returns to review", value: returnsToReview, href: "/admin/returns", attention: returnsToReview > 0 },
    { label: "Orders (all time)", value: orders, href: "/admin/orders" },
    { label: "Users", value: users, href: "/admin/users" },
  ];

  return (
    <>
      <p className="mt-2 text-muted-foreground">Signed in as {admin.email}.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link
              href={t.href}
              className={`flex h-full flex-col gap-1 rounded-xl border bg-card p-4 hover:bg-muted/40 ${
                t.attention ? "border-neon-pink" : "border-border"
              }`}
            >
              <span className={`font-heading text-3xl font-bold ${t.attention ? "text-neon-pink" : ""}`}>{t.value}</span>
              <span className="text-sm text-muted-foreground">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
