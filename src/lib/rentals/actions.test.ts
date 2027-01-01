import { beforeEach, describe, expect, it, vi } from "vitest";
import { signParams } from "@/lib/uploads/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: vi.fn(async () => false) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/subscriptions/server", () => ({ getProductAllowance: vi.fn() }));

const tx = {
  $queryRaw: vi.fn(),
  rentalItem: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  rentalImage: { deleteMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    rentalItem: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { getProductAllowance } = await import("@/lib/subscriptions/server");
const { db } = await import("@/lib/db");
const { hasOversizedUpload } = await import("@/lib/uploads/stored-size");
const actions = await import("./actions");

const SECRET = "abcd";
const vendorUser = { id: "u1", name: "V", email: "v@x.lk", role: "VENDOR" as const };

function upload(publicId = "acyncravers/rentals/u1/pic", secret = SECRET) {
  return { publicId, version: 3, format: "jpg", signature: signParams({ public_id: publicId, version: 3 }, secret) };
}

function rentalForm(patch: Record<string, unknown> = {}) {
  const fields: Record<string, unknown> = {
    name: "Fog machine",
    description: "1500W",
    dailyPrice: "4500",
    deposit: "10000",
    quantity: "2",
    status: "ACTIVE",
    images: [upload()],
    ...patch,
  };
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, typeof v === "string" ? v : JSON.stringify(v));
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

const idForm = (id = "r1") => {
  const fd = new FormData();
  fd.set("id", id);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED" } as never);
  vi.mocked(db.rentalItem.findMany).mockResolvedValue([]);
  vi.mocked(getProductAllowance).mockResolvedValue({ max: 20, used: 3, remaining: 17 });
});

describe("createRental", () => {
  it("requires VENDOR and creates the rental with cents, a de-duplicated slug and a server-built image URL", async () => {
    vi.mocked(db.rentalItem.findMany).mockResolvedValue([{ slug: "fog-machine" }] as never);
    expect(await redirectsTo(actions.createRental(undefined, rentalForm()))).toBe("/vendor/rentals");
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/rentals/new");
    expect(tx.rentalItem.create).toHaveBeenCalledWith({
      data: {
        vendorId: "v1",
        name: "Fog machine",
        slug: "fog-machine-2",
        description: "1500W",
        dailyPriceCents: 450000,
        depositCents: 1000000,
        quantity: 2,
        status: "ACTIVE",
        images: { create: [{ url: "https://res.cloudinary.com/demo/image/upload/v3/acyncravers/rentals/u1/pic.jpg", sortOrder: 0 }] },
      },
    });
  });

  it("checks the shared listing limit under the vendor-row lock inside the transaction", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 20, used: 20, remaining: 0 });
    expect((await actions.createRental(undefined, rentalForm()))?.error).toMatch(/allows 20 listings/);
    expect(getProductAllowance).toHaveBeenCalledWith("v1", expect.any(Date), tx);
    expect(tx.$queryRaw.mock.calls[0][0].join("?")).toMatch(/FROM "Vendor" WHERE id = \? FOR UPDATE/);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(getProductAllowance).mock.invocationCallOrder[0]);
    expect(tx.rentalItem.create).not.toHaveBeenCalled();
  });

  it("blocks vendors without a live plan", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 0, used: 0, remaining: 0 });
    expect((await actions.createRental(undefined, rentalForm()))?.error).toMatch(/active plan/);
    expect(tx.rentalItem.create).not.toHaveBeenCalled();
  });

  it("refuses non-approved vendors", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "PENDING" } as never);
    expect((await actions.createRental(undefined, rentalForm()))?.error).toMatch(/approved/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an image that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect((await actions.createRental(undefined, rentalForm({ images: [upload()] })))?.error).toBe("Images must be 5 MB or smaller.");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects images from another user, another folder or with a forged signature", async () => {
    for (const img of [upload("acyncravers/rentals/other/pic"), upload("acyncravers/products/u1/pic"), upload(undefined, "wrong")]) {
      expect((await actions.createRental(undefined, rentalForm({ images: [img] })))?.error).toMatch(/could not be verified/);
    }
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects existing-image ids on create and invalid input", async () => {
    expect((await actions.createRental(undefined, rentalForm({ images: [{ id: "x" }] })))?.error).toMatch(/could not be found/);
    expect((await actions.createRental(undefined, rentalForm({ dailyPrice: "abc" })))?.error).toMatch(/Daily price/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("updateRental", () => {
  const owned = { id: "r1", status: "ACTIVE", images: [{ id: "i1" }, { id: "i2" }] };

  it("only finds rentals of the signed-in vendor", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(null);
    const fd = rentalForm();
    fd.set("id", "r-other");
    expect(await actions.updateRental(undefined, fd)).toEqual({ error: "Unknown rental." });
    expect(db.rentalItem.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "r-other", vendorId: "v1" } }));
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("updates fields, deletes removed images, reorders kept ones and adds new uploads", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(owned as never);
    const fd = rentalForm({ images: [{ id: "i2" }, upload()], deposit: "" });
    fd.set("id", "r1");
    expect(await redirectsTo(actions.updateRental(undefined, fd))).toBe("/vendor/rentals");
    expect(tx.rentalItem.update).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: { name: "Fog machine", description: "1500W", dailyPriceCents: 450000, depositCents: 0, quantity: 2, status: "ACTIVE" },
    });
    expect(tx.rentalImage.deleteMany).toHaveBeenCalledWith({ where: { rentalItemId: "r1", id: { notIn: ["i2"] } } });
    expect(tx.rentalImage.update).toHaveBeenCalledWith({ where: { id: "i2" }, data: { sortOrder: 0 } });
    expect(tx.rentalImage.createMany).toHaveBeenCalledWith({
      data: [{ url: expect.stringContaining("/v3/acyncravers/rentals/u1/pic.jpg"), sortOrder: 1, rentalItemId: "r1" }],
    });
  });

  it("rejects image ids from another rental", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue(owned as never);
    const fd = rentalForm({ images: [{ id: "foreign" }] });
    fd.set("id", "r1");
    expect((await actions.updateRental(undefined, fd))?.error).toMatch(/could not be found/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("keeps an archived rental archived", async () => {
    vi.mocked(db.rentalItem.findFirst).mockResolvedValue({ ...owned, status: "ARCHIVED" } as never);
    const fd = rentalForm({ images: [] });
    fd.set("id", "r1");
    await redirectsTo(actions.updateRental(undefined, fd));
    expect(tx.rentalItem.update.mock.calls[0][0].data).not.toHaveProperty("status");
  });
});

