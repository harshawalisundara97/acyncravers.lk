import { beforeEach, describe, expect, it, vi } from "vitest";
import { signParams } from "@/lib/uploads/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/auth", () => ({ unstable_update: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn(), requireRole: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));
vi.mock("@/lib/notifications/notify", () => ({ notifyVendorReviewed: vi.fn() }));

const tx = {
  user: { update: vi.fn(), updateMany: vi.fn() },
  vendor: { create: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole, requireUser } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { notifyVendorReviewed } = await import("@/lib/notifications/notify");
const { approveVendorApplication, rejectVendorApplication, submitVendorApplication } = await import("./actions");

const SECRET = "abcd";
const customer = { id: "u1", name: "A", email: "a@x.lk", role: "CUSTOMER" as const };

function signedDoc(publicId = "acyncravers/vendor-applications/u1/nic") {
  return { publicId, version: 1, format: "jpg", signature: signParams({ public_id: publicId, version: 1 }, SECRET) };
}

function applicationForm(docs = [signedDoc()]) {
  const fd = new FormData();
  const fields: Record<string, string> = {
    shopName: "Glow Gear",
    description: "",
    phone: "0771234567",
    nicNumber: "901234567V",
    brNumber: "",
    bankName: "BOC",
    bankBranch: "Colombo",
    bankAccountName: "A Perera",
    bankAccountNumber: "0012345678",
    documents: JSON.stringify(docs),
  };
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const vendorFindUnique = vi.mocked(db.vendor.findUnique);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  vi.mocked(requireUser).mockResolvedValue(customer);
  vi.mocked(requireRole).mockResolvedValue({ ...customer, id: "admin", role: "ADMIN" });
  vi.mocked(db.user.findUnique).mockResolvedValue(null);
  vendorFindUnique.mockResolvedValue(null); // no existing application, slug free
});

describe("submitVendorApplication", () => {
  it("creates a PENDING application with verified private document refs", async () => {
    expect(await submitVendorApplication(undefined, applicationForm())).toEqual({ ok: true });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { phone: "+94771234567" } });
    const { data } = tx.vendor.create.mock.calls[0][0];
    expect(data).toMatchObject({
      userId: "u1",
      shopName: "Glow Gear",
      slug: "glow-gear",
      status: "PENDING",
      brNumber: null,
      documentUrls: ["acyncravers/vendor-applications/u1/nic.jpg"],
    });
  });

  it("blocks a duplicate while an application is pending", async () => {
    vendorFindUnique.mockResolvedValueOnce({ status: "PENDING" } as never);
    const result = await submitVendorApplication(undefined, applicationForm());
    expect(result?.error).toMatch(/already under review/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("maps a concurrent duplicate (unique violation) to an error", async () => {
    tx.vendor.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    const result = await submitVendorApplication(undefined, applicationForm());
    expect(result?.error).toMatch(/already have an application/);
  });

  it("re-submits a REJECTED application back to PENDING and clears the reason", async () => {
    vendorFindUnique.mockResolvedValueOnce({ status: "REJECTED" } as never);
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await submitVendorApplication(undefined, applicationForm())).toEqual({ ok: true });
    expect(tx.vendor.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", status: "REJECTED" },
      data: expect.objectContaining({ status: "PENDING", rejectionReason: null }),
    });
    expect(tx.vendor.create).not.toHaveBeenCalled();
  });

  it("rejects a forged document signature", async () => {
    const forged = { ...signedDoc(), signature: "f".repeat(40) };
    const result = await submitVendorApplication(undefined, applicationForm([forged]));
    expect(result?.error).toMatch(/could not be verified/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a document from another user's folder", async () => {
    const other = signedDoc("acyncravers/vendor-applications/u2/nic");
    const result = await submitVendorApplication(undefined, applicationForm([other]));
    expect(result?.error).toMatch(/could not be verified/);
  });

  it("rejects a mobile number owned by another account", async () => {
    vi.mocked(db.user.findUnique).mockResolvedValueOnce({ id: "u9" } as never);
    const result = await submitVendorApplication(undefined, applicationForm());
    expect(result?.error).toMatch(/already used/);
  });

  it("blocks admins", async () => {
    vi.mocked(requireUser).mockResolvedValueOnce({ ...customer, role: "ADMIN" });
    const result = await submitVendorApplication(undefined, applicationForm());
    expect(result?.error).toMatch(/Admin/);
  });
});

function idForm(extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.set("vendorId", "v1");
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}

describe("approveVendorApplication", () => {
  it("requires an admin", async () => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(approveVendorApplication(undefined, idForm())).rejects.toThrow("REDIRECT:/forbidden");
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("sets APPROVED and promotes the customer to VENDOR", async () => {
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.vendor.findUniqueOrThrow.mockResolvedValueOnce({ userId: "u1" });
    await expect(approveVendorApplication(undefined, idForm())).rejects.toThrow("REDIRECT:/admin/vendors");
    expect(tx.vendor.updateMany).toHaveBeenCalledWith({
      where: { id: "v1", status: "PENDING" },
      data: expect.objectContaining({ status: "APPROVED", rejectionReason: null, approvedAt: expect.any(Date) }),
    });
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", role: "CUSTOMER" },
      data: { role: "VENDOR" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: "admin", action: "vendor.approve", targetType: "Vendor", targetId: "v1" }),
    });
    expect(notifyVendorReviewed).toHaveBeenCalledWith("v1");
  });

  it("refuses when the application is not pending", async () => {
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 0 });
    const result = await approveVendorApplication(undefined, idForm());
    expect(result?.error).toMatch(/Only pending/);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect(notifyVendorReviewed).not.toHaveBeenCalled();
  });
});

describe("rejectVendorApplication", () => {
  it("stores the reason on a pending application", async () => {
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 1 });
    await expect(rejectVendorApplication(undefined, idForm({ reason: "NIC photo is blurry" }))).rejects.toThrow(
      "REDIRECT:/admin/vendors",
    );
    expect(tx.vendor.updateMany).toHaveBeenCalledWith({
      where: { id: "v1", status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: "NIC photo is blurry" },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "vendor.reject", targetId: "v1", note: "NIC photo is blurry" }),
    });
    expect(notifyVendorReviewed).toHaveBeenCalledWith("v1");
  });

  it("requires a reason", async () => {
    const result = await rejectVendorApplication(undefined, idForm({ reason: "" }));
    expect(result?.error).toBeDefined();
    expect(tx.vendor.updateMany).not.toHaveBeenCalled();
  });

  it("refuses when the application is not pending", async () => {
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 0 });
    const result = await rejectVendorApplication(undefined, idForm({ reason: "NIC photo is blurry" }));
    expect(result?.error).toMatch(/Only pending/);
    expect(notifyVendorReviewed).not.toHaveBeenCalled();
  });
});
