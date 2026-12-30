import { formatDateRange } from "@/lib/bookings/rules";
import { formatOrderDate } from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";

/** Pure message builders for every notification event (SMS text + plain-text email). */

export type Sms = { to: string; text: string };
export type Email = { to: string; subject: string; text: string };
/** One message to one recipient, over whichever channels they have contact details for. */
export type Outbound = { sms?: Sms; email?: Email };
export type Contact = { phone?: string | null; email?: string | null };

const BRAND = "acyncravers.lk";

/** Absolute site origin for links in messages (no trailing slash). */
export function siteUrl(env: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  return (env?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

/** Builds an Outbound for a recipient, dropping channels they have no contact for. */
export function toRecipient(contact: Contact, sms: string, email: { subject: string; body: string[] }): Outbound | null {
  const out: Outbound = {};
  if (contact.phone) out.sms = { to: contact.phone, text: sms };
  if (contact.email) {
    out.email = { to: contact.email, subject: email.subject, text: [...email.body, "", `— ${BRAND}`].join("\n") };
  }
  return out.sms || out.email ? out : null;
}

const itemsLabel = (n: number) => `${n} item${n === 1 ? "" : "s"}`;

export type OrderLine = { productName: string; variantLabel: string | null; quantity: number; unitPriceCents: number };

export type OrderPlacedCustomer = {
  orderNumber: string;
  totalCents: number;
  shippingCents?: number;
  shops: { shopName: string; lines: OrderLine[] }[];
  /** Paid up front through PayHere (sent once the payment is confirmed) instead of cash on delivery. */
  paidByCard?: boolean;
};

export function orderPlacedCustomer(o: OrderPlacedCustomer, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/orders/${o.orderNumber}`;
  const lines = o.shops.flatMap((s) => [
    `${s.shopName}:`,
    ...s.lines.map(
      (l) => `  ${l.quantity} × ${l.productName}${l.variantLabel ? ` (${l.variantLabel})` : ""} — ${formatLkr(l.unitPriceCents * l.quantity)}`,
    ),
  ]);
  return toRecipient(
    contact,
    `${BRAND}: order ${o.orderNumber} placed. Total ${formatLkr(o.totalCents)}, ${o.paidByCard ? "paid by card" : "cash on delivery"}. Track: ${link}`,
    {
      subject: `Order ${o.orderNumber} placed`,
      body: [
        `Thanks for your order ${o.orderNumber}.`,
        "",
        ...lines,
        "",
        ...(o.shippingCents ? [`Delivery: ${formatLkr(o.shippingCents)}`] : []),
        `Total: ${formatLkr(o.totalCents)} — ${o.paidByCard ? "paid by card (PayHere)" : "pay cash on delivery"}.`,
        o.shops.length > 1 ? `Each shop ships its part separately.` : `The shop will confirm and ship your order.`,
        "",
        `Track your order: ${link}`,
        `(Ordered as a guest? Open ${base}/orders and enter your order number and mobile number.)`,
      ],
    },
  );
}

export type OrderPlacedVendor = {
  orderNumber: string;
  vendorOrderId: string;
  shopName: string;
  itemCount: number;
  subtotalCents: number;
  /** Paid by card through PayHere: nothing to collect on delivery. */
  paidByCard?: boolean;
};

export function orderPlacedVendor(o: OrderPlacedVendor, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor/orders/${o.vendorOrderId}`;
  return toRecipient(
    contact,
    `${BRAND}: new order ${o.orderNumber} for ${o.shopName} — ${itemsLabel(o.itemCount)}, ${formatLkr(o.subtotalCents)} (${o.paidByCard ? "paid by card" : "COD"}). Confirm: ${link}`,
    {
      subject: `New order ${o.orderNumber} for ${o.shopName}`,
      body: [
        o.paidByCard
          ? `${o.shopName} has a new order paid by card: ${o.orderNumber}. Nothing to collect on delivery.`
          : `${o.shopName} has a new cash-on-delivery order: ${o.orderNumber}.`,
        `${itemsLabel(o.itemCount)}, ${formatLkr(o.subtotalCents)}.`,
        "",
        `Confirm and ship it: ${link}`,
      ],
    },
  );
}

export type OrderShipped = { orderNumber: string; shopName: string; courier: string; trackingNumber: string | null; shippedAt: Date };

export function orderShipped(o: OrderShipped, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/orders/${o.orderNumber}`;
  const via = `${o.courier}${o.trackingNumber ? `, tracking ${o.trackingNumber}` : ""}`;
  return toRecipient(contact, `${BRAND}: ${o.shopName} shipped your order ${o.orderNumber} via ${via}. Track: ${link}`, {
    subject: `Order ${o.orderNumber} shipped by ${o.shopName}`,
    body: [
      `${o.shopName} shipped its part of your order ${o.orderNumber} on ${formatOrderDate(o.shippedAt)}.`,
      `Courier: ${o.courier}`,
      ...(o.trackingNumber ? [`Tracking number: ${o.trackingNumber}`] : []),
      "",
      `Track your order: ${link}`,
    ],
  });
}

export type OrderCancelled = { orderNumber: string; vendorOrderId: string; shopName: string; by: "CUSTOMER" | "VENDOR" | "ADMIN"; reason: string | null };

/** To the customer when the shop or the platform cancelled (or the delivery failed). */
export function orderCancelledCustomer(o: OrderCancelled, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/orders/${o.orderNumber}`;
  const why = o.reason ? ` Reason: ${o.reason}` : "";
  return toRecipient(contact, `${BRAND}: ${o.shopName}'s part of order ${o.orderNumber} was cancelled.${why} Nothing to pay for it. ${link}`, {
    subject: `Order ${o.orderNumber}: ${o.shopName}'s part was cancelled`,
    body: [
      `${o.shopName}'s part of your order ${o.orderNumber} was cancelled by ${o.by === "ADMIN" ? BRAND : "the shop"}.`,
      ...(o.reason ? [`Reason: ${o.reason}`] : []),
      "You don't need to pay for it.",
      "",
      `Your order: ${link}`,
    ],
  });
}

/** To the shop when the customer or the platform cancelled. */
export function orderCancelledVendor(o: OrderCancelled, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor/orders/${o.vendorOrderId}`;
  const who = o.by === "ADMIN" ? BRAND : "the customer";
  return toRecipient(contact, `${BRAND}: order ${o.orderNumber} was cancelled by ${who}. Do not ship it. ${link}`, {
    subject: `Order ${o.orderNumber} cancelled — do not ship`,
    body: [
      `Order ${o.orderNumber} for ${o.shopName} was cancelled by ${who}. The items are back in stock.`,
      ...(o.reason ? [`Reason: ${o.reason}`] : []),
      "",
      `Details: ${link}`,
    ],
  });
}

export type ReturnNotice = { id: string; requestNumber: string; orderNumber: string; shopName: string; amountCents: number; note: string | null; sendBack: boolean };

export function returnRequestedVendor(r: ReturnNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor/returns/${r.id}`;
  return toRecipient(contact, `${BRAND}: return request ${r.requestNumber} for order ${r.orderNumber}, ${formatLkr(r.amountCents)}. Answer: ${link}`, {
    subject: `Return request ${r.requestNumber} for order ${r.orderNumber}`,
    body: [`A customer asked ${r.shopName} for a refund of ${formatLkr(r.amountCents)} on order ${r.orderNumber}.`, "", `Approve or reject it: ${link}`],
  });
}

/** Approved / rejected / refunded, to the customer. */
export function returnUpdatedCustomer(r: ReturnNotice, event: "approved" | "rejected" | "refunded", contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/orders/${r.orderNumber}`;
  const text = {
    approved: `your refund of ${formatLkr(r.amountCents)} from ${r.shopName} is approved.${r.sendBack ? " The shop will arrange the return with you." : ""}`,
    rejected: `${r.shopName} rejected your request ${r.requestNumber}. You can ask us to review it.`,
    refunded: `your refund of ${formatLkr(r.amountCents)} for order ${r.orderNumber} is marked as paid.`,
  }[event];
  return toRecipient(contact, `${BRAND}: ${text} ${link}`, {
    subject: `Request ${r.requestNumber} ${event}`,
    body: [
      `${text[0].toUpperCase()}${text.slice(1)}`,
      ...(r.note && event !== "refunded" ? [`Note: ${r.note}`] : []),
      ...(event === "refunded" ? ["If you haven't received it, reply to the shop or contact us."] : []),
      "",
      `Your order: ${link}`,
    ],
  });
}

export function passwordChanged(email: string, base = siteUrl()): Outbound | null {
  return toRecipient({ email }, "", {
    subject: "Your password was changed",
    body: [
      `The password for your ${BRAND} account was just changed, and all devices were signed out.`,
      "",
      `If this wasn't you, reset it now: ${base}/forgot-password`,
    ],
  });
}

