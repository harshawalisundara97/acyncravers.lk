import { beforeEach, describe, expect, it, vi } from "vitest";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";
import { signParams } from "@/lib/uploads/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: vi.fn(async () => false) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/auth", () => ({ unstable_update: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn(), requireRole: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));
vi.mock("@/lib/notifications/notify", () => ({ notifyVendorReviewed: vi.fn(), notifyVendorSuspension: vi.fn() }));

const tx = {
  user: { update: vi.fn(), updateMany: vi.fn() },
  vendor: { create: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
  adminAuditLog: { create: vi.fn() },
  sellerTermsAcceptance: { createMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn(), updateMany: vi.fn() },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole, requireUser } = await import("@/lib/auth/guards");
const { db } = await import("@/lib/db");
const { hasOversizedUpload } = await import("@/lib/uploads/stored-size");
const { notifyVendorReviewed, notifyVendorSuspension } = await import("@/lib/notifications/notify");
const { approveVendorApplication, rejectVendorApplication, restoreVendor, saveContactPhone, submitVendorApplication, suspendVendor } = await import("./actions");

const SECRET = "abcd";
const customer = { id: "u1", name: "A", email: "a@x.lk", role: "CUSTOMER" as const };

function signedDoc(publicId = "acyncravers/vendor-applications/u1/nic") {
  return { publicId, version: 1, format: "jpg", signature: signParams({ public_id: publicId, version: 1 }, SECRET) };
}

function applicationForm(docs = [signedDoc()]) {
  const fd = new FormData();
  const fields: Record<string, string> = {
    sellerTerms: SELLER_TERMS_VERSION,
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
  it("refuses a document that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect(await submitVendorApplication(undefined, applicationForm())).toEqual({ error: "Images must be 5 MB or smaller." });
    expect(hasOversizedUpload).toHaveBeenCalledWith(expect.anything(), "vendor-applications", [signedDoc().publicId]);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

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
      termsAccepted: { create: { version: SELLER_TERMS_VERSION } },
    });
  });

  it("needs the current seller terms to be accepted", async () => {
    for (const change of [(fd: FormData) => fd.delete("sellerTerms"), (fd: FormData) => fd.set("sellerTerms", "old")]) {
      const fd = applicationForm();
      change(fd);
      expect((await submitVendorApplication(undefined, fd))?.error).toMatch(/seller terms/);
    }
    expect(db.$transaction).not.toHaveBeenCalled();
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
    tx.vendor.findUniqueOrThrow.mockResolvedValueOnce({ id: "v1" });
    expect(await submitVendorApplication(undefined, applicationForm())).toEqual({ ok: true });
    expect(tx.vendor.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", status: "REJECTED" },
      data: expect.objectContaining({ status: "PENDING", rejectionReason: null }),
    });
    expect(tx.sellerTermsAcceptance.createMany).toHaveBeenCalledWith({ data: { vendorId: "v1", version: SELLER_TERMS_VERSION }, skipDuplicates: true });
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

describe.each([
  ["suspendVendor", suspendVendor, "APPROVED", { status: "SUSPENDED", suspendedAt: expect.any(Date), suspensionReason: "Selling fakes" }, "vendor.suspend"],
  ["restoreVendor", restoreVendor, "SUSPENDED", { status: "APPROVED", suspendedAt: null, suspensionReason: null }, "vendor.restore"],
] as const)("%s", (_name, action, from, data, audit) => {
  const input = (reason = "Selling fakes") => {
    const fd = new FormData();
    fd.set("vendorId", "v1");
    fd.set("reason", reason);
    return fd;
  };

  it("is admin-only", async () => {
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(action(undefined, input())).rejects.toThrow("REDIRECT:/forbidden");
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    expect(tx.vendor.updateMany).not.toHaveBeenCalled();
  });

  it("changes the status, audits the reason and tells the shop", async () => {
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await action(undefined, input())).toEqual({ ok: true });
    expect(tx.vendor.updateMany).toHaveBeenCalledWith({ where: { id: "v1", status: from }, data });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: audit, targetId: "v1", note: "Selling fakes" }) });
    expect(notifyVendorSuspension).toHaveBeenCalledWith("v1");
  });

  it("needs a reason and the right current status", async () => {
    expect((await action(undefined, input("no")))?.error).toMatch(/reason/i);
    tx.vendor.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await action(undefined, input()))?.error).toMatch(/suspended/);
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
    expect(notifyVendorSuspension).not.toHaveBeenCalled();
  });
});

describe("saveContactPhone", () => {
  const input = (contactPhone: string) => {
    const fd = new FormData();
    fd.set("contactPhone", contactPhone);
    return fd;
  };

  it("saves, normalises and clears only the signed-in vendor's own number", async () => {
    vi.mocked(requireRole).mockResolvedValue({ id: "v-user", name: null, email: null, role: "VENDOR" });
    vi.mocked(db.vendor.updateMany).mockResolvedValue({ count: 1 });
    expect(await saveContactPhone(undefined, input("077 123 4567"))).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/contact");
    expect(db.vendor.updateMany).toHaveBeenLastCalledWith({ where: { userId: "v-user" }, data: { contactPhone: "+94771234567" } });
    expect(await saveContactPhone(undefined, input("  "))).toEqual({ ok: true });
    expect(db.vendor.updateMany).toHaveBeenLastCalledWith({ where: { userId: "v-user" }, data: { contactPhone: null } });
  });

  it("refuses a bad number and anyone who isn't a vendor", async () => {
    vi.mocked(db.vendor.updateMany).mockClear();
    expect((await saveContactPhone(undefined, input("12345")))?.error).toMatch(/mobile number/);
    vi.mocked(requireRole).mockRejectedValueOnce(new Error("REDIRECT:/forbidden"));
    await expect(saveContactPhone(undefined, input("0771234567"))).rejects.toThrow("REDIRECT:/forbidden");
    expect(db.vendor.updateMany).not.toHaveBeenCalled();
  });
});
