import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn(), requireUser: vi.fn() }));
vi.mock("@/lib/notifications/notify", () => ({ notifyBooking: vi.fn() }));

const tx = {
  $queryRaw: vi.fn(),
  rentalBooking: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    rentalItem: { findFirst: vi.fn() },
    rentalBooking: { count: vi.fn(), create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole, requireUser } = await import("@/lib/auth/guards");
const { after } = await import("next/server");
const { db } = await import("@/lib/db");
const actions = await import("./actions");

const customer = { id: "c1", name: "Nimal", email: "n@x.lk", role: "CUSTOMER" as const };
const vendorUser = { id: "v1", name: "V", email: "v@x.lk", role: "VENDOR" as const };
const day = (s: string) => new Date(`${s}T00:00:00Z`);

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

async function redirectsTo(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return (e as { url?: string }).url;
  }
  return undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T06:30:00Z"));
  vi.mocked(requireUser).mockResolvedValue(customer);
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.unstubAllEnvs();
});

describe("requestBooking", () => {
  const request = (patch: Record<string, string> = {}) =>
    form({ rentalId: "r1", startDate: "2026-12-05", endDate: "2026-12-07", quantity: "2", contactName: "Nimal", contactPhone: "0771234567", ...patch });
  const rental = { id: "r1", name: "Fog machine", quantity: 3, dailyPriceCents: 450000, vendorId: "shop1", vendor: { userId: "v1" } };

  it("creates the request with a price snapshot, notifies the shop and opens the booking", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(rental as never);
    vi.mocked(db.rentalBooking.count).mockResolvedValue(0);
    vi.mocked(db.rentalBooking.findMany).mockResolvedValue([]);
    vi.mocked(db.rentalBooking.create).mockResolvedValue({ id: "b1", bookingNumber: "RNT-261130-AAAAAA" } as never);
    expect(await redirectsTo(actions.requestBooking(undefined, request()))).toBe("/bookings/RNT-261130-AAAAAA");
    expect(vi.mocked(db.rentalBooking.create).mock.calls[0][0].data).toMatchObject({
      customerId: "c1",
      vendorId: "shop1",
      quantity: 2,
      days: 3,
      dailyPriceCents: 450000,
      estimateCents: 2700000,
      contactPhone: "+94771234567",
      startDate: day("2026-12-05"),
    });
    expect(vi.mocked(db.rentalItem.findFirst).mock.calls[0][0]!.where).toMatchObject({ id: "r1", status: "ACTIVE" });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("refuses past dates, own shop, too many items, unavailable dates and the open-request cap", async () => {
    expect((await actions.requestBooking(undefined, request({ startDate: "2026-11-30" })))?.error).toMatch(/tomorrow/);
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue({ ...rental, vendor: { userId: "c1" } } as never);
    expect((await actions.requestBooking(undefined, request()))?.error).toMatch(/your own shop/);
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(rental as never);
    expect((await actions.requestBooking(undefined, request({ quantity: "4" })))?.error).toMatch(/has 3/);
    vi.mocked(db.rentalBooking.count).mockResolvedValue(10);
    expect((await actions.requestBooking(undefined, request()))?.error).toMatch(/open booking requests/);
    vi.mocked(db.rentalBooking.count).mockResolvedValue(0);
    vi.mocked(db.rentalBooking.findMany).mockResolvedValue([{ startDate: day("2026-12-06"), endDate: day("2026-12-06"), quantity: 2 }] as never);
    const res = await actions.requestBooking(undefined, request());
    expect(res?.error).toMatch(/Only 1 free/);
    expect(res?.values?.contactName).toBe("Nimal");
    expect(db.rentalBooking.create).not.toHaveBeenCalled();
  });

  it("refuses a rental that isn't public", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(null);
    expect((await actions.requestBooking(undefined, request()))?.error).toMatch(/no longer available/);
  });
});

const open = { hiddenAt: null, vendor: { status: "APPROVED" } };
const closed = [
  ["hidden rental", { ...open, hiddenAt: new Date() }],
  ["suspended shop", { ...open, vendor: { status: "SUSPENDED" } }],
] as const;