export function vendorApproved(o: { shopName: string }, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/become-a-vendor`;
  return toRecipient(contact, `${BRAND}: your shop ${o.shopName} is approved! Pick a plan to start selling: ${link}`, {
    subject: `${o.shopName} is approved`,
    body: [
      `Good news — your vendor application for ${o.shopName} is approved.`,
      "Choose a plan and pay for it to make your shop public, then add your products.",
      "",
      `Open your shop: ${link}`,
    ],
  });
}

export function vendorRejected(o: { shopName: string; reason: string }, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/become-a-vendor`;
  return toRecipient(contact, `${BRAND}: your application for ${o.shopName} was not approved. Reason and next steps: ${link}`, {
    subject: `Your application for ${o.shopName}`,
    body: [
      `Your vendor application for ${o.shopName} was not approved.`,
      `Reason: ${o.reason}`,
      "",
      `You can update and re-submit it here: ${link}`,
    ],
  });
}

export function vendorSuspended(o: { shopName: string; reason: string }, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor`;
  return toRecipient(contact, `${BRAND}: your shop ${o.shopName} is suspended and takes no new orders. Please finish open orders. Reason: ${link}`, {
    subject: `${o.shopName} is suspended`,
    body: [
      `Your shop ${o.shopName} is suspended. Customers can't see it or place new orders or bookings.`,
      `Reason: ${o.reason}`,
      "",
      "Please still deliver your open orders and confirmed bookings, and answer returns.",
      "If your plan renews by card, it keeps renewing until you turn that off on the Subscription page.",
      "",
      `Open your shop: ${link}`,
      `Think this is a mistake? Contact us: ${base}/help`,
    ],
  });
}

