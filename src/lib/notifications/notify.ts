import "server-only";
import { db } from "@/lib/db";
import { partTotalCents } from "@/lib/orders/rules";
import { graceEnd } from "@/lib/subscriptions/rules";
import { sendEmail, sendSms } from "./adapters";
import {
  bookingCancelledVendor,
  bookingCompletedCustomer,
  bookingConfirmedCustomer,
  bookingConfirmedVendor,
  bookingDeclinedCustomer,
  bookingQuotedCustomer,
  bookingRequestedVendor,
  type BookingNotice,
  lostFoundClaimed,
  lostFoundDeclined,
  lostFoundMatched,
  lostFoundReceived,
  orderCancelledCustomer,
  orderCancelledVendor,
  orderPlacedCustomer,
  orderPlacedVendor,
  orderShipped,
  passwordChanged,
  returnRequestedVendor,
  returnUpdatedCustomer,
  subscriptionDue,
  subscriptionExpired,
  vendorApproved,
  vendorRejected,
  vendorRestored,
  vendorSuspended,
  type Outbound,
} from "./messages";

/**
 * Event senders. Call them only after the change has committed (via `after()` in actions,
 * so they never delay or fail the response). They never throw: every failure is logged.
 */

export type DeliveryResult = { sent: number; failed: number };

/** Sends every SMS/email in parallel; logs each failure (no message content or contact details). */
export async function deliver(event: string, messages: (Outbound | null)[]): Promise<DeliveryResult> {
  const jobs = messages.flatMap((m) => [
    ...(m?.sms ? [{ channel: "sms", run: () => sendSms(m.sms!) }] : []),
    ...(m?.email ? [{ channel: "email", run: () => sendEmail(m.email!) }] : []),
  ]);
  const results = await Promise.allSettled(jobs.map((j) => j.run()));
  let failed = 0;
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      failed++;
      console.error(`[notifications] ${event}: ${jobs[i].channel} failed —`, r.reason instanceof Error ? r.reason.message : r.reason);
    }
  });
  return { sent: results.length - failed, failed };
}

async function safely(event: string, build: () => Promise<(Outbound | null)[]>): Promise<DeliveryResult> {
  try {
    return await deliver(event, await build());
  } catch (error) {
    console.error(`[notifications] ${event}: could not prepare messages —`, error instanceof Error ? error.message : error);
    return { sent: 0, failed: 1 };
  }
}

const contactSelect = { phone: true, email: true } as const;

/** Order placed: the customer (checkout phone + guest or account email) and each vendor in the order. */
export function notifyOrderPlaced(orderId: string) {
  return safely("order-placed", async () => {
    const order = await db.order.findUnique({
      where: { id: orderId },
      select: {
        orderNumber: true,
        totalCents: true,
        shippingCents: true,
        paymentMethod: true,
        shippingPhone: true,
        guestEmail: true,
        customer: { select: { email: true } },
        vendorOrders: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            subtotalCents: true,
            shippingCents: true,
            discountCents: true,
            vendor: { select: { shopName: true, user: { select: contactSelect } } },
            items: { select: { productName: true, variantLabel: true, quantity: true, unitPriceCents: true } },
          },
        },
      },
    });
    if (!order) return [];
    const customer = orderPlacedCustomer(
      {
        orderNumber: order.orderNumber,
        totalCents: order.totalCents,
        shippingCents: order.shippingCents,
        shops: order.vendorOrders.map((vo) => ({ shopName: vo.vendor.shopName, lines: vo.items })),
        paidByCard: order.paymentMethod === "PAYHERE",
      },
      { phone: order.shippingPhone, email: order.guestEmail ?? order.customer?.email },
    );
    const vendors = order.vendorOrders.map((vo) =>
      orderPlacedVendor(
        {
          orderNumber: order.orderNumber,
          vendorOrderId: vo.id,
          shopName: vo.vendor.shopName,
          itemCount: vo.items.reduce((n, i) => n + i.quantity, 0),
          subtotalCents: partTotalCents(vo), // what the customer pays for this part, delivery included
          paidByCard: order.paymentMethod === "PAYHERE",
        },
        vo.vendor.user,
      ),
    );
    return [customer, ...vendors];
  });
}

