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
  product: { update: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  productVariant: { deleteMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  productImage: { deleteMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    vendor: { findUnique: vi.fn() },
    category: { count: vi.fn() },
    product: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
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

function upload(publicId = "acyncravers/products/u1/pic", secret = SECRET) {
  return { publicId, version: 3, format: "jpg", signature: signParams({ public_id: publicId, version: 3 }, secret) };
}

function productForm(patch: Record<string, unknown> = {}) {
  const fields: Record<string, unknown> = {
    name: "Neon tee",
    description: "Glows",
    categoryId: "cat1",
    price: "2500",
    status: "ACTIVE",
    variants: [{ size: "M", colour: "", sku: "", price: "", stock: "4" }],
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

beforeEach(() => {
  vi.clearAllMocks();
  tx.productVariant.updateMany.mockResolvedValue({ count: 1 });
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  vi.mocked(requireRole).mockResolvedValue(vendorUser);
  vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "APPROVED" } as never);
  vi.mocked(db.category.count).mockResolvedValue(1);
  vi.mocked(db.product.findMany).mockResolvedValue([]);
  vi.mocked(getProductAllowance).mockResolvedValue({ max: 20, used: 3, remaining: 17 });
});

describe("createProduct", () => {
  it("requires the VENDOR role and creates the product with variants and a server-built image URL", async () => {
    vi.mocked(db.product.findMany).mockResolvedValue([{ slug: "neon-tee" }] as never);
    expect(await redirectsTo(actions.createProduct(undefined, productForm()))).toBe("/vendor/products");
    expect(requireRole).toHaveBeenCalledWith(["VENDOR"], "/vendor/products/new");
    expect(tx.product.create).toHaveBeenCalledWith({
      data: {
        vendorId: "v1",
        categoryId: "cat1",
        name: "Neon tee",
        slug: "neon-tee-2",
        description: "Glows",
        priceCents: 250000,
        status: "ACTIVE",
        variants: { create: [{ size: "M", colour: null, sku: null, priceCents: null, stock: 4 }] },
        images: {
          create: [{ url: "https://res.cloudinary.com/demo/image/upload/v3/acyncravers/products/u1/pic.jpg", sortOrder: 0 }],
        },
      },
    });
  });

  it("enforces the plan limit server-side, counted under the vendor-row lock in the create transaction", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 20, used: 20, remaining: 0 });
    expect(await actions.createProduct(undefined, productForm())).toEqual({ error: expect.stringMatching(/allows 20/) });
    expect(getProductAllowance).toHaveBeenCalledWith("v1", expect.any(Date), tx);
    expect(tx.$queryRaw.mock.calls[0][0].join("?")).toMatch(/FROM "Vendor" WHERE id = \? FOR UPDATE/);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(getProductAllowance).mock.invocationCallOrder[0]);
    expect(tx.product.create).not.toHaveBeenCalled();
  });

  it("blocks vendors without a live plan", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 0, used: 0, remaining: 0 });
    expect(await actions.createProduct(undefined, productForm())).toEqual({ error: expect.stringMatching(/active plan/) });
    expect(tx.product.create).not.toHaveBeenCalled();
  });

  it("refuses non-approved vendors", async () => {
    vi.mocked(db.vendor.findUnique).mockResolvedValue({ id: "v1", status: "SUSPENDED" } as never);
    expect((await actions.createProduct(undefined, productForm()))?.error).toMatch(/approved/);
    expect(tx.product.create).not.toHaveBeenCalled();
  });

  it("refuses an image that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect(await actions.createProduct(undefined, productForm({ images: [upload()] }))).toMatchObject({ error: "Images must be 5 MB or smaller." });
    expect(hasOversizedUpload).toHaveBeenCalledWith(expect.anything(), "products", [upload().publicId]);
    expect(tx.product.create).not.toHaveBeenCalled();
  });

  it("rejects an image uploaded by another user", async () => {
    const r = await actions.createProduct(undefined, productForm({ images: [upload("acyncravers/products/other/pic")] }));
    expect(r?.error).toMatch(/could not be verified/);
  });

  it("rejects a forged upload signature", async () => {
    const r = await actions.createProduct(undefined, productForm({ images: [upload(undefined, "wrong")] }));
    expect(r?.error).toMatch(/could not be verified/);
  });

  it("rejects existing-image ids on create", async () => {
    const r = await actions.createProduct(undefined, productForm({ images: [{ id: "someone-elses" }] }));
    expect(r?.error).toMatch(/could not be found/);
    expect(tx.product.create).not.toHaveBeenCalled();
  });

  it("rejects an unknown category", async () => {
    vi.mocked(db.category.count).mockResolvedValue(0);
    expect(await actions.createProduct(undefined, productForm())).toEqual({ error: "Choose a category." });
  });
});

