import { describe, expect, it } from "vitest";
import { bookingAcceptSchema, bookingDeclineSchema, bookingQuoteSchema, bookingRequestSchema } from "./schemas";

const request = {
  rentalId: "r1",
  startDate: "2026-12-05",
  endDate: "2026-12-06",
  quantity: "2",
  contactName: " Nimal ",
  contactPhone: "077 123 4567",
  location: "",
  note: "",
};

describe("booking schemas", () => {
  it("parses a request: dates, phone normalised, empty optionals → null", () => {
    const r = bookingRequestSchema.parse(request);
    expect(r.startDate.toISOString()).toBe("2026-12-05T00:00:00.000Z");
    expect(r).toMatchObject({ quantity: 2, contactName: "Nimal", contactPhone: "+94771234567", location: null, note: null });
  });

  it("rejects bad requests", () => {
    expect(bookingRequestSchema.safeParse({ ...request, startDate: "2026-02-30" }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...request, quantity: "0" }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...request, contactPhone: "12345" }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...request, note: "x".repeat(1001) }).success).toBe(false);
  });

  it("parses quotes in LKR to cents; deposit may be empty or zero, price may not", () => {
    expect(bookingQuoteSchema.parse({ id: "b1", finalPrice: "25000.5", deposit: "", vendorNote: "" })).toEqual({
      id: "b1",
      finalPrice: 2500050,
      deposit: 0,
      vendorNote: null,
    });
    expect(bookingQuoteSchema.parse({ id: "b1", finalPrice: "100", deposit: "50" }).deposit).toBe(5000);
    expect(bookingQuoteSchema.safeParse({ id: "b1", finalPrice: "0", deposit: "0" }).success).toBe(false);
    expect(bookingQuoteSchema.safeParse({ id: "b1", finalPrice: "-5" }).success).toBe(false);
  });

  it("needs a decline reason and a known deposit method", () => {
    expect(bookingDeclineSchema.safeParse({ id: "b1", reason: " " }).success).toBe(false);
    expect(bookingAcceptSchema.safeParse({ bookingNumber: "RNT-1", quotedAt: "123", depositMethod: "CASH" }).success).toBe(false);
    expect(bookingAcceptSchema.parse({ bookingNumber: "RNT-1", quotedAt: "123", depositMethod: "PAYHERE" }).quotedAt).toBe(123);
  });
});
