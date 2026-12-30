import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./adapters", () => ({ sendSms: vi.fn(), sendEmail: vi.fn(), notificationMode: () => (process.env.NOTIFICATIONS_MODE === "live" ? "live" : "test") }));
vi.mock("@/lib/db", () => ({
  db: {
    order: { findUnique: vi.fn() },
    vendorOrder: { findUnique: vi.fn() },
    vendor: { findUnique: vi.fn() },
    subscription: { findMany: vi.fn() },
    rentalBooking: { findUnique: vi.fn() },
    lostFoundReply: { findUnique: vi.fn() },
  },
}));

const { sendSms, sendEmail } = await import("./adapters");
const { formatOrderDate } = await import("@/lib/orders/rules");
const { db } = await import("@/lib/db");
const { deliver, notifyBooking, notifyLostFound, notifyOrderPlaced, notifyOrderShipped, notifySubscriptionChanges, notifyVendorReviewed, notifyVendorSuspension } = await import("./notify");

const smsTo = () => vi.mocked(sendSms).mock.calls.map((c) => c[0].to);
const emailTo = () => vi.mocked(sendEmail).mock.calls.map((c) => c[0].to);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(sendSms).mockResolvedValue(undefined);
  vi.mocked(sendEmail).mockResolvedValue(undefined);
});

describe("deliver", () => {
  it("sends every channel, logs failures without throwing", async () => {
    vi.mocked(sendSms).mockRejectedValueOnce(new Error("Notify.lk responded 500"));
    const result = await deliver("test-event", [
      { sms: { to: "+94771234567", text: "a" }, email: { to: "a@b.lk", subject: "s", text: "t" } },
      null,
      { sms: { to: "+94770000000", text: "b" } },
    ]);
    expect(result).toEqual({ sent: 2, failed: 1 });
    expect(console.error).toHaveBeenCalledWith("[notifications] test-event: sms failed —", "Notify.lk responded 500");
  });
});

const guestOrder = {
  orderNumber: "ACR-261126-ABC123",
  totalCents: 500000,
  shippingPhone: "+94771234567",
  guestEmail: "guest@example.com",
  customer: null,
  vendorOrders: [
    {
      id: "vo1",
      subtotalCents: 300000,
      vendor: { shopName: "Glow Gear", user: { phone: "+94711111111", email: "glow@example.com" } },
      items: [{ productName: "LED Tee", variantLabel: null, quantity: 2, unitPriceCents: 150000 }],
    },
    {
      id: "vo2",
      subtotalCents: 200000,
      vendor: { shopName: "Rave Co", user: { phone: null, email: "rave@example.com" } },
      items: [{ productName: "Glow sticks", variantLabel: null, quantity: 1, unitPriceCents: 200000 }],
    },
  ],
};

describe("notifyOrderPlaced", () => {
  it("messages the customer (checkout phone + guest email) and every vendor", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(guestOrder as never);
    expect(await notifyOrderPlaced("o1")).toEqual({ sent: 5, failed: 0 });
    expect(smsTo()).toEqual(["+94771234567", "+94711111111"]);
    expect(emailTo()).toEqual(["guest@example.com", "glow@example.com", "rave@example.com"]);
    expect(vi.mocked(sendSms).mock.calls[1][0].text).toContain("2 items");
  });

  it("uses the account email for signed-in customers", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue({ ...guestOrder, guestEmail: null, customer: { email: "me@example.com" } } as never);
    await notifyOrderPlaced("o1");
    expect(emailTo()[0]).toBe("me@example.com");
  });

  it("never throws, even when the database read fails", async () => {
    vi.mocked(db.order.findUnique).mockRejectedValue(new Error("db down"));
    await expect(notifyOrderPlaced("o1")).resolves.toEqual({ sent: 0, failed: 1 });
    expect(console.error).toHaveBeenCalled();
  });

  it("does nothing for an unknown order", async () => {
    vi.mocked(db.order.findUnique).mockResolvedValue(null);
    expect(await notifyOrderPlaced("o1")).toEqual({ sent: 0, failed: 0 });
  });
});

