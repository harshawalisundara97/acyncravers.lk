import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/rate-limit/server", () => ({ takeAttempt: vi.fn() }));

const { requireUser } = await import("@/lib/auth/guards");
const { takeAttempt } = await import("@/lib/rate-limit/server");
const { signImageUpload } = await import("./actions");

const mockRequireUser = vi.mocked(requireUser);
const ok = { folder: "products" as const, type: "image/png", size: 1024 };

describe("signImageUpload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ id: "u1", name: null, email: "u@x.lk", role: "VENDOR" });
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: true, giveBack: async () => {} });
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    vi.stubEnv("CLOUDINARY_API_KEY", "123");
    vi.stubEnv("CLOUDINARY_API_SECRET", "abcd");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires a signed-in user", async () => {
    mockRequireUser.mockRejectedValue(new Error("REDIRECT:/sign-in"));
    await expect(signImageUpload(ok)).rejects.toThrow("REDIRECT:/sign-in");
  });

  it("signs a valid image into the user's folder", async () => {
    const result = await signImageUpload(ok);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.upload.fields.folder).toBe("acyncravers/products/u1");
  });

  it("counts uploads per account and refuses past the limit", async () => {
    await signImageUpload(ok);
    expect(takeAttempt).toHaveBeenCalledWith([["uploadUser", "u1"]]);
    vi.mocked(takeAttempt).mockResolvedValue({ allowed: false, giveBack: async () => {} });
    expect(await signImageUpload(ok)).toEqual({ ok: false, error: "Too many uploads. Try again later." });
  });

  it("rejects oversize files", async () => {
    const result = await signImageUpload({ ...ok, size: 5 * 1024 * 1024 + 1 });
    expect(result).toEqual({ ok: false, error: "Images must be 5 MB or smaller." });
  });

  it("rejects wrong types", async () => {
    const result = await signImageUpload({ ...ok, type: "image/gif" });
    expect(result).toEqual({ ok: false, error: "Only JPEG, PNG or WebP images are allowed." });
  });

  it("rejects unknown folders", async () => {
    const result = await signImageUpload({ ...ok, folder: "secrets" as never });
    expect(result.ok).toBe(false);
  });

  it.each([
    ["products", ["VENDOR"]],
    ["rentals", ["VENDOR"]],
    ["payment-slips", ["VENDOR"]],
    ["events", ["ADMIN"]],
    ["vendor-applications", ["CUSTOMER", "VENDOR", "ADMIN"]],
    ["lost-found", ["CUSTOMER", "VENDOR", "ADMIN"]],
    ["lost-found-replies", ["CUSTOMER", "VENDOR", "ADMIN"]],
  ] as const)("signs %s uploads only for %j", async (folder, allowed) => {
    for (const role of ["CUSTOMER", "VENDOR", "ADMIN"] as const) {
      mockRequireUser.mockResolvedValue({ id: "u1", name: null, email: "u@x.lk", role });
      const result = await signImageUpload({ ...ok, folder });
      if ((allowed as readonly string[]).includes(role)) expect(result.ok).toBe(true);
      else expect(result).toEqual({ ok: false, error: "Your account can't upload images here." });
    }
  });

  it("reports missing configuration", async () => {
    vi.stubEnv("CLOUDINARY_API_SECRET", "");
    expect(await signImageUpload(ok)).toEqual({
      ok: false,
      error: "Image uploads are not configured yet.",
    });
  });
});
