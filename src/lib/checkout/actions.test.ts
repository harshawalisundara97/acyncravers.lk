import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const jar = { get: vi.fn(), set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => jar), headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })) }));
vi.mock("@/lib/auth/guards", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));
vi.mock("@/lib/notifications/notify", () => ({ notifyOrderPlaced: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/rate-limit/server", () => ({ takeAttempt: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { order: { findUnique: vi.fn() } } }));
vi.mock("./payhere-orders", () => ({ expireUnpaidOrders: vi.fn(async () => 0), releaseUnpaidOrder: vi.fn() }));
vi.mock("./server", async () => {
  class CheckoutError extends Error {
    constructor(readonly problems: unknown[]) {
      super("x");
    }
  }
  class CouponError extends Error {}
  class PaymentError extends Error {}
  class GuestLimitError extends Error {}
  class TotalChangedError extends Error {}
  return { CheckoutError, CouponError, GuestLimitError, UNKNOWN_COUPON: "That coupon code isn't valid.", PaymentError, TotalChangedError, placeCodOrder: vi.fn(), quoteWithCoupon: vi.fn() };
});

const { getCurrentUser } = await import("@/lib/auth/guards");
const server = await import("./server");
const { notifyOrderPlaced } = await import("@/lib/notifications/notify");
const { db } = await import("@/lib/db");
const payhereOrders = await import("./payhere-orders");
const { checkoutHash } = await import("@/lib/payhere/hash");
const { takeAttempt } = await import("@/lib/rate-limit/server");
const giveBack = vi.fn(async () => {});
const { cancelUnpaidOrder, placeOrder, quoteCart, resumeOrderPayment } = await import("./actions");

function form(patch: Record<string, string> = {}) {
  const fd = new FormData();
  const fields = {
    items: JSON.stringify([{ variantId: "a", quantity: 2 }]),
    fullName: "Nimal",
    phone: "0771234567",
    email: "",
    line1: "12 Galle Rd",
    line2: "",
    city: "Colombo",
    district: "Colombo",
    postalCode: "",
    ...patch,
  };
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const ORDER = {
  id: "cmorder000001",
  orderNumber: "ACR-261125-AAAAAA",
  totalCents: 2500_00,
  shippingName: "Nimal Perera",
  shippingPhone: "+94771234567",
  shippingLine1: "12 Galle Rd",
  shippingCity: "Colombo",
  paymentMethod: "COD" as "COD" | "PAYHERE",
  paymentStatus: "PENDING" as "PENDING" | "PAID",
  createdAt: new Date(),
  repeated: false,
  changed: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("PAYHERE_MERCHANT_ID", "1211149");
  vi.stubEnv("PAYHERE_MERCHANT_SECRET", "sandbox-secret");
  vi.stubEnv("PAYHERE_MODE", "");
  vi.stubEnv("PAYHERE_SANDBOX_CHECKOUT", "true");
  vi.stubEnv("PAYHERE_NOTIFY_URL", "https://tunnel.example/api/payhere/notify");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  jar.get.mockReturnValue(undefined);
  vi.mocked(getCurrentUser).mockResolvedValue(null);
  vi.mocked(server.placeCodOrder).mockResolvedValue(ORDER);
  vi.mocked(takeAttempt).mockResolvedValue({ allowed: true, giveBack });
});

describe("placeOrder", () => {
  it("places a guest COD order and remembers it in this browser", async () => {
    const state = await placeOrder(undefined, form());
    expect(state).toEqual({ orderNumber: "ACR-261125-AAAAAA" });
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0]).toMatchObject({
      items: [{ variantId: "a", quantity: 2 }],
      customerId: null,
      contact: { phone: "+94771234567", district: "Colombo" },
    });
    expect(jar.set).toHaveBeenCalledWith("acr_guest_orders", "cmorder000001", expect.objectContaining({ httpOnly: true, path: "/" }));
    expect(notifyOrderPlaced).toHaveBeenCalledWith("cmorder000001");
  });

  it("keeps the guest's earlier orders in the list", async () => {
    jar.get.mockReturnValue({ value: "cmorder000000" });
    await placeOrder(undefined, form());
    expect(jar.set).toHaveBeenCalledWith("acr_guest_orders", "cmorder000001.cmorder000000", expect.anything());
  });

  it("links the order to the signed-in user", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, email: null, role: "CUSTOMER" });
    await placeOrder(undefined, form());
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0].customerId).toBe("u1");
  });

  it("does not remember a signed-in customer's order in the browser (their account shows it)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, email: null, role: "CUSTOMER" });
    await placeOrder(undefined, form());
    expect(jar.set).not.toHaveBeenCalled();
  });

  it("passes on a well-formed checkout key only", async () => {
    const checkoutKey = "0123456789abcdef0123456789abcdef";
    await placeOrder(undefined, form({ checkoutKey }));
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0].checkoutKey).toBe(checkoutKey);
    await placeOrder(undefined, form({ checkoutKey: "short" }));
    expect(vi.mocked(server.placeCodOrder).mock.calls[1][0].checkoutKey).toBeNull();
  });

  it("answers a repeated request with the first order: no second notification, not counted", async () => {
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, repeated: true });
    expect(await placeOrder(undefined, form())).toEqual({ orderNumber: ORDER.orderNumber });
    expect(notifyOrderPlaced).not.toHaveBeenCalled();
    expect(giveBack).toHaveBeenCalled();
    expect(jar.set).toHaveBeenCalled(); // a guest whose first response was lost still needs access
  });

  it("tells the form when a repeated request had different details", async () => {
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, repeated: true, changed: true });
    expect(await placeOrder(undefined, form())).toEqual({ orderNumber: ORDER.orderNumber, changed: true });
  });

  it("does not open card payment for an earlier order whose details differ", async () => {
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, repeated: true, changed: true, paymentMethod: "PAYHERE" });
    const state = await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }));
    expect(state).toEqual({ orderNumber: ORDER.orderNumber, changed: true });
  });

  it("validates the cart and address before touching the database", async () => {
    expect((await placeOrder(undefined, form({ items: "[]" })))?.error).toMatch(/empty/);
    expect((await placeOrder(undefined, form({ items: "{bad" })))?.error).toBeTruthy();
    const bad = await placeOrder(undefined, form({ phone: "123" }));
    expect(bad?.error).toMatch(/mobile/);
    expect(bad?.values).toMatchObject({ fullName: "Nimal", phone: "123", district: "Colombo" });
    expect(server.placeCodOrder).not.toHaveBeenCalled();
  });

  it("returns stock problems instead of placing the order", async () => {
    const problems = [{ variantId: "a", kind: "insufficient", available: 0, productName: "Tee" }];
    vi.mocked(server.placeCodOrder).mockRejectedValue(new server.CheckoutError(problems as never));
    const state = await placeOrder(undefined, form());
    expect(state).toMatchObject({ error: expect.stringMatching(/Tee is out of stock/), problems });
    expect(jar.set).not.toHaveBeenCalled();
    expect(notifyOrderPlaced).not.toHaveBeenCalled();
  });

  it("passes the normalised coupon code to the order transaction", async () => {
    await placeOrder(undefined, form({ couponCode: " glow10 " }));
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0].couponCode).toBe("GLOW10");
    await placeOrder(undefined, form({ couponCode: "" }));
    expect(vi.mocked(server.placeCodOrder).mock.calls[1][0].couponCode).toBeNull();
  });

  it("refuses a malformed code before touching the database", async () => {
    const state = await placeOrder(undefined, form({ couponCode: "no spaces!" }));
    expect(state).toMatchObject({ couponError: expect.stringMatching(/3–20 letters/), values: { couponCode: "no spaces!" } });
    expect(server.placeCodOrder).not.toHaveBeenCalled();
  });

  it("returns a coupon refusal (no order, no cookie) instead of dropping the coupon", async () => {
    vi.mocked(server.placeCodOrder).mockRejectedValue(new server.CouponError("This coupon has expired."));
    const state = await placeOrder(undefined, form({ couponCode: "GLOW10" }));
    expect(state).toMatchObject({ error: "This coupon has expired.", couponError: "This coupon has expired.", values: { fullName: "Nimal" } });
    expect(jar.set).not.toHaveBeenCalled();
    expect(notifyOrderPlaced).not.toHaveBeenCalled();
  });
});