describe("notifyOrderShipped", () => {
  const shipped = {
    status: "SHIPPED",
    courier: "Domex",
    trackingNumber: "DX123",
    shippedAt: new Date("2026-11-26T09:30:00Z"),
    vendor: { shopName: "Glow Gear" },
    order: { orderNumber: "ACR-1", shippingPhone: "+94771234567", guestEmail: null, customer: { email: "me@example.com" } },
  };

  it("sends courier + tracking to the customer", async () => {
    vi.mocked(db.vendorOrder.findUnique).mockResolvedValue(shipped as never);
    expect(await notifyOrderShipped("vo1")).toEqual({ sent: 2, failed: 0 });
    expect(vi.mocked(sendSms).mock.calls[0][0].text).toContain("Domex, tracking DX123");
    expect(emailTo()).toEqual(["me@example.com"]);
  });

  it("skips orders that are no longer shipped", async () => {
    vi.mocked(db.vendorOrder.findUnique).mockResolvedValue({ ...shipped, status: "DELIVERED" } as never);
    expect(await notifyOrderShipped("vo1")).toEqual({ sent: 0, failed: 0 });
  });
});

describe("notifyVendorReviewed", () => {
  const user = { phone: "+94711111111", email: "glow@example.com" };

  it("sends approval or rejection by current status", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ shopName: "Glow Gear", status: "APPROVED", rejectionReason: null, user } as never);
    await notifyVendorReviewed("v1");
    expect(vi.mocked(sendEmail).mock.calls[0][0].subject).toBe("Glow Gear is approved");

    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ shopName: "Glow Gear", status: "REJECTED", rejectionReason: "Blurry NIC", user } as never);
    await notifyVendorReviewed("v1");
    expect(vi.mocked(sendEmail).mock.calls[1][0].text).toContain("Reason: Blurry NIC");
  });

  it("sends nothing for a pending application", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValue({ shopName: "G", status: "PENDING", rejectionReason: null, user } as never);
    expect(await notifyVendorReviewed("v1")).toEqual({ sent: 0, failed: 0 });
  });
});

describe("notifyVendorSuspension", () => {
  it("sends the suspension with its reason, or the restore, by current status", async () => {
    const user = { phone: "+94711111111", email: "glow@example.com" };
    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ shopName: "Glow Gear", status: "SUSPENDED", suspensionReason: "Selling fakes", user } as never);
    await notifyVendorSuspension("v1");
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).toContain("Reason: Selling fakes");
    vi.mocked(db.vendor.findUnique).mockResolvedValueOnce({ shopName: "Glow Gear", status: "APPROVED", suspensionReason: null, user } as never);
    await notifyVendorSuspension("v1");
    expect(vi.mocked(sendEmail).mock.calls[1][0].subject).toMatch(/no longer suspended/);
  });
});

describe("notifySubscriptionChanges", () => {
  const sub = (id: string) => ({
    id,
    currentPeriodEnd: new Date("2026-11-25T18:30:00Z"),
    plan: { name: "Pro" },
    vendor: { shopName: `Shop ${id}`, user: { phone: null, email: `${id}@example.com` } },
  });

  it("sends 'due' for PAST_DUE and 'expired' for EXPIRED", async () => {
    vi.mocked(db.subscription.findMany).mockResolvedValue([sub("s1"), sub("s2")] as never);
    await notifySubscriptionChanges({ pastDue: ["s1"], expired: ["s2"] });
    const subjects = vi.mocked(sendEmail).mock.calls.map((c) => c[0].subject);
    expect(subjects).toEqual(["Renew your Pro plan for Shop s1", "Shop s2 is hidden — plan expired"]);
    expect(vi.mocked(sendEmail).mock.calls[0][0].text).toContain(`visible until ${formatOrderDate(new Date("2026-11-28T18:30:00Z"))}`);
  });

  it("skips the query when nothing changed", async () => {
    expect(await notifySubscriptionChanges({ pastDue: [], expired: [] })).toEqual({ sent: 0, failed: 0 });
    expect(db.subscription.findMany).not.toHaveBeenCalled();
  });
});

