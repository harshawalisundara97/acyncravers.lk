import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { OrderTotals } from "@/components/cart/cart-lines";
import { CartSkeleton } from "@/components/cart/cart-view";
import { OrderProgress } from "@/components/orders/order-progress";
import { ReturnSummary, returnSummarySelect } from "@/components/returns/return-summary";
import { NoteField, TextField } from "@/components/finance/field";
import { ActionForm } from "@/components/ui/action-form";
import { UnpaidOrderActions } from "@/components/orders/unpaid-order-actions";
import { ContactButtons } from "@/components/vendors/contact-buttons";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/guards";
import { canResumePayment } from "@/lib/checkout/payhere";
import { RECENT_ORDERS_COOKIE, canViewOrder, parseRecentOrders } from "@/lib/checkout/recent-orders";
import { db } from "@/lib/db";
import { getPlatformSettings } from "@/lib/finance/server";
import { cancelMyOrderPart } from "@/lib/orders/actions";
import { STATUS_LABEL, STATUS_TONE, customerCanCancel, partTotalCents, payableTotals } from "@/lib/orders/rules";
import { escalateReturn, withdrawReturn } from "@/lib/returns/actions";
import { canRequestReturn, claimedUnits } from "@/lib/returns/rules";
import { requestNow } from "@/lib/storefront/queries";
import { formatLkr } from "@/lib/subscriptions/rules";
import { publicContactPhone } from "@/lib/vendors/contact";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