describe("placeOrder — PayHere card", () => {
  it("places an unpaid card order and returns signed sandbox checkout fields (no notification yet)", async () => {
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, paymentMethod: "PAYHERE" });
    const state = await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "Nimal@X.lk" }));
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0].paymentMethod).toBe("PAYHERE");
    expect(state?.orderNumber).toBe("ACR-261125-AAAAAA");
    const payhere = state?.payhere;
    expect(payhere?.action).toBe("https://sandbox.payhere.lk/pay/checkout");
    const f = payhere!.fields;
    expect(f).toMatchObject({
      merchant_id: "1211149",
      amount: "2500.00",
      currency: "LKR",
      email: "nimal@x.lk",
      first_name: "Nimal",
      last_name: "Perera",
      phone: "+94771234567",
      notify_url: "https://tunnel.example/api/payhere/notify",
      return_url: "http://localhost:3000/orders/ACR-261125-AAAAAA?payhere=return",
      cancel_url: "http://localhost:3000/orders/ACR-261125-AAAAAA?payhere=cancelled",
    });
    expect(f.order_id).toMatch(/^ORD-cmorder000001-[a-z0-9]+$/);
    expect(f.hash).toBe(checkoutHash("1211149", f.order_id, "2500.00", "LKR", "sandbox-secret"));
    expect(f).not.toHaveProperty("recurrence");
    expect(JSON.stringify(f)).not.toContain("sandbox-secret");
    expect(notifyOrderPlaced).not.toHaveBeenCalled();
    expect(jar.set).toHaveBeenCalled(); // the return page can show the order
    expect(payhereOrders.expireUnpaidOrders).toHaveBeenCalled();
  });

  it("COD orders still notify straight away and carry no PayHere fields", async () => {
    const state = await placeOrder(undefined, form({ paymentMethod: "COD" }));
    expect(state).toEqual({ orderNumber: "ACR-261125-AAAAAA" });
    expect(vi.mocked(server.placeCodOrder).mock.calls[0][0].paymentMethod).toBe("COD");
    expect(notifyOrderPlaced).toHaveBeenCalled();
  });

  it("a repeated card request pays for the same order, but never one already settled", async () => {
    const card = { ...ORDER, repeated: true, paymentMethod: "PAYHERE" as const };
    vi.mocked(server.placeCodOrder).mockResolvedValue(card);
    const again = await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }));
    expect(again?.payhere?.fields.order_id).toMatch(/^ORD-cmorder000001-/);
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...card, paymentStatus: "PAID" });
    expect(await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }))).toEqual({ orderNumber: ORDER.orderNumber });
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, repeated: true }); // first was cash
    expect(await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }))).toEqual({ orderNumber: ORDER.orderNumber });
  });

  it("uses the account email for signed-in buyers and needs an email for guests", async () => {
    expect((await placeOrder(undefined, form({ paymentMethod: "PAYHERE" })))?.error).toMatch(/email/);
    expect(server.placeCodOrder).not.toHaveBeenCalled();
    vi.mocked(server.placeCodOrder).mockResolvedValue({ ...ORDER, paymentMethod: "PAYHERE" });
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, email: "acc@x.lk", role: "CUSTOMER" });
    const state = await placeOrder(undefined, form({ paymentMethod: "PAYHERE" }));
    expect(state?.payhere?.fields.email).toBe("acc@x.lk");
  });

  it("refuses card payment when PayHere isn't configured, before placing anything", async () => {
    vi.stubEnv("PAYHERE_MERCHANT_SECRET", "");
    const state = await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }));
    expect(state?.error).toMatch(/not available/);
    expect(server.placeCodOrder).not.toHaveBeenCalled();
  });

  it("returns a payment refusal from the transaction (e.g. nothing to pay)", async () => {
    vi.mocked(server.placeCodOrder).mockRejectedValue(new server.PaymentError("Nothing to pay by card."));
    const state = await placeOrder(undefined, form({ paymentMethod: "PAYHERE", email: "n@x.lk" }));
    expect(state).toMatchObject({ error: "Nothing to pay by card.", values: { paymentMethod: "PAYHERE" } });
    expect(jar.set).not.toHaveBeenCalled();
  });
});

