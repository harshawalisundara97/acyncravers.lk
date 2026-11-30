import { describe, expect, it } from "vitest";
import { nicNumber, rejectApplicationSchema, sriLankaMobile, vendorApplicationSchema } from "./schemas";

const doc = { publicId: "acyncravers/vendor-applications/u1/a", version: 1, format: "jpg", signature: "a".repeat(40) };
const valid = {
  shopName: "Glow Gear",
  phone: "077 123 4567",
  nicNumber: "901234567v",
  bankName: "BOC",
  bankBranch: "Colombo",
  bankAccountName: "A Perera",
  bankAccountNumber: "0012-3456-78",
  documents: [doc],
};

describe("vendorApplicationSchema", () => {
  it("normalises phone, NIC and account number", () => {
    const parsed = vendorApplicationSchema.parse(valid);
    expect(parsed.phone).toBe("+94771234567");
    expect(parsed.nicNumber).toBe("901234567V");
    expect(parsed.bankAccountNumber).toBe("0012345678");
  });
  it("requires at least one document and at most four", () => {
    expect(vendorApplicationSchema.safeParse({ ...valid, documents: [] }).success).toBe(false);
    expect(vendorApplicationSchema.safeParse({ ...valid, documents: Array(5).fill(doc) }).success).toBe(false);
  });
  it("rejects documents with a disallowed format or bad signature", () => {
    expect(vendorApplicationSchema.safeParse({ ...valid, documents: [{ ...doc, format: "pdf" }] }).success).toBe(false);
    expect(vendorApplicationSchema.safeParse({ ...valid, documents: [{ ...doc, signature: "x" }] }).success).toBe(false);
  });
  it("requires shop and bank fields", () => {
    expect(vendorApplicationSchema.safeParse({ ...valid, shopName: " " }).success).toBe(false);
    expect(vendorApplicationSchema.safeParse({ ...valid, bankAccountNumber: "12ab" }).success).toBe(false);
  });
});

describe("field formats", () => {
  it.each(["0771234567", "+94771234567", "94771234567"])("accepts mobile %s", (v) => {
    expect(sriLankaMobile.parse(v)).toBe("+94771234567");
  });
  it.each(["0112345678", "077123456", "+15551234567"])("rejects %s", (v) => {
    expect(sriLankaMobile.safeParse(v).success).toBe(false);
  });
  it("accepts old and new NICs only", () => {
    expect(nicNumber.parse("199012345678")).toBe("199012345678");
    expect(nicNumber.safeParse("12345").success).toBe(false);
  });
  it("requires a rejection reason", () => {
    expect(rejectApplicationSchema.safeParse({ vendorId: "v1", reason: " no " }).success).toBe(false);
    expect(rejectApplicationSchema.safeParse({ vendorId: "v1", reason: "Blurry NIC photo" }).success).toBe(true);
  });
});