describe("shop actions", () => {
  it.each(closed)("can't quote but can still decline: %s", async (_name, rentalItem) => {
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own({ rentalItem }) as never);
    expect((await actions.quoteBooking(undefined, form({ id: "b1", finalPrice: "1" })))?.error).toMatch(/suspended/);
    expect(db.rentalBooking.updateMany).not.toHaveBeenCalled();
    vi.mocked(db.rentalBooking.updateMany).mockResolvedValue({ count: 1 });
    expect(await actions.declineBooking(undefined, form({ id: "b1", reason: "Shop closed" }))).toEqual({ ok: true });
  });

  const own = (over: object = {}) => ({ id: "b1", status: "REQUESTED", startDate: day("2026-12-05"), depositCents: null, depositMethod: null, depositStatus: null, depositHoldUntil: null, rentalItem: open, ...over });

  it("quotes only its own open bookings, conditionally, and notifies the customer", async () => {
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own() as never);
    vi.mocked(db.rentalBooking.updateMany).mockResolvedValue({ count: 1 });
    expect(await actions.quoteBooking(undefined, form({ id: "b1", finalPrice: "12000", deposit: "5000" }))).toEqual({ ok: true });
    expect(vi.mocked(db.rentalBooking.findFirst).mock.calls[0][0]!.where).toEqual({ id: "b1", vendor: { userId: "v1" } });
    expect(vi.mocked(db.rentalBooking.updateMany).mock.calls[0][0].data).toMatchObject({ status: "QUOTED", finalPriceCents: 1200000, depositCents: 500000 });
    expect(after).toHaveBeenCalledTimes(1);

    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(null);
    expect((await actions.quoteBooking(undefined, form({ id: "x", finalPrice: "1" })))?.error).toBe("Unknown booking.");
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own({ status: "CONFIRMED" }) as never);
    expect((await actions.quoteBooking(undefined, form({ id: "b1", finalPrice: "1" })))?.error).toMatch(/can't be quoted/);
  });

  it("won't change the quote or decline while the customer is paying by card", async () => {
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(
      own({ status: "QUOTED", depositMethod: "PAYHERE", depositHoldUntil: new Date("2026-11-30T07:00:00Z") }) as never,
    );
    expect((await actions.quoteBooking(undefined, form({ id: "b1", finalPrice: "1" })))?.error).toMatch(/paying the deposit/);
    expect((await actions.declineBooking(undefined, form({ id: "b1", reason: "Booked" })))?.error).toMatch(/paying the deposit/);
    expect(db.rentalBooking.updateMany).not.toHaveBeenCalled();
  });

  it("declines with a reason, reports a lost race", async () => {
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own() as never);
    vi.mocked(db.rentalBooking.updateMany).mockResolvedValue({ count: 0 });
    expect((await actions.declineBooking(undefined, form({ id: "b1", reason: "Booked" })))?.error).toMatch(/just updated/);
    expect((await actions.declineBooking(undefined, form({ id: "b1", reason: "" })))?.error).toMatch(/reason/);
  });

  it("marks a cash deposit received and completes from the start date", async () => {
    vi.mocked(db.rentalBooking.updateMany).mockResolvedValue({ count: 1 });
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own({ status: "CONFIRMED", depositMethod: "ON_DELIVERY", depositStatus: "PENDING" }) as never);
    expect(await actions.markDepositReceived(undefined, form({ id: "b1" }))).toEqual({ ok: true });
    expect((await actions.completeBooking(undefined, form({ id: "b1" })))?.error).toMatch(/from the start date/);
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(own({ status: "CONFIRMED", startDate: day("2026-11-30"), depositMethod: "PAYHERE", depositStatus: "PAID" }) as never);
    expect((await actions.markDepositReceived(undefined, form({ id: "b1" })))?.error).toMatch(/no deposit to collect/);
    expect(await actions.completeBooking(undefined, form({ id: "b1" }))).toEqual({ ok: true });
  });
});