describe("updateProduct", () => {
  const owned = {
    id: "p1",
    status: "ACTIVE",
    variants: [{ id: "va" }, { id: "vb" }],
    images: [{ id: "i1" }, { id: "i2" }],
  };

  it("only finds products of the signed-in vendor", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(null);
    const fd = productForm();
    fd.set("id", "p-other");
    expect(await actions.updateProduct(undefined, fd)).toEqual({ error: "Unknown product." });
    expect(db.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "p-other", vendorId: "v1" } }));
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("updates kept variants, creates new ones, deletes removed ones and reorders images", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    const fd = productForm({
      variants: [
        { id: "vb", size: "L", stock: "2", stockWas: "5" },
        { size: "XL", stock: "1" },
      ],
      images: [{ id: "i2" }, upload()],
    });
    fd.set("id", "p1");
    expect(await redirectsTo(actions.updateProduct(undefined, fd))).toBe("/vendor/products");
    expect(tx.product.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "p1" }, data: expect.objectContaining({ status: "ACTIVE", priceCents: 250000 }) }));
    expect(tx.productVariant.deleteMany).toHaveBeenCalledWith({ where: { productId: "p1", id: { notIn: ["vb"] } } });
    expect(tx.productVariant.update).toHaveBeenCalledWith({ where: { id: "vb" }, data: { size: "L", colour: null, sku: null, priceCents: null } });
    expect(tx.productVariant.updateMany).toHaveBeenCalledWith({ where: { id: "vb", stock: 5 }, data: { stock: 2 } });
    expect(tx.productVariant.create).toHaveBeenCalledWith({ data: expect.objectContaining({ size: "XL", productId: "p1" }) });
    expect(tx.productImage.deleteMany).toHaveBeenCalledWith({ where: { productId: "p1", id: { notIn: ["i2"] } } });
    expect(tx.productImage.update).toHaveBeenCalledWith({ where: { id: "i2" }, data: { sortOrder: 0 } });
    expect(tx.productImage.createMany).toHaveBeenCalledWith({
      data: [{ url: expect.stringContaining("/v3/acyncravers/products/u1/pic.jpg"), sortOrder: 1, productId: "p1" }],
    });
  });

  it("leaves stock alone unless the vendor changed it", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    const fd = productForm({ variants: [{ id: "vb", size: "L", stock: "5", stockWas: "5" }], images: [] });
    fd.set("id", "p1");
    expect(await redirectsTo(actions.updateProduct(undefined, fd))).toBe("/vendor/products");
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
    expect(vi.mocked(tx.productVariant.update).mock.calls[0][0].data).not.toHaveProperty("stock");
  });

  it("refuses a stock change when some sold meanwhile, and returns the current number", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    tx.productVariant.updateMany.mockResolvedValueOnce({ count: 0 });
    tx.productVariant.findUnique.mockResolvedValueOnce({ stock: 3 });
    const fd = productForm({ variants: [{ id: "vb", size: "L", stock: "8", stockWas: "5" }], images: [] });
    fd.set("id", "p1");
    const state = await actions.updateProduct(undefined, fd);
    expect(state).toMatchObject({ error: expect.stringMatching(/stock.*changed.*L/i), currentStock: { vb: 3 } });
  });

  it("refuses an existing variant sent without the stock it was opened with", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    const fd = productForm({ variants: [{ id: "vb", size: "L", stock: "8" }], images: [] });
    fd.set("id", "p1");
    expect((await actions.updateProduct(undefined, fd))?.error).toMatch(/Reload/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects variant ids from another product", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    const fd = productForm({ variants: [{ id: "foreign", size: "M", stock: "1" }] });
    fd.set("id", "p1");
    expect((await actions.updateProduct(undefined, fd))?.error).toMatch(/Unknown variant/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects image ids from another product", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue(owned as never);
    const fd = productForm({ images: [{ id: "foreign" }] });
    fd.set("id", "p1");
    expect((await actions.updateProduct(undefined, fd))?.error).toMatch(/could not be found/);
  });

  it("keeps an archived product archived", async () => {
    vi.mocked(db.product.findFirst).mockResolvedValue({ ...owned, status: "ARCHIVED" } as never);
    const fd = productForm({ images: [] });
    fd.set("id", "p1");
    await redirectsTo(actions.updateProduct(undefined, fd));
    expect(tx.product.update.mock.calls[0][0].data).not.toHaveProperty("status");
  });
});

describe("archiveProduct / restoreProduct", () => {
  const idForm = () => {
    const fd = new FormData();
    fd.set("id", "p1");
    return fd;
  };

  it("archives only the signed-in vendor's product and frees its featured slot", async () => {
    vi.mocked(db.product.updateMany).mockResolvedValue({ count: 1 });
    expect(await actions.archiveProduct(undefined, idForm())).toEqual({ ok: true });
    expect(db.product.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", vendor: { userId: "u1" }, status: { not: "ARCHIVED" } },
      data: { status: "ARCHIVED", isFeatured: false, featuredAt: null },
    });
  });

  it("reports when nothing was archived (not owned)", async () => {
    vi.mocked(db.product.updateMany).mockResolvedValue({ count: 0 });
    expect((await actions.archiveProduct(undefined, idForm()))?.error).toMatch(/Only your/);
  });

  it("restores to DRAFT when the plan has room (limit counted under the lock)", async () => {
    tx.product.updateMany.mockResolvedValue({ count: 1 });
    expect(await actions.restoreProduct(undefined, idForm())).toEqual({ ok: true });
    expect(getProductAllowance).toHaveBeenCalledWith("v1", expect.any(Date), tx);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", vendorId: "v1", status: "ARCHIVED" },
      data: { status: "DRAFT" },
    });
  });

  it("refuses to restore past the plan limit", async () => {
    vi.mocked(getProductAllowance).mockResolvedValue({ max: 5, used: 5, remaining: 0 });
    expect((await actions.restoreProduct(undefined, idForm()))?.error).toMatch(/allows 5/);
    expect(tx.product.updateMany).not.toHaveBeenCalled();
  });

  it("refuses to restore a product that isn't one of the vendor's archived products", async () => {
    tx.product.updateMany.mockResolvedValue({ count: 0 });
    expect((await actions.restoreProduct(undefined, idForm()))?.error).toMatch(/Only your archived/);
  });
});
