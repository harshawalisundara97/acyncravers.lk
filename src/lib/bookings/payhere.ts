import { splitName, type PayhereForm } from "@/lib/checkout/payhere";
import { checkoutHash, formatAmount } from "@/lib/payhere/hash";

/**
 * PayHere `order_id` for a rental deposit: `BKG-<bookingId>-<base36 time>` (each attempt unique).
 * Shares `/api/payhere/notify` with orders (`ORD-`) and subscriptions (`SUB-`).
 */
export function bookingPayhereId(bookingId: string, now: Date): string {
  return `BKG-${bookingId}-${now.getTime().toString(36)}`;
}

/** Booking id from a PayHere `order_id`, or `null` when it isn't a rental deposit. */
export function bookingIdFromPayhereId(payhereOrderId: string): string | null {
  return /^BKG-([a-z0-9]{10,40})-[a-z0-9]{1,12}$/.exec(payhereOrderId)?.[1] ?? null;
}

/** Signed one-time PayHere checkout fields for a booking's deposit (the hash is made server-side). */
export function bookingDepositForm(input: {
  config: { merchantId: string; merchantSecret: string; baseUrl: string };
  booking: { id: string; bookingNumber: string; depositCents: number; rentalName: string; contactName: string; contactPhone: string; location: string | null };
  email: string;
  siteUrl: string;
  notifyUrl: string;
  now: Date;
}): PayhereForm {
  const { config, booking } = input;
  const orderId = bookingPayhereId(booking.id, input.now);
  const amount = formatAmount(booking.depositCents);
  const name = splitName(booking.contactName);
  const back = `${input.siteUrl}/bookings/${booking.bookingNumber}`;
  return {
    action: `${config.baseUrl}/pay/checkout`,
    fields: {
      merchant_id: config.merchantId,
      return_url: `${back}?payhere=return`,
      cancel_url: `${back}?payhere=cancelled`,
      notify_url: input.notifyUrl,
      first_name: name.first,
      last_name: name.last,
      email: input.email,
      phone: booking.contactPhone,
      address: (booking.location ?? "Sri Lanka").slice(0, 100),
      city: "Sri Lanka",
      country: "Sri Lanka",
      order_id: orderId,
      items: `Deposit — ${booking.rentalName} (booking ${booking.bookingNumber})`.slice(0, 200),
      currency: "LKR",
      amount,
      hash: checkoutHash(config.merchantId, orderId, amount, "LKR", config.merchantSecret),
    },
  };
}