describe("customer actions", () => {
  const quotedAt = new Date("2026-11-30T05:00:00Z");
  const booking = (over: object = {}) => ({
    id: "b1",
    bookingNumber: "RNT-261130-AAAAAA",
    status: "QUOTED",
    quantity: 2,
    startDate: day("2026-12-05"),
    endDate: day("2026-12-06"),
    quotedAt,
    depositCents: 500000,
    depositMethod: null,
    depositHoldUntil: null,
    rentalName: "Fog machine",
    contactName: "Nimal Perera",
    contactPhone: "+94771234567",
    location: null,
    rentalItem: { id: "r1", quantity: 3 },
    ...over,
  });
  const accept = (method: string, at = quotedAt.getTime()) => form({ bookingNumber: "RNT-261130-AAAAAA", quotedAt: String(at), depositMethod: method });

  beforeEach(() => {
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(booking() as never);
    tx.rentalBooking.findUnique.mockResolvedValue({ status: "QUOTED", quotedAt, depositMethod: null, depositHoldUntil: null, rentalItem: open });
    tx.rentalBooking.findMany.mockResolvedValue([]);
  });

  it("confirms with the deposit on delivery after locking and re-checking availability", async () => {
    expect(await actions.acceptQuote(undefined, accept("ON_DELIVERY"))).toEqual({ ok: true });
    expect(vi.mocked(db.rentalBooking.findFirst).mock.calls[0][0]!.where).toEqual({ bookingNumber: "RNT-261130-AAAAAA", customerId: "c1" });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.rentalBooking.update.mock.calls[0][0].data).toMatchObject({ status: "CONFIRMED", depositMethod: "ON_DELIVERY", depositStatus: "PENDING" });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("holds the dates and returns signed PayHere fields for a card deposit", async () => {
    vi.stubEnv("PAYHERE_MERCHANT_ID", "1211149");
    vi.stubEnv("PAYHERE_MERCHANT_SECRET", "secret");
    vi.stubEnv("PAYHERE_SANDBOX_CHECKOUT", "true");
    const res = await actions.acceptQuote(undefined, accept("PAYHERE"));
    expect(res?.payhere?.fields).toMatchObject({ amount: "5000.00", currency: "LKR", email: "n@x.lk" });
    expect(res?.payhere?.fields.order_id).toMatch(/^BKG-b1-/);
    expect(tx.rentalBooking.update.mock.calls[0][0].data).toMatchObject({ depositMethod: "PAYHERE", depositStatus: "PENDING", depositHoldUntil: new Date("2026-11-30T07:30:00Z") });
    expect(after).not.toHaveBeenCalled();
  });

  it("refuses card without keys, a changed quote, taken dates and switching away from an open card payment", async () => {
    expect((await actions.acceptQuote(undefined, accept("PAYHERE")))?.error).toMatch(/Card payment isn't available/);
    expect((await actions.acceptQuote(undefined, accept("ON_DELIVERY", 1)))?.error).toMatch(/just updated/);
    tx.rentalBooking.findMany.mockResolvedValue([{ startDate: day("2026-12-05"), endDate: day("2026-12-05"), quantity: 2 }]);
    expect((await actions.acceptQuote(undefined, accept("ON_DELIVERY")))?.error).toMatch(/just booked/);
    tx.rentalBooking.findUnique.mockResolvedValue({ status: "QUOTED", quotedAt, depositMethod: "PAYHERE", depositHoldUntil: new Date("2026-11-30T07:00:00Z"), rentalItem: open });
    expect((await actions.acceptQuote(undefined, accept("ON_DELIVERY")))?.error).toMatch(/still open/);
    expect(tx.rentalBooking.update).not.toHaveBeenCalled();
  });

  it.each(closed)("can't confirm a quote: %s", async (_name, rentalItem) => {
    tx.rentalBooking.findUnique.mockResolvedValue({ status: "QUOTED", quotedAt, depositMethod: null, depositHoldUntil: null, rentalItem });
    expect((await actions.acceptQuote(undefined, accept("ON_DELIVERY")))?.error).toMatch(/isn't taking bookings/);
    expect(tx.rentalBooking.update).not.toHaveBeenCalled();
  });

  it("cancels only open requests and tells the shop", async () => {
    vi.mocked(db.rentalBooking.updateMany).mockResolvedValue({ count: 1 });
    expect(await actions.cancelBooking(undefined, form({ bookingNumber: "RNT-261130-AAAAAA" }))).toEqual({ ok: true });
    expect(vi.mocked(db.rentalBooking.updateMany).mock.calls[0][0].data).toMatchObject({ status: "CANCELLED" });
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(booking({ status: "CONFIRMED" }) as never);
    expect((await actions.cancelBooking(undefined, form({ bookingNumber: "RNT-261130-AAAAAA" })))?.error).toMatch(/Contact the shop/);
    vi.mocked(db.rentalBooking.findFirst).mockResolvedValue(null);
    expect((await actions.cancelBooking(undefined, form({ bookingNumber: "RNT-X" })))?.error).toBe("Unknown booking.");
  });
});
