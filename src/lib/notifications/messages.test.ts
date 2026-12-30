import { describe, expect, it } from "vitest";
import { formatOrderDate } from "@/lib/orders/rules";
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
  orderPlacedCustomer,
  orderPlacedVendor,
  orderShipped,
  siteUrl,
  subscriptionDue,
  subscriptionExpired,
  toRecipient,
  vendorApproved,
  vendorRejected,
  vendorRestored,
  vendorSuspended,
} from "./messages";

const BASE = "https://acyncravers.lk";
const both = { phone: "+94771234567", email: "nimal@example.com" };

describe("siteUrl", () => {
  it("strips trailing slashes and falls back to localhost", () => {
    expect(siteUrl("https://acyncravers.lk/")).toBe("https://acyncravers.lk");
    expect(siteUrl(undefined)).toBe("http://localhost:3000");
    expect(siteUrl("  ")).toBe("http://localhost:3000");
  });
});

describe("toRecipient", () => {
  it("drops channels without contact details", () => {
    expect(toRecipient({ phone: "+94771234567" }, "hi", { subject: "s", body: ["b"] })).toEqual({ sms: { to: "+94771234567", text: "hi" } });
    expect(toRecipient({ email: "a@b.lk", phone: null }, "hi", { subject: "s", body: ["b"] })?.sms).toBeUndefined();
    expect(toRecipient({}, "hi", { subject: "s", body: ["b"] })).toBeNull();
  });
});

describe("order messages", () => {
  const order = {
    orderNumber: "ACR-261126-ABC123",
    totalCents: 500000,
    shops: [
      { shopName: "Glow Gear", lines: [{ productName: "LED Tee", variantLabel: "M / Black", quantity: 2, unitPriceCents: 150000 }] },
      { shopName: "Rave Co", lines: [{ productName: "Glow sticks", variantLabel: null, quantity: 1, unitPriceCents: 200000 }] },
    ],
  };

  it("order placed (customer): total, COD, tracking link and per-shop lines", () => {
    const m = orderPlacedCustomer(order, both, BASE)!;
    expect(m.sms?.text).toContain("ACR-261126-ABC123");
    expect(m.sms?.text).toContain("LKR 5,000.00");
    expect(m.sms?.text).toContain(`${BASE}/orders/ACR-261126-ABC123`);
    expect(m.email?.subject).toBe("Order ACR-261126-ABC123 placed");
    expect(m.email?.text).toContain("2 × LED Tee (M / Black) — LKR 3,000.00");
    expect(m.email?.text).toContain("Rave Co:");
    expect(m.email?.text).toContain(`${BASE}/orders`);
  });

  it("order placed (vendor): links to the vendor order", () => {
    const m = orderPlacedVendor(
      { orderNumber: "ACR-261126-ABC123", vendorOrderId: "vo1", shopName: "Glow Gear", itemCount: 1, subtotalCents: 300000 },
      both,
      BASE,
    )!;
    expect(m.sms?.text).toContain("1 item,");
    expect(m.sms?.text).toContain(`${BASE}/vendor/orders/vo1`);
    expect(m.email?.subject).toContain("Glow Gear");
  });

  it("shipped: courier and optional tracking number", () => {
    const shippedAt = new Date("2026-11-26T09:30:00Z");
    const withNo = orderShipped({ orderNumber: "ACR-1", shopName: "Glow Gear", courier: "Domex", trackingNumber: "DX123", shippedAt }, both, BASE)!;
    expect(withNo.sms?.text).toContain("via Domex, tracking DX123");
    expect(withNo.email?.text).toContain("Tracking number: DX123");
    expect(withNo.email?.text).toContain(formatOrderDate(shippedAt));
    const without = orderShipped({ orderNumber: "ACR-1", shopName: "Glow Gear", courier: "Own delivery", trackingNumber: null, shippedAt }, both, BASE)!;
    expect(without.sms?.text).toContain("via Own delivery.");
    expect(without.email?.text).not.toContain("Tracking number");
  });

  it("order placed by card: says paid, never cash on delivery", () => {
    const c = orderPlacedCustomer({ ...order, paidByCard: true }, both, BASE)!;
    expect(c.sms?.text).toContain("paid by card");
    expect(c.email?.text).toContain("paid by card (PayHere)");
    expect(`${c.sms?.text} ${c.email?.text}`).not.toMatch(/cash on delivery/i);
    const v = orderPlacedVendor(
      { orderNumber: "ACR-1", vendorOrderId: "vo1", shopName: "Glow Gear", itemCount: 1, subtotalCents: 300000, paidByCard: true },
      both,
      BASE,
    )!;
    expect(v.sms?.text).toContain("(paid by card)");
    expect(v.email?.text).toContain("Nothing to collect on delivery");
    expect(orderPlacedCustomer(order, both, BASE)!.sms?.text).toContain("cash on delivery"); // COD unchanged
  });

  it("keeps the order SMS short enough for a few segments", () => {
    expect(orderPlacedCustomer(order, both, BASE)!.sms!.text.length).toBeLessThanOrEqual(306);
  });
});

