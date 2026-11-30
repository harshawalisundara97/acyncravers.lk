import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { TrackOrderForm } from "@/components/orders/track-order-form";
import type { VendorOrderStatus } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth/guards";
import { RECENT_ORDERS_COOKIE, parseRecentOrders } from "@/lib/checkout/recent-orders";
import { db } from "@/lib/db";
import { STATUS_LABEL, formatOrderDate, payableTotals } from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";

export const metadata: Metadata = { title: "Track your order", robots: { index: false } };

/** Order tracking: the viewer's own orders (account or this browser) + guest lookup by number and phone. */
export default function OrdersPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Track your order</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <YourOrders />
      </Suspense>
      <section className="mt-10 rounded-xl border border-border bg-card p-6">
        <h2 className="mb-1 font-heading text-lg font-semibold">Look up an order</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Enter the order number from your confirmation and the mobile number you gave at checkout.
        </p>
        <TrackOrderForm />
      </section>
    </div>
  );
}

/** One line per vendor part, e.g. "Shipped · Neon Co" — orders can be split across shops. */
function statusSummary(parts: { status: VendorOrderStatus; vendor: { shopName: string } }[]) {
  const statuses = new Set(parts.map((p) => p.status));
  if (statuses.size === 1) return STATUS_LABEL[parts[0].status];
  return parts.map((p) => `${STATUS_LABEL[p.status]} (${p.vendor.shopName})`).join(" · ");
}

async function YourOrders() {
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()]);
  const recentIds = parseRecentOrders(jar.get(RECENT_ORDERS_COOKIE)?.value);
  const where = [
    ...(user ? [{ customerId: user.id }] : []),
    ...(recentIds.length > 0 ? [{ id: { in: recentIds } }] : []),
  ];
  if (where.length === 0) return null;

  const orders = await db.order.findMany({
    where: { OR: where },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      orderNumber: true,
      subtotalCents: true,
      shippingCents: true,
      discountCents: true,
      totalCents: true,
      createdAt: true,
      vendorOrders: {
        orderBy: { createdAt: "asc" },
        select: { status: true, subtotalCents: true, shippingCents: true, discountCents: true, vendor: { select: { shopName: true } } },
      },
    },
  });
  if (orders.length === 0) return user ? <p className="mt-6 text-muted-foreground">You haven&apos;t placed any orders yet.</p> : null;

  return (
    <section className="mt-8">
      <h2 className="mb-3 font-heading text-lg font-semibold">Your orders</h2>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {orders.map((o) => (
          <li key={o.orderNumber}>
            <Link href={`/orders/${o.orderNumber}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted/40">
              <div className="min-w-0">
                <p className="font-mono text-sm">{o.orderNumber}</p>
                <p className="text-xs text-muted-foreground">{formatOrderDate(o.createdAt)}</p>
              </div>
              <div className="text-right text-sm">
                <p className="tabular-nums">{formatLkr(payableTotals(o, o.vendorOrders).totalCents)}</p>
                <p className="text-xs text-muted-foreground">{statusSummary(o.vendorOrders)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
