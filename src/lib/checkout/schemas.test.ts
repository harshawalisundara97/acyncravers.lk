import { describe, expect, it } from "vitest";
import { checkoutSchema } from "./schemas";

const valid = {
  fullName: " Nimal Perera ",
  phone: "077 123 4567",
  email: "",
  line1: "12 Galle Road",
  line2: "",
  city: "Colombo 3",
  district: "Colombo",
  postalCode: "",
};

describe("checkoutSchema", () => {
  it("normalises a valid guest address", () => {
    const r = checkoutSchema.parse(valid);
    expect(r).toMatchObject({ fullName: "Nimal Perera", phone: "+94771234567", city: "Colombo 3", district: "Colombo" });
    expect(r.email).toBeUndefined();
    expect(r.line2).toBeUndefined();
    expect(r.postalCode).toBeUndefined();
  });

  it("rejects bad phone, email, district and postal code", () => {
    expect(checkoutSchema.safeParse({ ...valid, phone: "12345" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, district: "Narnia" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, postalCode: "123" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, fullName: " " }).success).toBe(false);
    expect(checkoutSchema.parse({ ...valid, email: "A@B.LK", postalCode: "00300" })).toMatchObject({ email: "a@b.lk", postalCode: "00300" });
  });
});
