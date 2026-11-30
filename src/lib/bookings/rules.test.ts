import { describe, expect, it } from "vitest";
import {
  addDays,
  availableQuantity,
  canComplete,
  dateProblem,
  depositLabel,
  earliestStart,
  estimateCents,
  formatBookingNumber,
  formatDateRange,
  hasActiveHold,
  occupyingBookingWhere,
  parseBookingStatus,
  parseDateInput,
  peakBooked,
  rentalDays,
  sriLankaToday,
  toDateInput,
} from "./rules";

const d = (s: string) => parseDateInput(s)!;
// 2026-11-30 20:00 UTC = 01:30 on 1 Dec in Sri Lanka.
const lateNight = new Date("2026-11-30T20:00:00Z");
const noon = new Date("2026-11-30T06:30:00Z");

describe("dates", () => {
  it("parses date inputs and rejects rolled-over or malformed dates", () => {
    expect(toDateInput(d("2026-12-31"))).toBe("2026-12-31");
    expect(parseDateInput("2026-02-31")).toBeNull();
    expect(parseDateInput("31/12/2026")).toBeNull();
    expect(parseDateInput("")).toBeNull();
  });

  it("uses the Sri Lanka calendar day for today", () => {
    expect(toDateInput(sriLankaToday(noon))).toBe("2026-11-30");
    expect(toDateInput(sriLankaToday(lateNight))).toBe("2026-12-01");
    expect(toDateInput(earliestStart(lateNight))).toBe("2026-12-02");
  });

  it("counts days inclusively", () => {
    expect(rentalDays(d("2026-12-05"), d("2026-12-05"))).toBe(1);
    expect(rentalDays(d("2026-12-30"), d("2027-01-02"))).toBe(4);
  });

  it("checks the requested range", () => {
    expect(dateProblem(d("2026-11-30"), d("2026-12-01"), noon)).toMatch(/tomorrow/);
    expect(dateProblem(d("2026-12-01"), d("2026-12-01"), noon)).toBeNull();
    expect(dateProblem(d("2026-12-01"), d("2026-12-01"), lateNight)).toMatch(/tomorrow/);
    expect(dateProblem(d("2026-12-05"), d("2026-12-04"), noon)).toMatch(/on or after/);
    expect(dateProblem(d("2026-12-01"), d("2026-12-30"), noon)).toBeNull();
    expect(dateProblem(d("2026-12-01"), d("2026-12-31"), noon)).toMatch(/at most 30/);
    expect(dateProblem(d("2027-12-01"), d("2027-12-02"), noon)).toMatch(/365/);
  });

  it("formats ranges", () => {
    expect(formatDateRange(d("2026-12-05"), d("2026-12-05"))).toBe("Dec 5, 2026");
    expect(formatDateRange(d("2026-12-05"), d("2026-12-07"))).toBe("Dec 5, 2026 – Dec 7, 2026");
  });
});

describe("availability", () => {
  const b = (start: string, end: string, quantity: number) => ({ startDate: d(start), endDate: d(end), quantity });

  it("takes the busiest single day, not the sum of every overlapping booking", () => {
    const bookings = [b("2026-12-01", "2026-12-02", 2), b("2026-12-04", "2026-12-05", 2)];
    expect(peakBooked(bookings, d("2026-12-01"), d("2026-12-05"))).toBe(2);
    expect(peakBooked([...bookings, b("2026-12-02", "2026-12-04", 1)], d("2026-12-01"), d("2026-12-05"))).toBe(3);
    expect(availableQuantity(3, bookings, d("2026-12-01"), d("2026-12-05"))).toBe(1);
    expect(availableQuantity(3, bookings, d("2026-12-03"), d("2026-12-03"))).toBe(3);
    expect(availableQuantity(1, [b("2026-12-01", "2026-12-01", 5)], d("2026-12-01"), d("2026-12-01"))).toBe(0);
  });

  it("counts confirmed bookings and open card holds overlapping the range", () => {
    const where = occupyingBookingWhere("r1", d("2026-12-01"), d("2026-12-03"), noon, "self");
    expect(where).toEqual({
      rentalItemId: "r1",
      id: { not: "self" },
      startDate: { lte: d("2026-12-03") },
      endDate: { gte: d("2026-12-01") },
      OR: [{ status: "CONFIRMED" }, { status: "QUOTED", depositMethod: "PAYHERE", depositHoldUntil: { gt: noon } }],
    });
    expect(occupyingBookingWhere("r1", d("2026-12-01"), d("2026-12-03"), noon)).not.toHaveProperty("id");
  });

  it("knows when a card hold is open", () => {
    expect(hasActiveHold({ depositMethod: "PAYHERE", depositHoldUntil: addDays(noon, 1) }, noon)).toBe(true);
    expect(hasActiveHold({ depositMethod: "PAYHERE", depositHoldUntil: noon }, noon)).toBe(false);
    expect(hasActiveHold({ depositMethod: "ON_DELIVERY", depositHoldUntil: addDays(noon, 1) }, noon)).toBe(false);
    expect(hasActiveHold({ depositMethod: null, depositHoldUntil: null }, noon)).toBe(false);
  });
});

describe("misc", () => {
  it("estimates and numbers bookings", () => {
    expect(estimateCents(450000, 3, 2)).toBe(2700000);
    expect(formatBookingNumber(noon, new Uint8Array([0, 1, 2, 3, 4, 5]))).toMatch(/^RNT-261130-[2-9A-Z]{6}$/);
  });

  it("labels deposits", () => {
    expect(depositLabel({ depositCents: 0, depositMethod: null, depositStatus: null })).toBe("No deposit");
    expect(depositLabel({ depositCents: 100, depositMethod: "PAYHERE", depositStatus: "PAID" })).toBe("Paid by card");
    expect(depositLabel({ depositCents: 100, depositMethod: "ON_DELIVERY", depositStatus: "PAID" })).toBe("Received by the shop");
    expect(depositLabel({ depositCents: 100, depositMethod: "ON_DELIVERY", depositStatus: "PENDING" })).toBe("Pay on delivery");
    expect(depositLabel({ depositCents: 100, depositMethod: null, depositStatus: null })).toBe("Not paid yet");
  });

  it("parses the status filter", () => {
    expect(parseBookingStatus("QUOTED")).toBe("QUOTED");
    expect(parseBookingStatus(["CONFIRMED"])).toBe("CONFIRMED");
    expect(parseBookingStatus("nope")).toBeUndefined();
  });

  it("allows completion only once confirmed and started", () => {
    expect(canComplete({ status: "CONFIRMED", startDate: d("2026-11-30") }, noon)).toBe(true);
    expect(canComplete({ status: "CONFIRMED", startDate: d("2026-12-01") }, noon)).toBe(false);
    expect(canComplete({ status: "QUOTED", startDate: d("2026-11-01") }, noon)).toBe(false);
  });
});
