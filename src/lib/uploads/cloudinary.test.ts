import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createSignedUpload, getCloudinaryConfig, isOwnUpload, signParams, verifyUploadSignature } =
  await import("./cloudinary");

const config = { cloudName: "demo", apiKey: "123", apiSecret: "abcd" };

describe("signParams", () => {
  it("matches Cloudinary's documented example", () => {
    const signature = signParams(
      { eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 },
      "abcd",
    );
    expect(signature).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("sorts keys and skips empty values", () => {
    const expected = createHash("sha1").update("a=1&b=2secret").digest("hex");
    expect(signParams({ b: 2, empty: "", a: 1 }, "secret")).toBe(expected);
  });
});

describe("createSignedUpload", () => {
  it("signs folder, formats, size cap and timestamp; never exposes the secret", () => {
    const { uploadUrl, fields } = createSignedUpload(config, "products", "user1", 1700000000);
    expect(uploadUrl).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    expect(fields).toMatchObject({
      api_key: "123",
      folder: "acyncravers/products/user1",
      allowed_formats: "jpg,jpeg,png,webp",
      transformation: "c_limit,fl_force_strip,w_2000,h_2000",
      timestamp: "1700000000",
    });
    const { signature, ...rest } = fields;
    const signed = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "api_key"));
    expect(signature).toBe(signParams(signed, "abcd"));
    expect(JSON.stringify(fields)).not.toContain("abcd");
  });
});

describe("photo metadata (T-39)", () => {
  it.each(["products", "rentals", "events", "lost-found", "lost-found-replies"] as const)("strips GPS and other metadata from %s photos", (folder) => {
    const { fields } = createSignedUpload(config, folder, "user1", 1700000000);
    expect(fields.transformation).toBe("c_limit,fl_force_strip,w_2000,h_2000");
    const { signature, ...rest } = fields;
    const signed = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "api_key"));
    expect(signature).toBe(signParams(signed, "abcd"));
  });
});

describe("private documents", () => {
  it.each(["vendor-applications", "payment-slips"] as const)("keeps %s metadata for the admin review", (folder) => {
    expect(createSignedUpload(config, folder, "user1", 1700000000).fields.transformation).toBe("c_limit,w_2000,h_2000");
  });
});

describe("verifyUploadSignature", () => {
  const result = { public_id: "acyncravers/products/user1/x", version: 1712345678 };
  const signature = signParams(result, "abcd");

  it("accepts Cloudinary's response signature", () => {
    expect(verifyUploadSignature({ ...result, signature }, "abcd")).toBe(true);
  });

  it("rejects a tampered public_id or signature", () => {
    expect(verifyUploadSignature({ ...result, public_id: "other", signature }, "abcd")).toBe(false);
    expect(verifyUploadSignature({ ...result, signature: "bad" }, "abcd")).toBe(false);
  });
});

describe("isOwnUpload", () => {
  it("only matches the user's folder for that purpose", () => {
    expect(isOwnUpload("acyncravers/products/user1/x", "products", "user1")).toBe(true);
    expect(isOwnUpload("acyncravers/products/user2/x", "products", "user1")).toBe(false);
    expect(isOwnUpload("acyncravers/payment-slips/user1/x", "products", "user1")).toBe(false);
  });
});

describe("getCloudinaryConfig", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is null until all three keys are set", () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    vi.stubEnv("CLOUDINARY_API_KEY", "123");
    vi.stubEnv("CLOUDINARY_API_SECRET", "");
    expect(getCloudinaryConfig()).toBeNull();
    vi.stubEnv("CLOUDINARY_API_SECRET", "abcd");
    expect(getCloudinaryConfig()).toEqual(config);
  });
});

describe("private uploads (T-05)", () => {
  it("signs vendor-application uploads as authenticated assets", () => {
    const { fields } = createSignedUpload(config, "vendor-applications", "user1", 1700000000);
    expect(fields.type).toBe("authenticated");
    const { signature, ...rest } = fields;
    const signed = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "api_key"));
    expect(signature).toBe(signParams(signed, "abcd"));
  });

  it("keeps product uploads public", () => {
    expect(createSignedUpload(config, "products", "user1", 1700000000).fields.type).toBeUndefined();
  });

  it("builds an expiring signed download URL", async () => {
    const { privateDownloadUrl } = await import("./cloudinary");
    const url = new URL(
      privateDownloadUrl(config, { publicId: "acyncravers/vendor-applications/u1/a", format: "jpg" }, {
        now: 1700000000,
        expiresInSeconds: 300,
      }),
    );
    expect(url.origin + url.pathname).toBe("https://api.cloudinary.com/v1_1/demo/image/download");
    const q = Object.fromEntries(url.searchParams);
    expect(q).toMatchObject({ type: "authenticated", expires_at: "1700000300", api_key: "123", format: "jpg" });
    const { signature, ...rest } = q;
    const signed = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "api_key"));
    expect(signature).toBe(signParams(signed, "abcd"));
    expect(url.toString()).not.toContain("abcd");
  });
});