const unpaidRow = (over: object = {}) => ({
  ...ORDER,
  customerId: null,
  paymentMethod: "PAYHERE",
  paymentStatus: "PENDING",
  createdAt: new Date(Date.now() - 5 * 60 * 1000),
  guestEmail: "n@x.lk",
  customer: null,
  ...over,
});

describe("resumeOrderPayment", () => {
  it("re-signs an unpaid order for the browser that placed it, with a fresh PayHere order id", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow() as never);
    jar.get.mockReturnValue({ value: "cmorder000001" });
    const result = await resumeOrderPayment("ACR-261125-AAAAAA");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payhere.fields).toMatchObject({ amount: "2500.00", email: "n@x.lk" });
    expect(result.payhere.fields.order_id).toMatch(/^ORD-cmorder000001-/);
  });

  it("refuses other people's orders, paid or expired orders, and COD orders", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow() as never);
    expect(await resumeOrderPayment("ACR-261125-AAAAAA")).toEqual({ ok: false, error: "Unknown order." }); // no cookie
    jar.get.mockReturnValue({ value: "cmorder000001" });
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow({ paymentStatus: "PAID" }) as never);
    expect((await resumeOrderPayment("ACR-261125-AAAAAA")).ok).toBe(false);
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow({ createdAt: new Date(Date.now() - 50 * 60 * 1000) }) as never);
    expect((await resumeOrderPayment("ACR-261125-AAAAAA")).ok).toBe(false);
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow({ paymentMethod: "COD" }) as never);
    expect(await resumeOrderPayment("ACR-261125-AAAAAA")).toEqual({ ok: false, error: "Unknown order." });
  });
});