describe("archiveRental / restoreRental", () => {
  it("archives only the signed-in vendor's non-archived rental", async () => {
    vi.mocked(db.rentalItem.updateMany).mockResolvedValue({ count: 1 });
    expect(await actions.archiveRental(undefined, idForm())).toEqual({ ok: true });
    expect(db.rentalItem.updateMany).toHaveBeenCalledWith({
      where: { id: "r1", vendor: { userId: "u1" }, status: { not: "ARCHIVED" } },
      data: { status: "ARCHIVED" },
    });
    vi.mocked(db.rentalItem.updateMany).mockResolvedValue({ count: 0 });
    expect((await actions.archiveRental(undefined, idForm("other")))?.error).toMatch(/Only your/);
  });

  it("restores to DRAFT under the lock when the plan has room", async () => {
    tx.rentalItem.updateMany.mockResolvedValue({ count: 1 });
    expect(await actions.restoreRental(undefined, idForm())).toEqual({ ok: true });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.rentalItem.updateMany).toHaveBeenCalledWith({ where: { id: "r1", vendorId: "v1", status: "ARCHIVED" }, data: { status: "DRAFT" } });
  });

  it("refuses to restore past the limit or a rental that isn't archived and owned", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 5, used: 5, remaining: 0 });
    expect((await actions.restoreRental(undefined, idForm()))?.error).toMatch(/allows 5/);
    expect(tx.rentalItem.updateMany).not.toHaveBeenCalled();
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 5, used: 1, remaining: 4 });
    tx.rentalItem.updateMany.mockResolvedValue({ count: 0 });
    expect((await actions.restoreRental(undefined, idForm()))?.error).toMatch(/Only your archived/);
  });
});