describe("notifyBooking", () => {
  const row = {
    id: "b1",
    bookingNumber: "RNT-261130-AAAAAA",
    rentalName: "Fog machine",
    startDate: new Date("2026-12-05T00:00:00Z"),
    endDate: new Date("2026-12-06T00:00:00Z"),
    quantity: 1,
    finalPriceCents: 100000,
    depositCents: 0,
    depositMethod: null,
    depositStatus: null,
    vendorNote: null,
    declineReason: null,
    contactName: "Nimal",
    contactPhone: "+94771111111",
    customer: { email: "c@x.lk" },
    vendor: { shopName: "Glow House", user: { phone: "+94772222222", email: "v@x.lk" } },
  };

  it("sends each step to the right side", async () => {
    vi.mocked(db.rentalBooking.findUnique).mockResolvedValue(row as never);
    await notifyBooking("b1", "requested");
    expect(smsTo()).toEqual(["+94772222222"]);
    vi.clearAllMocks();
    await notifyBooking("b1", "quoted");
    expect(smsTo()).toEqual(["+94771111111"]);
    expect(emailTo()).toEqual(["c@x.lk"]);
    vi.clearAllMocks();
    await notifyBooking("b1", "confirmed");
    expect(smsTo().sort()).toEqual(["+94771111111", "+94772222222"]);
  });

  it("does nothing for an unknown booking", async () => {
    vi.mocked(db.rentalBooking.findUnique).mockResolvedValue(null);
    expect(await notifyBooking("x", "declined")).toEqual({ sent: 0, failed: 0 });
  });
});

describe("notifyLostFound", () => {
  const row = {
    contactPhone: "+94772222222",
    user: { email: "replier@x.lk" },
    post: { id: "p1", title: "Black iPhone 15", kind: "LOST", contactPhone: "+94771111111", proofDetail: "lock screen is my dog", user: { email: "poster@x.lk" } },
  };
  beforeEach(() => vi.mocked(db.lostFoundReply.findUnique).mockResolvedValue(row as never));

  it("sends each step to the right side", async () => {
    await notifyLostFound("r1", "received");
    expect([smsTo(), emailTo()]).toEqual([["+94771111111"], ["poster@x.lk"]]);
    vi.clearAllMocks();
    await notifyLostFound("r1", "claimed");
    expect([smsTo(), emailTo()]).toEqual([["+94772222222"], ["replier@x.lk"]]);
    vi.clearAllMocks();
    await notifyLostFound("r1", "matched");
    expect(smsTo().sort()).toEqual(["+94771111111", "+94772222222"]);
    expect(emailTo().sort()).toEqual(["poster@x.lk", "replier@x.lk"]);
  });

  it("emails a declined reply to the side that didn't decline, without an SMS", async () => {
    await notifyLostFound("r1", "declined", "replier");
    await notifyLostFound("r1", "declined", "poster");
    expect(smsTo()).toEqual([]);
    expect(emailTo()).toEqual(["replier@x.lk", "poster@x.lk"]);
  });

  it("never puts a phone number or the proof in a message", async () => {
    for (const event of ["received", "claimed", "matched"] as const) await notifyLostFound("r1", event);
    await notifyLostFound("r1", "declined", "replier");
    const text = JSON.stringify([
      ...vi.mocked(sendSms).mock.calls.map((c) => c[0].text),
      ...vi.mocked(sendEmail).mock.calls.map((c) => [c[0].subject, c[0].text]),
    ]);
    expect(text).not.toMatch(/7711111|7722222|my dog/);
    // Nor does it even load the proof.
    expect(JSON.stringify(vi.mocked(db.lostFoundReply.findUnique).mock.calls[0][0])).not.toContain("proofDetail");
  });

  it("does nothing for an unknown reply", async () => {
    vi.mocked(db.lostFoundReply.findUnique).mockResolvedValue(null);
    expect(await notifyLostFound("x", "matched")).toEqual({ sent: 0, failed: 0 });
  });
});