/** A vendor shipped its part of an order: the customer gets the courier + tracking number. */
export function notifyOrderShipped(vendorOrderId: string) {
  return safely("order-shipped", async () => {
    const vo = await db.vendorOrder.findUnique({
      where: { id: vendorOrderId },
      select: {
        status: true,
        courier: true,
        trackingNumber: true,
        shippedAt: true,
        vendor: { select: { shopName: true } },
        order: { select: { orderNumber: true, shippingPhone: true, guestEmail: true, customer: { select: { email: true } } } },
      },
    });
    if (!vo || vo.status !== "SHIPPED" || !vo.courier || !vo.shippedAt) return [];
    return [
      orderShipped(
        { orderNumber: vo.order.orderNumber, shopName: vo.vendor.shopName, courier: vo.courier, trackingNumber: vo.trackingNumber, shippedAt: vo.shippedAt },
        { phone: vo.order.shippingPhone, email: vo.order.guestEmail ?? vo.order.customer?.email },
      ),
    ];
  });
}

/** A shop part was cancelled: tell everyone who didn't do it. */
export function notifyOrderCancelled(vendorOrderId: string) {
  return safely("order-cancelled", async () => {
    const vo = await db.vendorOrder.findUnique({
      where: { id: vendorOrderId },
      select: {
        id: true,
        cancelledBy: true,
        cancelReason: true,
        vendor: { select: { shopName: true, user: { select: contactSelect } } },
        order: { select: { orderNumber: true, shippingPhone: true, guestEmail: true, customer: { select: { email: true } } } },
      },
    });
    if (!vo?.cancelledBy) return [];
    const notice = { orderNumber: vo.order.orderNumber, vendorOrderId: vo.id, shopName: vo.vendor.shopName, by: vo.cancelledBy, reason: vo.cancelReason };
    return [
      vo.cancelledBy === "CUSTOMER" ? null : orderCancelledCustomer(notice, { phone: vo.order.shippingPhone, email: vo.order.guestEmail ?? vo.order.customer?.email }),
      vo.cancelledBy === "VENDOR" ? null : orderCancelledVendor(notice, vo.vendor.user),
    ];
  });
}

/** Return request steps: a new request → the shop; approved / rejected / refunded → the customer. */
export function notifyReturn(requestId: string, event: "requested" | "approved" | "rejected" | "refunded") {
  return safely(`return-${event}`, async () => {
    const r = await db.returnRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        requestNumber: true,
        type: true,
        requestedCents: true,
        approvedCents: true,
        decisionNote: true,
        vendorOrder: {
          select: {
            vendor: { select: { shopName: true, user: { select: contactSelect } } },
            order: { select: { orderNumber: true, shippingPhone: true, guestEmail: true, customer: { select: { email: true } } } },
          },
        },
      },
    });
    if (!r) return [];
    const { vendor, order } = r.vendorOrder;
    const notice = {
      id: r.id,
      requestNumber: r.requestNumber,
      orderNumber: order.orderNumber,
      shopName: vendor.shopName,
      amountCents: r.approvedCents ?? r.requestedCents,
      note: r.decisionNote,
      sendBack: r.type === "RETURN",
    };
    if (event === "requested") return [returnRequestedVendor(notice, vendor.user)];
    return [returnUpdatedCustomer(notice, event, { phone: order.shippingPhone, email: order.guestEmail ?? order.customer?.email })];
  });
}

export function notifyPasswordChanged(email: string) {
  return safely("password-changed", async () => [passwordChanged(email)]);
}

/** Admin approved or rejected a vendor application (sent according to its current status). */
export function notifyVendorReviewed(vendorId: string) {
  return safely("vendor-reviewed", async () => {
    const vendor = await db.vendor.findUnique({
      where: { id: vendorId },
      select: { shopName: true, status: true, rejectionReason: true, user: { select: contactSelect } },
    });
    if (vendor?.status === "APPROVED") return [vendorApproved(vendor, vendor.user)];
    if (vendor?.status === "REJECTED") return [vendorRejected({ shopName: vendor.shopName, reason: vendor.rejectionReason ?? "—" }, vendor.user)];
    return [];
  });
}

/** Admin suspended or restored a shop (sent according to its current status). */
export function notifyVendorSuspension(vendorId: string) {
  return safely("vendor-suspension", async () => {
    const vendor = await db.vendor.findUnique({
      where: { id: vendorId },
      select: { shopName: true, status: true, suspensionReason: true, user: { select: contactSelect } },
    });
    if (vendor?.status === "SUSPENDED") return [vendorSuspended({ shopName: vendor.shopName, reason: vendor.suspensionReason ?? "—" }, vendor.user)];
    if (vendor?.status === "APPROVED") return [vendorRestored(vendor, vendor.user)];
    return [];
  });
}