describe("vendor + subscription messages", () => {
  it("approved / rejected (with reason)", () => {
    expect(vendorApproved({ shopName: "Glow Gear" }, both, BASE)?.sms?.text).toMatch(/approved/);
    const r = vendorRejected({ shopName: "Glow Gear", reason: "NIC photo is blurry" }, both, BASE)!;
    expect(r.email?.text).toContain("Reason: NIC photo is blurry");
    expect(r.sms?.text).toContain(`${BASE}/become-a-vendor`);
  });

  it("due mentions the grace end; expired says the shop is hidden", () => {
    const notice = {
      shopName: "Glow Gear",
      planName: "Pro",
      periodEnd: new Date("2026-11-25T18:30:00Z"),
      graceEnd: new Date("2026-11-28T18:30:00Z"),
    };
    expect(subscriptionDue(notice, both, BASE)?.sms?.text).toContain(formatOrderDate(notice.graceEnd));
    expect(subscriptionDue(notice, both, BASE)?.sms?.text).toContain(`${BASE}/vendor/subscription`);
    expect(subscriptionExpired(notice, both, BASE)?.email?.subject).toMatch(/hidden/);
  });
});

describe("rental booking messages", () => {
  const base = "https://acyncravers.lk";
  const notice: BookingNotice = {
    bookingNumber: "RNT-261130-AAAAAA",
    bookingId: "b1",
    rentalName: "Fog machine",
    shopName: "Glow House",
    startDate: new Date("2026-12-05T00:00:00Z"),
    endDate: new Date("2026-12-06T00:00:00Z"),
    quantity: 2,
    finalPriceCents: 1200000,
    depositCents: 500000,
    depositMethod: "ON_DELIVERY",
    depositPaid: false,
    vendorNote: "Delivery at 4pm",
    declineReason: "Already booked",
    contactName: "Nimal",
  };
  const contact = { phone: "+94771234567", email: "a@b.lk" };

  it("links the shop to its booking page and the customer to theirs", () => {
    expect(bookingRequestedVendor(notice, contact, base)?.sms?.text).toContain(`${base}/vendor/bookings/b1`);
    expect(bookingCancelledVendor(notice, contact, base)?.sms?.text).toContain(`${base}/vendor/bookings/b1`);
    expect(bookingConfirmedVendor(notice, contact, base)?.sms?.text).toContain(`${base}/vendor/bookings/b1`);
    for (const m of [bookingQuotedCustomer, bookingConfirmedCustomer, bookingDeclinedCustomer, bookingCompletedCustomer]) {
      expect(m(notice, contact, base)?.sms?.text).toContain(`${base}/bookings/RNT-261130-AAAAAA`);
    }
  });

  it("states price, deposit and the shop's note/reason", () => {
    const quoted = bookingQuotedCustomer(notice, contact, base)!;
    expect(quoted.sms!.text).toMatch(/quoted .*12,000/);
    expect(quoted.sms!.text).toContain("paid on delivery");
    expect(quoted.email!.text).toContain("Note from the shop: Delivery at 4pm");
    expect(bookingDeclinedCustomer(notice, contact, base)!.email!.text).toContain("Reason: Already booked");
    expect(bookingConfirmedCustomer({ ...notice, depositMethod: "PAYHERE", depositPaid: true }, contact, base)!.sms!.text).toContain("paid by card");
    expect(bookingConfirmedCustomer({ ...notice, depositCents: 0 }, contact, base)!.sms!.text).toContain("No deposit");
    expect(bookingRequestedVendor(notice, { phone: null, email: null }, base)).toBeNull();
  });
});

describe("Lost & Found messages (T-39)", () => {
  const notice = { postId: "p1", title: "Black iPhone 15", kind: "LOST" as const };

  it("links to the post and says what to do next", () => {
    expect(lostFoundReceived(notice, both, BASE)!.sms!.text).toContain(`${BASE}/lost-found/p1`);
    expect(lostFoundReceived(notice, both, BASE)!.email!.text).toMatch(/found/i);
    expect(lostFoundReceived({ ...notice, kind: "FOUND" }, both, BASE)!.email!.text).toMatch(/theirs/i);
    expect(lostFoundClaimed(notice, both, BASE)!.email!.text).toMatch(/private detail/i);
    expect(lostFoundMatched(notice, both, BASE)!.email!.text).toMatch(/public place/i);
  });

  it("sends a declined reply by email only", () => {
    const m = lostFoundDeclined(notice, both, BASE)!;
    expect(m.sms).toBeUndefined();
    expect(m.email!.to).toBe(both.email);
    expect(lostFoundDeclined(notice, { phone: both.phone }, BASE)).toBeNull();
  });
});

describe("shop suspension", () => {
  it("tells the shop why, keeps the reason out of the SMS, and tells it when it is back", () => {
    const s = vendorSuspended({ shopName: "Glow Gear", reason: "Selling fakes" }, both, BASE)!;
    expect(s.email?.text).toContain("Reason: Selling fakes");
    expect(s.email?.text).toContain("deliver your open orders");
    expect(s.sms?.text).toContain(`${BASE}/vendor`);
    expect(s.sms?.text).not.toContain("fakes");
    expect(vendorRestored({ shopName: "Glow Gear" }, both, BASE)?.email?.subject).toMatch(/no longer suspended/);
  });
});
