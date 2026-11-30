import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { OrderTotals } from "@/components/cart/cart-lines";
import { CartSkeleton } from "@/components/cart/cart-view";
import { OrderProgress } from "@/components/orders/order-progress";
import { UnpaidOrderActions } from "@/components/orders/unpaid-order-actions";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/guards";
import { canResumePayment } from "@/lib/checkout/payhere";
import { RECENT_ORDERS_COOKIE, canViewOrder, parseRecentOrders } from "@/lib/checkout/recent-orders";
import { db } from "@/lib/db";
import { STATUS_LABEL, STATUS_TONE, partTotalCents, payableTotals } from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

/**
 * Order confirmation (`?placed=1` after a COD checkout, `?payhere=return|cancelled` back from PayHere)
 * and tracking page: payment state, status, courier and tracking per shop.
 */
export default function OrderPage({ params, searchParams }: PageProps<"/orders/[orderNumber]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<CartSkeleton />}>
        <Order params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Order({ params, searchParams }: Pick<PageProps<"/orders/[orderNumber]">, "params" | "searchParams">) {
  const [{ orderNumber }, { placed, payhere }] = await Promise.all([params, searchParams]);
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()]);
  const order = await db.order.findUnique({
    where: { orderNumber },
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      paymentMethod: true,
      paymentStatus: true,
      createdAt: true,
      shippingName: true,
      shippingPhone: true,
      shippingLine1: true,
      shippingLine2: true,
      shippingCity: true,
      shippingDistrict: true,
      shippingPostal: true,
      subtotalCents: true,
      shippingCents: true,
      discountCents: true,
      couponCode: true,
      totalCents: true,
      vendorOrders: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          status: true,
          courier: true,
          trackingNumber: true,
          createdAt: true,
          shippedAt: true,
          deliveredAt: true,
          cancelledAt: true,
          subtotalCents: true,
          shippingCents: true,
          discountCents: true,
          vendor: { select: { shopName: true, slug: true } },
          items: {
            orderBy: { createdAt: "asc" },
            select: { id: true, productName: true, variantLabel: true, unitPriceCents: true, quantity: true },
          },
        },
      },
    },
  });
  const viewer = { userId: user?.id ?? null, recentOrderIds: parseRecentOrders(jar.get(RECENT_ORDERS_COOKIE)?.value) };
  if (!order || !canViewOrder(order, viewer)) notFound();

  const payable = payableTotals(order, order.vendorOrders); // cancelled shop parts aren't collected
  const address = [order.shippingLine1, order.shippingLine2, order.shippingCity, order.shippingDistrict, order.shippingPostal]
    .filter(Boolean)
    .join(", ");

  const card = order.paymentMethod === "PAYHERE";
  const unpaid = card && order.paymentStatus === "PENDING";
  const number = <span className="font-mono text-foreground">{order.orderNumber}</span>;
  const delivery = `each shop will contact you on ${order.shippingPhone} to arrange delivery. Check back here for courier and tracking details.`;
  let heading = "Your order";
  let intro: React.ReactNode;
  if (!card) {
    if (placed === "1") heading = "Thank you — order placed";
    intro = <>Order {number}. Pay cash on delivery; {delivery}</>;
  } else if (order.paymentStatus === "PAID" && order.vendorOrders.every((vo) => vo.status === "CANCELLED")) {
    // e.g. paid on PayHere after the unpaid hold ran out and the order was released
    heading = "Order cancelled";
    intro = <>Order {number} was paid by card but has been cancelled. We&apos;ll arrange your refund.</>;
  } else if (order.paymentStatus === "PAID") {
    if (payhere === "return") heading = "Thank you — payment received";
    intro = <>Order {number} is paid by card; {delivery}</>;
  } else if (order.paymentStatus === "REFUNDED") {
    intro = <>Order {number}. Your card payment was refunded.</>;
  } else if (order.paymentStatus === "FAILED") {
    heading = "Order cancelled";
    intro = <>Order {number} was cancelled before it was paid. Nothing was charged.</>;
  } else if (payhere === "return") {
    heading = "Confirming your payment…";
    intro = <>PayHere is confirming the payment for order {number}. This usually takes a few seconds — refresh this page. If you weren&apos;t charged, pay again or cancel below.</>;
  } else {
    heading = "Payment not completed";
    intro = <>Order {number} is saved but not paid. Its items are held for you for about an hour — pay now, or cancel it.</>;
  }
  const paymentLabel = !card
    ? "Cash on delivery"
    : order.paymentStatus === "PAID"
      ? "Paid by card · PayHere"
      : order.paymentStatus === "REFUNDED"
        ? "Card · refunded"
        : order.paymentStatus === "FAILED"
          ? "Card · not paid"
          : "Card · awaiting payment";
  const cancelledNote = !card
    ? "Cancelled by the shop — nothing to pay"
    : order.paymentStatus === "PAID"
      ? "Cancelled — we'll arrange your refund"
      : "Cancelled — nothing charged";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col items-start gap-2">
        {(placed === "1" || (card && payhere === "return" && order.paymentStatus === "PAID")) && (
          <CheckCircle2 className="size-10 text-primary" aria-hidden />
        )}
        <h1 className="font-heading text-3xl font-bold tracking-tight">{heading}</h1>
        <p className="text-muted-foreground">{intro}</p>
        {unpaid && (
          <div className="mt-2">
            <UnpaidOrderActions orderNumber={order.orderNumber} canPay={canResumePayment(order, new Date())} />
          </div>
        )}
      </div>

      {order.vendorOrders.map((vo) => (
        <section key={vo.id} aria-label={`Items from ${vo.vendor.shopName}`} className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm">
            <span>
              Shipped by{" "}
              <Link href={`/shop/${vo.vendor.slug}`} className="font-medium text-neon-cyan hover:underline">
                {vo.vendor.shopName}
              </Link>
            </span>
            <span className={cn("font-medium", STATUS_TONE[vo.status])}>{STATUS_LABEL[vo.status]}</span>
          </header>
          {vo.status !== "PENDING" && (
            <div className="border-b border-border px-4 py-3">
              <OrderProgress order={vo} hideStatus />
            </div>
          )}
          <ul className="divide-y divide-border text-sm">
            {vo.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 px-4 py-3">
                <span className="min-w-0 break-words">
                  {item.productName}
                  {item.variantLabel && <span className="text-muted-foreground"> · {item.variantLabel}</span>}
                  <span className="text-muted-foreground"> × {item.quantity}</span>
                </span>
                <span className="shrink-0 tabular-nums">{formatLkr(item.unitPriceCents * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-border px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              {vo.status === "CANCELLED" ? cancelledNote : "Shop subtotal"}
            </span>
            <span className={cn("shrink-0 tabular-nums", vo.status === "CANCELLED" && "text-muted-foreground line-through")}>
              {formatLkr(vo.subtotalCents)}
            </span>
          </p>
          {vo.discountCents > 0 && vo.status !== "CANCELLED" && (
            <p className="flex justify-between px-4 pb-3 text-sm">
              <span className="text-muted-foreground">Coupon · pay this shop {formatLkr(partTotalCents(vo))}</span>
              <span className="shrink-0 tabular-nums text-neon-lime">−{formatLkr(vo.discountCents)}</span>
            </p>
          )}
        </section>
      ))}

      <div className="grid gap-6 sm:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4 text-sm">
          <h2 className="font-heading text-base font-semibold">Delivery to</h2>
          <p className="mt-2">{order.shippingName}</p>
          <p className="text-muted-foreground break-words">{address}</p>
          <p className="text-muted-foreground">{order.shippingPhone}</p>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 font-heading text-base font-semibold">Payment · {paymentLabel}</h2>
          <OrderTotals {...payable} couponCode={order.couponCode} />
        </section>
      </div>

      <Link href="/shop" className={buttonVariants({ variant: "outline", size: "lg", className: "self-start px-5" })}>
        Continue shopping
      </Link>
    </div>
  );
}
