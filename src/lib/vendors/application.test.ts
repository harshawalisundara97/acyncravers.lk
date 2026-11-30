import { describe, expect, it } from "vitest";
import { applicationGate, canReview, documentRef, parseDocumentRef, slugify } from "./application";

describe("applicationGate", () => {
  it("lets a customer with no application create one", () => {
    expect(applicationGate("CUSTOMER", null)).toEqual({ ok: true, mode: "create" });
  });
  it("lets a rejected applicant re-submit", () => {
    expect(applicationGate("CUSTOMER", { status: "REJECTED" })).toEqual({ ok: true, mode: "resubmit" });
  });
  it.each(["PENDING", "APPROVED", "SUSPENDED"] as const)("blocks a duplicate while %s", (status) => {
    expect(applicationGate("CUSTOMER", { status }).ok).toBe(false);
  });
  it("blocks admins", () => {
    expect(applicationGate("ADMIN", null).ok).toBe(false);
  });
  it("blocks a vendor without an application record", () => {
    expect(applicationGate("VENDOR", null).ok).toBe(false);
  });
});

describe("canReview", () => {
  it("allows only PENDING", () => {
    expect(canReview("PENDING")).toBe(true);
    expect(canReview("APPROVED")).toBe(false);
    expect(canReview("REJECTED")).toBe(false);
    expect(canReview("SUSPENDED")).toBe(false);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("  Neon Nights & Glow Co. ")).toBe("neon-nights-glow-co");
    expect(slugify("Café Rave")).toBe("cafe-rave");
  });
  it("falls back when nothing is left", () => {
    expect(slugify("✨✨")).toBe("shop");
  });
  it("caps length without a trailing dash", () => {
    const slug = slugify(`${"a".repeat(49)} b`);
    expect(slug.length).toBeLessThanOrEqual(50);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("document refs", () => {
  it("round-trips public id and format", () => {
    const ref = documentRef({ publicId: "acyncravers/vendor-applications/u1/abc", format: "jpg" });
    expect(ref).toBe("acyncravers/vendor-applications/u1/abc.jpg");
    expect(parseDocumentRef(ref)).toEqual({ publicId: "acyncravers/vendor-applications/u1/abc", format: "jpg" });
  });
  it("rejects malformed refs", () => {
    expect(parseDocumentRef("noformat")).toBeNull();
    expect(parseDocumentRef("trailing.")).toBeNull();
  });
});
