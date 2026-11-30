import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifySignature } from "@/lib/payhere/hash";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/subscriptions/payhere-notify", () => ({ applyPayhereNotify: vi.fn() }));
vi.mock("@/lib/checkout/payhere-orders", () => ({ applyOrderPayhereNotify: vi.fn() }));
vi.mock("@/lib/bookings/server", () => ({ applyBookingPayhereNotify: vi.fn() }));
vi.mock("@/lib/notifications/notify", () => ({ notifyOrderPlaced: vi.fn(), notifyBooking: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));

const { applyPayhereNotify } = await import("@/lib/subscriptions/payhere-notify");
const { applyOrderPayhereNotify } = await import("@/lib/checkout/payhere-orders");
const { notifyOrderPlaced, notifyBooking } = await import("@/lib/notifications/notify");
const { applyBookingPayhereNotify } = await import("@/lib/bookings/server");
const { POST } = await import("./route");

const SECRET = "sandbox-secret";
const fields = { merchant_id: "1211149", order_id: "SUB-cmsub000000001-abc", payhere_amount: "1500.00", payhere_currency: "LKR", status_code: "2" };

function post(body: Record<string, string>) {
  return new Request("http://localhost/api/payhere/notify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("PAYHERE_MERCHANT_ID", "1211149");
  vi.stubEnv("PAYHERE_MERCHANT_SECRET", SECRET);
  vi.mocked(applyPayhereNotify).mockResolvedValue("activated");
});

describe("POST /api/payhere/notify", () => {
  it("routes BKG- ids to rental deposits and announces the confirmation once paid", async () => {
    const dep = { ...fields, order_id: "BKG-cmbooking0001-abc", payhere_amount: "10000.00" };
    vi.mocked(applyBookingPayhereNotify).mockResolvedValue({ outcome: "paid", bookingId: "cmbooking0001" });
    const res = await POST(post({ ...dep, md5sig: notifySignature(dep, SECRET), payment_id: "7" }));
    expect(await res.text()).toBe("paid");
    expect(applyBookingPayhereNotify).toHaveBeenCalledWith(expect.objectContaining({ order_id: dep.order_id }), expect.any(Date));
    expect(notifyBooking).toHaveBeenCalledWith("cmbooking0001", "confirmed");
    expect(applyPayhereNotify).not.toHaveBeenCalled();
    expect(applyOrderPayhereNotify).not.toHaveBeenCalled();
  });

  it("does not announce a deposit that wasn't confirmed, and checks the signature first", async () => {
    const dep = { ...fields, order_id: "BKG-cmbooking0001-abc" };
    vi.mocked(applyBookingPayhereNotify).mockResolvedValue({ outcome: "paid-late", bookingId: "cmbooking0001" });
    expect(await (await POST(post({ ...dep, md5sig: notifySignature(dep, SECRET), payment_id: "7" }))).text()).toBe("paid-late");
    expect(notifyBooking).not.toHaveBeenCalled();
    expect((await POST(post({ ...dep, md5sig: notifySignature(dep, "wrong") }))).status).toBe(400);
    expect(applyBookingPayhereNotify).toHaveBeenCalledTimes(1);
  });

  it("applies a correctly signed notification", async () => {
    const res = await POST(post({ ...fields, md5sig: notifySignature(fields, SECRET), payment_id: "1" }));
    expect(res.status).toBe(200);
    expect(applyPayhereNotify).toHaveBeenCalledWith(expect.objectContaining({ order_id: fields.order_id, payment_id: "1" }), expect.any(Date));
  });

  it("rejects an invalid signature without touching state", async () => {
    const res = await POST(post({ ...fields, md5sig: notifySignature(fields, "wrong") }));
    expect(res.status).toBe(400);
    expect(applyPayhereNotify).not.toHaveBeenCalled();
  });

  it("rejects a tampered amount and a missing signature", async () => {
    const sig = notifySignature(fields, SECRET);
    expect((await POST(post({ ...fields, payhere_amount: "1.00", md5sig: sig }))).status).toBe(400);
    expect((await POST(post(fields))).status).toBe(400);
    expect(applyPayhereNotify).not.toHaveBeenCalled();
  });

  it("routes ORD- ids to order payments and announces the order once paid", async () => {
    const order = { ...fields, order_id: "ORD-cmorder000001-abc", payhere_amount: "2500.00" };
    vi.mocked(applyOrderPayhereNotify).mockResolvedValue({ outcome: "paid", orderId: "cmorder000001" });
    const res = await POST(post({ ...order, md5sig: notifySignature(order, SECRET), payment_id: "9" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("paid");
    expect(applyOrderPayhereNotify).toHaveBeenCalledWith(expect.objectContaining({ order_id: order.order_id }), expect.any(Date));
    expect(applyPayhereNotify).not.toHaveBeenCalled();
    expect(notifyOrderPlaced).toHaveBeenCalledWith("cmorder000001");
  });

  it("does not announce a duplicate or released order", async () => {
    const order = { ...fields, order_id: "ORD-cmorder000001-abc", status_code: "-2" };
    vi.mocked(applyOrderPayhereNotify).mockResolvedValue({ outcome: "released", orderId: "cmorder000001" });
    expect((await POST(post({ ...order, md5sig: notifySignature(order, SECRET) }))).status).toBe(200);
    expect(notifyOrderPlaced).not.toHaveBeenCalled();
  });

  it("rejects a forged order notification without touching state", async () => {
    const order = { ...fields, order_id: "ORD-cmorder000001-abc" };
    expect((await POST(post({ ...order, md5sig: notifySignature(order, "guess") }))).status).toBe(400);
    expect(applyOrderPayhereNotify).not.toHaveBeenCalled();
  });

  it("returns 503 when PayHere is not configured", async () => {
    vi.stubEnv("PAYHERE_MERCHANT_SECRET", "");
    expect((await POST(post({ ...fields, md5sig: "x" }))).status).toBe(503);
    expect(applyPayhereNotify).not.toHaveBeenCalled();
  });
});