/** Daily expiry job results: PAST_DUE → "renew within the grace period", EXPIRED → "shop hidden". */
export function notifySubscriptionChanges({ pastDue, expired }: { pastDue: string[]; expired: string[] }) {
  return safely("subscription-status", async () => {
    const ids = [...pastDue, ...expired];
    if (ids.length === 0) return [];
    const subs = await db.subscription.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        currentPeriodEnd: true,
        plan: { select: { name: true } },
        vendor: { select: { shopName: true, user: { select: contactSelect } } },
      },
    });
    const expiredIds = new Set(expired);
    return subs
      .filter((s) => s.currentPeriodEnd)
      .map((s) => {
        const notice = { shopName: s.vendor.shopName, planName: s.plan.name, periodEnd: s.currentPeriodEnd!, graceEnd: graceEnd(s.currentPeriodEnd!) };
        return expiredIds.has(s.id) ? subscriptionExpired(notice, s.vendor.user) : subscriptionDue(notice, s.vendor.user);
      });
  });
}

export type BookingEvent = "requested" | "quoted" | "confirmed" | "declined" | "cancelled" | "completed";

/**
 * A rental booking step (T-21): requested/cancelled → the shop; quoted/declined/completed → the
 * customer (booking phone + account email); confirmed → both.
 */
export function notifyBooking(bookingId: string, event: BookingEvent) {
  return safely(`booking-${event}`, async () => {
    const b = await db.rentalBooking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        bookingNumber: true,
        rentalName: true,
        startDate: true,
        endDate: true,
        quantity: true,
        finalPriceCents: true,
        depositCents: true,
        depositMethod: true,
        depositStatus: true,
        vendorNote: true,
        declineReason: true,
        contactName: true,
        contactPhone: true,
        customer: { select: { email: true } },
        vendor: { select: { shopName: true, user: { select: contactSelect } } },
      },
    });
    if (!b) return [];
    const notice: BookingNotice = {
      bookingNumber: b.bookingNumber,
      bookingId: b.id,
      rentalName: b.rentalName,
      shopName: b.vendor.shopName,
      startDate: b.startDate,
      endDate: b.endDate,
      quantity: b.quantity,
      finalPriceCents: b.finalPriceCents,
      depositCents: b.depositCents,
      depositMethod: b.depositMethod,
      depositPaid: b.depositStatus === "PAID" && b.depositMethod === "PAYHERE",
      vendorNote: b.vendorNote,
      declineReason: b.declineReason,
      contactName: b.contactName,
    };
    const customer = { phone: b.contactPhone, email: b.customer.email };
    const shop = b.vendor.user;
    switch (event) {
      case "requested":
        return [bookingRequestedVendor(notice, shop)];
      case "quoted":
        return [bookingQuotedCustomer(notice, customer)];
      case "confirmed":
        return [bookingConfirmedCustomer(notice, customer), bookingConfirmedVendor(notice, shop)];
      case "declined":
        return [bookingDeclinedCustomer(notice, customer)];
      case "cancelled":
        return [bookingCancelledVendor(notice, shop)];
      case "completed":
        return [bookingCompletedCustomer(notice, customer)];
    }
  });
}

export type LostFoundEvent = "received" | "claimed" | "matched" | "declined";

/**
 * A Lost & Found step (T-39): received → the poster; claimed → the finder who replied; matched → both;
 * declined → `to`, the side that didn't decline. Uses the numbers typed on the post and the reply.
 */
export function notifyLostFound(replyId: string, event: LostFoundEvent, to: "poster" | "replier" = "replier") {
  return safely(`lost-found-${event}`, async () => {
    const reply = await db.lostFoundReply.findUnique({
      where: { id: replyId },
      select: {
        contactPhone: true,
        user: { select: { email: true } },
        post: { select: { id: true, title: true, kind: true, contactPhone: true, user: { select: { email: true } } } },
      },
    });
    if (!reply) return [];
    const notice = { postId: reply.post.id, title: reply.post.title, kind: reply.post.kind };
    const poster = { phone: reply.post.contactPhone, email: reply.post.user.email };
    const replier = { phone: reply.contactPhone, email: reply.user.email };
    switch (event) {
      case "received":
        return [lostFoundReceived(notice, poster)];
      case "claimed":
        return [lostFoundClaimed(notice, replier)];
      case "matched":
        return [lostFoundMatched(notice, poster), lostFoundMatched(notice, replier)];
      case "declined":
        return [lostFoundDeclined(notice, to === "poster" ? poster : replier)];
    }
  });
}
