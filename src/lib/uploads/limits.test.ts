import { describe, expect, it } from "vitest";
import { isPrivateFolder, MAX_IMAGE_BYTES, validateImageFile } from "./limits";

describe("validateImageFile", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts %s within the limit", (type) => {
    expect(validateImageFile({ type, size: 1024 })).toBeNull();
  });

  it("accepts exactly 5 MB", () => {
    expect(validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
  });

  it("rejects files over 5 MB", () => {
    expect(validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toMatch(/5 MB/);
  });

  it.each(["image/gif", "image/svg+xml", "application/pdf", ""])("rejects type %j", (type) => {
    expect(validateImageFile({ type, size: 1024 })).toMatch(/JPEG, PNG or WebP/);
  });

  it("rejects empty files", () => {
    expect(validateImageFile({ type: "image/png", size: 0 })).toMatch(/empty/);
  });
});

describe("isPrivateFolder", () => {
  it("keeps NIC/BR documents and bank slips private; product images public", () => {
    expect(isPrivateFolder("vendor-applications")).toBe(true);
    expect(isPrivateFolder("payment-slips")).toBe(true);
    expect(isPrivateFolder("products")).toBe(false);
  });

  it("keeps Lost & Found reply photos private; post photos are public", () => {
    expect(isPrivateFolder("lost-found-replies")).toBe(true);
    expect(isPrivateFolder("lost-found")).toBe(false);
  });
});