/**
 * Order confirmation (`?placed=1` after a COD checkout, `?placed=earlier` when a repeat had other details, `?payhere=return|cancelled` back from PayHere)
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
          cancelledBy: true,
          cancelReason: true,
          commissionBps: true,
          returnRequests: { orderBy: { createdAt: "desc" }, select: returnSummarySelect },
          subtotalCents: true,
          shippingCents: true,
          discountCents: true,
          vendor: { select: { shopName: true, slug: true, isDemo: true, contactPhone: true } },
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

  const [now, { returnWindowDays }] = await Promise.all([requestNow(), getPlatformSettings()]);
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
    if (order.vendorOrders.every((vo) => vo.status === "CANCELLED")) {
      heading = "Order cancelled";
      intro = <>Order {number} was cancelled. There is nothing to pay.</>;
    } else if (order.vendorOrders.every((vo) => vo.status === "CANCELLED" || vo.status === "DELIVERED")) {
      intro = <>Order {number} was delivered.</>;
    } else {
      intro = <>Order {number}. Pay cash on delivery; {delivery}</>;
    }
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
    ? order.paymentStatus === "REFUNDED"
      ? "Cash on delivery · refunded"
      : order.paymentStatus === "PAID"
        ? "Cash on delivery · paid"
        : "Cash on delivery"
    : order.paymentStatus === "PAID"
      ? "Paid by card · PayHere"
      : order.paymentStatus === "REFUNDED"
        ? "Card · refunded"
        : order.paymentStatus === "FAILED"
          ? "Card · not paid"
          : "Card · awaiting payment";
  const cancelledNote = !card
    ? "Cancelled — nothing to pay"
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
        {placed === "earlier" && (
          <p role="alert" className="rounded-lg border border-neon-cyan/40 bg-neon-cyan/10 px-4 py-3 text-sm">
            You already placed this order, so the details you just entered were not saved. Check the delivery address, phone number and
            payment below.
            {order.vendorOrders.some((vo) => customerCanCancel(vo.status)) && " If something is wrong, cancel this order and place a new one."}
          </p>
        )}
        {unpaid && (
          <div className="mt-2">
            <UnpaidOrderActions orderNumber={order.orderNumber} canPay={canResumePayment(order, new Date())} />
          </div>
        )}
      </div>

      {order.vendorOrders.map((vo) => {
        const phone = publicContactPhone(vo.vendor);
        return (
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
              <span className="text-muted-foreground">Coupon</span>
              <span className="shrink-0 tabular-nums text-neon-lime">−{formatLkr(vo.discountCents)}</span>
            </p>
          )}
          {vo.commissionBps !== null && vo.status !== "CANCELLED" && (
            <>
              <p className="flex justify-between px-4 pb-3 text-sm">
                <span className="text-muted-foreground">Delivery</span>
                <span className="shrink-0 tabular-nums">{vo.shippingCents === 0 ? "Free" : formatLkr(vo.shippingCents)}</span>
              </p>
              <p className="flex justify-between px-4 pb-3 text-sm font-medium">
                <span>{card ? "Total for this shop" : "Cash for this shop"}</span>
                <span className="shrink-0 tabular-nums">{formatLkr(partTotalCents(vo))}</span>
              </p>
            </>
          )}
          {!card && customerCanCancel(vo.status) && (
            <details className="border-t border-border px-4 py-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Cancel items from {vo.vendor.shopName}</summary>
              <ActionForm action={cancelMyOrderPart} submit="Cancel these items" variant="outline" className="mt-3" confirm="Cancel these items? This can't be undone.">
                <input type="hidden" name="id" value={vo.id} />
                <TextField id={`reason-${vo.id}`} name="reason" label="Reason (optional)" maxLength={300} />
              </ActionForm>
            </details>
          )}
          {vo.returnRequests.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 border-t border-border px-4 py-3">
              <ReturnSummary request={r} />
              {r.status === "REQUESTED" && (
                <ActionForm action={withdrawReturn} submit="Withdraw request" variant="outline">
                  <input type="hidden" name="id" value={r.id} />
                </ActionForm>
              )}
              {r.status === "REJECTED" && !r.escalatedAt && (
                <ActionForm action={escalateReturn} submit="Ask acyncravers.lk to review" variant="outline">
                  <input type="hidden" name="id" value={r.id} />
                  <NoteField id={`escalate-${r.id}`} name="note" label="Why do you disagree?" required minLength={10} maxLength={300} />
                </ActionForm>
              )}
            </div>
          ))}
          {canRequestReturn({ ...vo, paymentMethod: order.paymentMethod }, returnWindowDays, now) &&
            vo.items.some((i) => i.quantity > (claimedUnits(vo.returnRequests).get(i.id) ?? 0)) && (
              <p className="border-t border-border px-4 py-3 text-sm">
                <Link href={`/orders/${order.orderNumber}/return/${vo.id}`} className="text-neon-cyan hover:underline">
                  Something wrong? Return items or ask for a refund →
                </Link>
              </p>
            )}
          <div className="flex flex-col gap-2 border-t border-border px-4 py-3 text-sm">
            {phone ? (
              <>
                <p className="text-muted-foreground">Questions about this delivery? Ask {vo.vendor.shopName}:</p>
                <ContactButtons phone={phone} name={vo.vendor.shopName} message={`Hi ${vo.vendor.shopName}, I have a question about my order ${order.orderNumber}: `} />
              </>
            ) : (
              <p className="text-muted-foreground">{vo.vendor.shopName} hasn&apos;t added a contact number yet.</p>
            )}
            <p className="text-muted-foreground">
              No answer?{" "}
              <Link href="/help" className="text-neon-cyan hover:underline">
                Get help from acyncravers.lk
              </Link>
            </p>
          </div>
        </section>
        );
      })}

      <div className="grid gap-6 sm:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4 text-sm">
          <h2 className="font-heading text-base font-semibold">Delivery to</h2>
          <p className="mt-2">{order.shippingName}</p>
          <p className="text-muted-foreground break-words">{address}</p>
          <p className="text-muted-foreground">{order.shippingPhone}</p>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 font-heading text-base font-semibold">Payment · {paymentLabel}</h2>
          <OrderTotals {...payable} couponCode={order.couponCode} shippingUnknown={order.vendorOrders.every((vo) => vo.commissionBps === null)} />
        </section>
      </div>

      <Link href="/shop" className={buttonVariants({ variant: "outline", size: "lg", className: "self-start px-5" })}>
        Continue shopping
      </Link>
    </div>
  );
}
