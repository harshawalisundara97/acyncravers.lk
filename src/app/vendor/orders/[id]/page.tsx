import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderProgress } from "@/components/orders/order-progress";
import { VendorOrderActions } from "@/components/orders/vendor-order-actions";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { partTotalCents, vendorVisibleOrderWhere } from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";

export const metadata: Metadata = { title: "Order" };

/** One of the vendor's own VendorOrders: items, delivery details and next-step actions. */
export default function VendorOrderPage({ params }: PageProps<"/vendor/orders/[id]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <Link href="/vendor/orders" className="text-sm text-neon-cyan hover:underline">
        ← Orders
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <VendorOrder params={params} />
      </Suspense>
    </div>
  );
}

async function VendorOrder({ params }: Pick<PageProps<"/vendor/orders/[id]">, "params">) {
  const { id } = await params;
  const user = await requireRole(["VENDOR"], `/vendor/orders/${id}`);
  // Scoped to the signed-in vendor: another shop's order id is simply "not found".
  const vo = await db.vendorOrder.findFirst({
    where: { id, vendor: { userId: user.id }, ...vendorVisibleOrderWhere() },
    select: {
      id: true,
      status: true,
      subtotalCents: true,
      shippingCents: true,
      discountCents: true,
      courier: true,
      trackingNumber: true,
      createdAt: true,
      shippedAt: true,
      deliveredAt: true,
      cancelledAt: true,
      items: {
        orderBy: { createdAt: "asc" },
        select: { id: true, productName: true, variantLabel: true, unitPriceCents: true, quantity: true },
      },
      order: {
        select: {
          orderNumber: true,
          paymentMethod: true,
          couponCode: true,
          shippingName: true,
          shippingPhone: true,
          shippingLine1: true,
          shippingLine2: true,
          shippingCity: true,
          shippingDistrict: true,
          shippingPostal: true,
          guestEmail: true,
          customer: { select: { email: true } },
        },
      },
    },
  });
  if (!vo) notFound();

  const { order } = vo;
  const address = [order.shippingLine1, order.shippingLine2, order.shippingCity, order.shippingDistrict, order.shippingPostal]
    .filter(Boolean)
    .join(", ");
  const email = order.guestEmail ?? order.customer?.email;
  const collect = partTotalCents(vo);

  return (
    <div className="mt-4 flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight">
        Order <span className="font-mono text-2xl">{order.orderNumber}</span>
      </h1>

      <section className="rounded-xl border border-border bg-card p-4">
        <OrderProgress order={vo} />
        <div className="mt-4 border-t border-border pt-4">
          <VendorOrderActions id={vo.id} status={vo.status} />
          {(vo.status === "DELIVERED" || vo.status === "CANCELLED") && (
            <p className="text-sm text-muted-foreground">This order is closed — no further actions.</p>
          )}
        </div>
      </section>

      <section aria-label="Items" className="rounded-xl border border-border bg-card">
        <ul className="divide-y divide-border text-sm">
          {vo.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 px-4 py-3">
              <span className="min-w-0 break-words">
                {item.productName}
                {item.variantLabel && <span className="text-muted-foreground"> · {item.variantLabel}</span>}
                <span className="text-muted-foreground">
                  {" "}
                  × {item.quantity} @ {formatLkr(item.unitPriceCents)}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{formatLkr(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
        {vo.discountCents > 0 && (
          <p className="flex justify-between gap-3 border-t border-border px-4 py-3 text-sm">
            <span className="min-w-0 break-words text-muted-foreground">
              Coupon{order.couponCode && <span className="font-mono"> {order.couponCode}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-neon-lime">−{formatLkr(vo.discountCents)}</span>
          </p>
        )}
        <p className="flex justify-between border-t border-border px-4 py-3 text-sm font-medium">
          <span>{order.paymentMethod === "COD" ? "Collect on delivery" : "Paid by card · nothing to collect"}</span>
          <span className="tabular-nums">{formatLkr(collect)}</span>
        </p>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-heading text-base font-semibold">Deliver to</h2>
        <p className="mt-2">{order.shippingName}</p>
        <p className="break-words text-muted-foreground">{address}</p>
        <p>
          <a href={`tel:${order.shippingPhone}`} className="text-neon-cyan hover:underline">
            {order.shippingPhone}
          </a>
        </p>
        {email && <p className="break-all text-muted-foreground">{email}</p>}
      </section>
    </div>
  );
}