describe("cancelUnpaidOrder", () => {
  const fd = () => {
    const f = new FormData();
    f.set("orderNumber", "ACR-261125-AAAAAA");
    return f;
  };

  it("releases the viewer's unpaid order", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, email: null, role: "CUSTOMER" });
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow({ customerId: "u1" }) as never);
    vi.mocked(payhereOrders.releaseUnpaidOrder).mockResolvedValue(true);
    expect(await cancelUnpaidOrder(undefined, fd())).toEqual({});
    expect(payhereOrders.releaseUnpaidOrder).toHaveBeenCalledWith("cmorder000001", expect.any(Date));
  });

  it("refuses an order the viewer can't see, or one already settled", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow({ customerId: "someone" }) as never);
    expect(await cancelUnpaidOrder(undefined, fd())).toEqual({ error: "Unknown order." });
    expect(payhereOrders.releaseUnpaidOrder).not.toHaveBeenCalled();
    jar.get.mockReturnValue({ value: "cmorder000001" });
    vi.mocked(db.order.findUnique).mockResolvedValue(unpaidRow() as never);
    vi.mocked(payhereOrders.releaseUnpaidOrder).mockResolvedValue(false); // paid meanwhile
    expect((await cancelUnpaidOrder(undefined, fd()))?.error).toMatch(/already been settled/);
  });
});