export function vendorRestored(o: { shopName: string }, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor`;
  return toRecipient(contact, `${BRAND}: your shop ${o.shopName} is no longer suspended. Check your plan and listings: ${link}`, {
    subject: `${o.shopName} is no longer suspended`,
    body: [
      `Your shop ${o.shopName} is no longer suspended.`,
      "Customers can see it and order again while your plan is paid.",
      "",
      `Open your shop: ${link}`,
    ],
  });
}

export type SubscriptionNotice = { shopName: string; planName: string; periodEnd: Date; graceEnd: Date };

export function subscriptionDue(o: SubscriptionNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor/subscription`;
  return toRecipient(
    contact,
    `${BRAND}: your ${o.planName} plan for ${o.shopName} has ended. Renew by ${formatOrderDate(o.graceEnd)} to keep your shop visible: ${link}`,
    {
      subject: `Renew your ${o.planName} plan for ${o.shopName}`,
      body: [
        `Your ${o.planName} plan for ${o.shopName} ended on ${formatOrderDate(o.periodEnd)}.`,
        `Your shop stays visible until ${formatOrderDate(o.graceEnd)}. Renew before then to keep selling.`,
        "",
        `Renew: ${link}`,
      ],
    },
  );
}

export function subscriptionExpired(o: SubscriptionNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = `${base}/vendor/subscription`;
  return toRecipient(
    contact,
    `${BRAND}: your ${o.planName} plan for ${o.shopName} has expired and your shop is hidden. Renew to reopen it: ${link}`,
    {
      subject: `${o.shopName} is hidden — plan expired`,
      body: [
        `Your ${o.planName} plan for ${o.shopName} expired, so your shop and products are hidden from customers.`,
        "Your products and orders are kept. Renew your plan to make the shop public again.",
        "",
        `Renew: ${link}`,
      ],
    },
  );
}

