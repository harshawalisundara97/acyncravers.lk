import { describe, expect, it } from "vitest";
import { checkoutHash } from "@/lib/payhere/hash";
import { bookingDepositForm, bookingIdFromPayhereId, bookingPayhereId } from "./payhere";

const now = new Date("2026-11-30T10:00:00Z");

describe("booking PayHere ids + form", () => {
  it("round-trips the booking id and ignores other prefixes", () => {
    const id = bookingPayhereId("cmbooking0001", now);
    expect(id).toMatch(/^BKG-cmbooking0001-[a-z0-9]+$/);
    expect(bookingIdFromPayhereId(id)).toBe("cmbooking0001");
    expect(bookingIdFromPayhereId("ORD-cmbooking0001-abc")).toBeNull();
    expect(bookingIdFromPayhereId("BKG-x-abc")).toBeNull();
  });

  it("signs a one-time deposit checkout for exactly the deposit", () => {
    const config = { merchantId: "1211149", merchantSecret: "s3cret", baseUrl: "https://sandbox.payhere.lk" };
    const form = bookingDepositForm({
      config,
      booking: { id: "cmbooking0001", bookingNumber: "RNT-261130-AAAAAA", depositCents: 1000050, rentalName: "Fog machine", contactName: "Nimal Perera", contactPhone: "+94771234567", location: null },
      email: "n@x.lk",
      siteUrl: "https://acyncravers.lk",
      notifyUrl: "https://acyncravers.lk/api/payhere/notify",
      now,
    });
    expect(form.action).toBe("https://sandbox.payhere.lk/pay/checkout");
    expect(form.fields).toMatchObject({
      amount: "10000.50",
      currency: "LKR",
      first_name: "Nimal",
      last_name: "Perera",
      return_url: "https://acyncravers.lk/bookings/RNT-261130-AAAAAA?payhere=return",
      cancel_url: "https://acyncravers.lk/bookings/RNT-261130-AAAAAA?payhere=cancelled",
    });
    expect(form.fields).not.toHaveProperty("recurrence");
    expect(form.fields.hash).toBe(checkoutHash("1211149", form.fields.order_id, "10000.50", "LKR", "s3cret"));
  });
});