describe("quoteCart", () => {
  it("returns an empty plan for an empty cart and rejects junk", async () => {
    expect(await quoteCart([])).toMatchObject({ ok: true, plan: { totalCents: 0 } });
    expect((await quoteCart("x")).ok).toBe(false);
    expect(server.quoteWithCoupon).not.toHaveBeenCalled();
  });

  it("quotes with a normalised coupon, and flags a malformed one without using it", async () => {
    const plan = { vendors: [], problems: [], subtotalCents: 0, shippingCents: 0, shippingEstimated: false, discountCents: 0, totalCents: 0, itemCount: 0, coupon: null };
    vi.mocked(server.quoteWithCoupon).mockResolvedValue({ plan });
    const items = [{ variantId: "a", quantity: 1 }];
    await quoteCart(items, "glow10");
    expect(vi.mocked(server.quoteWithCoupon).mock.calls[0][1]).toBe("GLOW10");
    const bad = await quoteCart(items, "x");
    expect(vi.mocked(server.quoteWithCoupon).mock.calls[1][1]).toBeNull();
    expect(bad).toMatchObject({ ok: true, couponError: expect.stringMatching(/3–20/) });
  });
});

describe("limits", () => {
  const items = [{ variantId: "a", quantity: 1 }];
  const only = (rule: string) => async (checks: [string, string | null][]) => ({ allowed: !checks.some(([r]) => r === rule), giveBack });

  it("stops guest orders from one address, but not signed-in customers", async () => {
    vi.mocked(takeAttempt).mockImplementation(only("guestOrderIp") as never);
    expect((await placeOrder(undefined, form()))?.error).toMatch(/Too many orders/);
    expect(server.placeCodOrder).not.toHaveBeenCalled();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: "N", email: "n@x.lk", role: "CUSTOMER" });
    expect((await placeOrder(undefined, form()))?.orderNumber).toBe(ORDER.orderNumber);
  });

  it("explains the open-order limit and does not count the refused order", async () => {
    vi.mocked(server.placeCodOrder).mockRejectedValue(new server.GuestLimitError());
    const state = await placeOrder(undefined, form());
    expect(state?.error).toMatch(/3 open cash on delivery orders.*sign in/);
    expect(state?.values?.fullName).toBe("Nimal");
    expect(giveBack).toHaveBeenCalledTimes(1);
  });

  it("counts only coupon codes that don't exist, in the cart and at checkout", async () => {
    vi.mocked(server.quoteWithCoupon).mockResolvedValueOnce({ plan: {} as never, couponError: server.UNKNOWN_COUPON });
    await quoteCart(items, "NOPE");
    expect(giveBack).not.toHaveBeenCalled();
    vi.mocked(server.quoteWithCoupon).mockResolvedValueOnce({ plan: {} as never });
    await quoteCart(items, "GLOW10");
    expect(giveBack).toHaveBeenCalledTimes(1);
    giveBack.mockClear();
    vi.mocked(server.placeCodOrder).mockRejectedValue(new server.CouponError(server.UNKNOWN_COUPON));
    await placeOrder(undefined, form({ couponCode: "NOPE" }));
    expect(giveBack).toHaveBeenCalledTimes(1); // the guest order only
  });

  it("still prices the cart when coupon tries are used up, without checking the code", async () => {
    vi.mocked(takeAttempt).mockImplementation(only("couponIp") as never);
    vi.mocked(server.quoteWithCoupon).mockResolvedValue({ plan: { totalCents: 5 } as never });
    expect(await quoteCart(items, "GLOW10")).toMatchObject({ ok: true, plan: { totalCents: 5 }, couponError: expect.stringMatching(/Too many/) });
    expect(vi.mocked(server.quoteWithCoupon).mock.calls[0][1]).toBeNull();
    expect((await placeOrder(undefined, form({ couponCode: "GLOW10" })))?.couponError).toMatch(/Too many/);
    expect(server.placeCodOrder).not.toHaveBeenCalled();
  });
});