// ---------- Rental bookings (T-21) ----------

export type BookingNotice = {
  bookingNumber: string;
  bookingId: string;
  rentalName: string;
  shopName: string;
  startDate: Date;
  endDate: Date;
  quantity: number;
  finalPriceCents: number | null;
  depositCents: number | null;
  depositMethod: "PAYHERE" | "ON_DELIVERY" | null;
  depositPaid: boolean;
  vendorNote: string | null;
  declineReason: string | null;
  contactName: string;
};

const what = (b: BookingNotice) => `${b.quantity} × ${b.rentalName}, ${formatDateRange(b.startDate, b.endDate)}`;
const customerLink = (b: BookingNotice, base: string) => `${base}/bookings/${b.bookingNumber}`;
const vendorLink = (b: BookingNotice, base: string) => `${base}/vendor/bookings/${b.bookingId}`;

function depositLine(b: BookingNotice): string {
  if (!b.depositCents) return "No deposit.";
  const amount = formatLkr(b.depositCents);
  if (b.depositPaid) return `Deposit ${amount} paid by card.`;
  return b.depositMethod === "ON_DELIVERY" ? `Deposit ${amount}, paid on delivery.` : `Deposit ${amount}.`;
}

/** New request → the shop. */
export function bookingRequestedVendor(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = vendorLink(b, base);
  return toRecipient(contact, `${BRAND}: booking request ${b.bookingNumber} for ${what(b)}. Send a quote: ${link}`, {
    subject: `Booking request ${b.bookingNumber} — ${b.rentalName}`,
    body: [`${b.contactName} asked to rent ${what(b)} from ${b.shopName}.`, "", `Reply with a quote or decline: ${link}`],
  });
}

/** Shop quoted (or re-quoted) → the customer. */
export function bookingQuotedCustomer(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = customerLink(b, base);
  const price = formatLkr(b.finalPriceCents ?? 0);
  return toRecipient(contact, `${BRAND}: ${b.shopName} quoted ${price} for booking ${b.bookingNumber}. ${depositLine(b)} Accept: ${link}`, {
    subject: `Quote for booking ${b.bookingNumber}`,
    body: [
      `${b.shopName} sent a quote for ${what(b)}.`,
      `Price: ${price}. ${depositLine(b)}`,
      ...(b.vendorNote ? [`Note from the shop: ${b.vendorNote}`] : []),
      "",
      `Accept it to confirm your booking: ${link}`,
    ],
  });
}

/** Booking confirmed → the customer. */
export function bookingConfirmedCustomer(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = customerLink(b, base);
  return toRecipient(contact, `${BRAND}: booking ${b.bookingNumber} confirmed — ${what(b)}. ${depositLine(b)} Details: ${link}`, {
    subject: `Booking ${b.bookingNumber} confirmed`,
    body: [
      `Your booking with ${b.shopName} is confirmed: ${what(b)}.`,
      `Price: ${formatLkr(b.finalPriceCents ?? 0)}. ${depositLine(b)}`,
      "",
      `Booking details: ${link}`,
    ],
  });
}

/** Booking confirmed → the shop. */
export function bookingConfirmedVendor(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = vendorLink(b, base);
  return toRecipient(contact, `${BRAND}: booking ${b.bookingNumber} confirmed by the customer — ${what(b)}. ${depositLine(b)} ${link}`, {
    subject: `Booking ${b.bookingNumber} confirmed`,
    body: [
      `${b.contactName} accepted your quote: ${what(b)}.`,
      `Price: ${formatLkr(b.finalPriceCents ?? 0)}. ${depositLine(b)}`,
      "",
      `Booking details: ${link}`,
    ],
  });
}

/** Shop declined → the customer. */
export function bookingDeclinedCustomer(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = customerLink(b, base);
  return toRecipient(contact, `${BRAND}: ${b.shopName} can't take booking ${b.bookingNumber}. Details: ${link}`, {
    subject: `Booking ${b.bookingNumber} declined`,
    body: [`${b.shopName} declined your request for ${what(b)}.`, ...(b.declineReason ? [`Reason: ${b.declineReason}`] : []), "", `Details: ${link}`],
  });
}

