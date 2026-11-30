import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const tx = {
  $queryRaw: vi.fn(),
  rentalBooking: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    rentalBooking: { findMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { db } = await import("@/lib/db");
const { applyBookingPayhereNotify, availableFor } = await import("./server");

const now = new Date("2026-11-30T10:00:00Z");
const ID = "cmbooking0001";
const paid = { order_id: `BKG-${ID}-abc`, status_code: "2", payhere_currency: "LKR", payhere_amount: "10000.00", payment_id: "555" };
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const row = (over: object = {}) => ({
  id: ID,
  bookingNumber: "RNT-261130-AAAAAA",
  status: "QUOTED",
  quantity: 2,
  startDate: day("2026-12-05"),
  endDate: day("2026-12-06"),
  depositCents: 1000000,
  depositMethod: "PAYHERE",
  depositStatus: "PENDING",
  payhereRef: null,
  rentalItem: { id: "r1", quantity: 3 },
  ...over,
});

function setup(booking: object | null, others: object[] = []) {
  tx.rentalBooking.findUnique.mockImplementation(({ select }: { select: Record<string, unknown> }) =>
    Promise.resolve(booking && ("rentalItemId" in select && Object.keys(select).length === 1 ? { rentalItemId: "r1" } : booking)),
  );
  tx.rentalBooking.findMany.mockResolvedValue(others);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("applyBookingPayhereNotify", () => {
  it("confirms a quoted booking when exactly the deposit is paid, locking rental then booking", async () => {
    setup(row());
    expect(await applyBookingPayhereNotify(paid, now)).toEqual({ outcome: "paid", bookingId: ID });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.rentalBooking.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: { depositStatus: "PAID", payhereRef: "555", depositHoldUntil: null, status: "CONFIRMED", confirmedAt: now },
    });
    expect(tx.rentalBooking.findMany.mock.calls[0][0].where).toMatchObject({ rentalItemId: "r1", id: { not: ID } });
  });

  it("is idempotent and refuses a wrong amount", async () => {
    setup(row({ payhereRef: "555", depositStatus: "PAID", status: "CONFIRMED" }));
    expect((await applyBookingPayhereNotify(paid, now)).outcome).toBe("duplicate");
    setup(row());
    expect((await applyBookingPayhereNotify({ ...paid, payhere_amount: "100.00" }, now)).outcome).toBe("ignored");
    expect(tx.rentalBooking.update).not.toHaveBeenCalled();
  });

  it("records but does not confirm a payment for a cancelled booking or taken dates", async () => {
    setup(row({ status: "CANCELLED" }));
    expect((await applyBookingPayhereNotify(paid, now)).outcome).toBe("paid-late");
    expect(tx.rentalBooking.update).toHaveBeenLastCalledWith({ where: { id: ID }, data: { depositStatus: "PAID", payhereRef: "555", depositHoldUntil: null } });

    setup(row(), [{ startDate: day("2026-12-06"), endDate: day("2026-12-07"), quantity: 2 }]);
    expect((await applyBookingPayhereNotify(paid, now)).outcome).toBe("paid-late");
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/refund or sort out by hand/));
  });

  it("drops the hold on a cancelled/failed payment and ignores other statuses", async () => {
    setup(row());
    expect((await applyBookingPayhereNotify({ ...paid, status_code: "-1" }, now)).outcome).toBe("released");
    expect(tx.rentalBooking.update).toHaveBeenCalledWith({ where: { id: ID }, data: { depositHoldUntil: null } });
    expect((await applyBookingPayhereNotify({ ...paid, status_code: "0" }, now)).outcome).toBe("ignored");
    expect((await applyBookingPayhereNotify({ ...paid, order_id: "ORD-x-1" }, now)).outcome).toBe("ignored");
  });

  it("treats a concurrent duplicate (unique payhereRef) as duplicate", async () => {
    setup(row());
    tx.rentalBooking.update.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    expect((await applyBookingPayhereNotify(paid, now)).outcome).toBe("duplicate");
  });
});

describe("availableFor", () => {
  it("subtracts the busiest day of overlapping bookings", async () => {
    vi.mocked(db.rentalBooking.findMany).mockResolvedValue([{ startDate: day("2026-12-05"), endDate: day("2026-12-05"), quantity: 2 }] as never);
    expect(await availableFor({ id: "r1", quantity: 3 }, day("2026-12-04"), day("2026-12-06"), now)).toBe(1);
  });
});