/** Customer cancelled → the shop. */
export function bookingCancelledVendor(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = vendorLink(b, base);
  return toRecipient(contact, `${BRAND}: booking ${b.bookingNumber} (${what(b)}) was cancelled by the customer. ${link}`, {
    subject: `Booking ${b.bookingNumber} cancelled`,
    body: [`${b.contactName} cancelled the booking request for ${what(b)}.`, "", `Details: ${link}`],
  });
}

/** Shop marked the rental completed → the customer. */
export function bookingCompletedCustomer(b: BookingNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = customerLink(b, base);
  return toRecipient(contact, `${BRAND}: booking ${b.bookingNumber} with ${b.shopName} is completed. Thanks for renting! ${link}`, {
    subject: `Booking ${b.bookingNumber} completed`,
    body: [`${b.shopName} marked your rental of ${what(b)} as completed.`, "Any deposit refund is settled directly with the shop.", "", `Details: ${link}`],
  });
}

// ---------- Lost & Found (T-39) ----------
// Never put a phone number or the private proof detail in these: the site shows them only to the right person.

export type LostFoundNotice = { postId: string; title: string; kind: "LOST" | "FOUND" };

const postLink = (n: LostFoundNotice, base: string) => `${base}/lost-found/${n.postId}`;

/** New reply → the poster. */
export function lostFoundReceived(n: LostFoundNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = postLink(n, base);
  const news = n.kind === "LOST" ? `someone may have found "${n.title}"` : `someone says "${n.title}" is theirs`;
  return toRecipient(contact, `${BRAND}: ${news}. Check their reply: ${link}`, {
    subject: `New reply: ${n.title}`,
    body: [
      n.kind === "LOST" ? `Someone may have found "${n.title}".` : `Someone says "${n.title}" is theirs.`,
      "Read their details and answer. Nobody sees your number until there is a match.",
      "",
      `Check the reply: ${link}`,
    ],
  });
}

/** The owner of a lost item said "that's mine" → the finder. */
export function lostFoundClaimed(n: LostFoundNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = postLink(n, base);
  return toRecipient(contact, `${BRAND}: the owner says "${n.title}" is theirs. Check their proof: ${link}`, {
    subject: `Check the proof: ${n.title}`,
    body: [
      `The owner says the item you found ("${n.title}") is theirs.`,
      "Compare their private detail with the item. If it matches, confirm and you'll both see each other's number.",
      "",
      `Check it: ${link}`,
    ],
  });
}

/** The finder confirmed → both people. */
export function lostFoundMatched(n: LostFoundNotice, contact: Contact, base = siteUrl()): Outbound | null {
  const link = postLink(n, base);
  return toRecipient(contact, `${BRAND}: it's a match for "${n.title}"! See their number: ${link}`, {
    subject: `It's a match: ${n.title}`,
    body: [`"${n.title}" is matched. You can now see each other's number on the site.`, "Meet in a public place and never pay first.", "", `Open it: ${link}`],
  });
}

/** Not a match → the other side, by email only. */
export function lostFoundDeclined(n: LostFoundNotice, contact: Contact, base = siteUrl()): Outbound | null {
  return toRecipient({ email: contact.email }, "", {
    subject: `Not a match: ${n.title}`,
    body: [`"${n.title}" wasn't a match this time.`, "", `Open the post: ${postLink(n, base)}`],
  });
}

/** Forgot password → a one-time link, by email only. */
export function passwordReset(token: string, minutes: number, contact: Contact, base = siteUrl()): Outbound | null {
  return toRecipient({ email: contact.email }, "", {
    subject: "Set a new password",
    body: [
      "Someone asked to reset the password for this account.",
      "",
      `Set a new password: ${base}/reset-password?token=${token}`,
      "",
      `The link works once, for ${minutes} minutes. If this wasn't you, ignore this email and your password stays the same.`,
    ],
  });
}
