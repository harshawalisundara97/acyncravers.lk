import { describe, expect, it } from "vitest";
import { rentalSchema } from "./schemas";

const valid = { name: "Fog machine", dailyPrice: "4500", deposit: "", quantity: "2", status: "ACTIVE", images: [] };

describe("rentalSchema", () => {
  it("converts LKR to cents and an empty deposit to 0", () => {
    const r = rentalSchema.parse(valid);
    expect(r).toMatchObject({ dailyPrice: 450000, deposit: 0, quantity: 2, description: null });
  });
  it("accepts a deposit with cents", () => expect(rentalSchema.parse({ ...valid, deposit: "10000.50" }).deposit).toBe(1000050));
  it("rejects a zero daily price", () => expect(rentalSchema.safeParse({ ...valid, dailyPrice: "0" }).success).toBe(false));
  it("allows an explicit zero deposit", () => expect(rentalSchema.parse({ ...valid, deposit: "0" }).deposit).toBe(0));
  it("rejects bad amounts and quantities", () => {
    expect(rentalSchema.safeParse({ ...valid, deposit: "-5" }).success).toBe(false);
    expect(rentalSchema.safeParse({ ...valid, quantity: "0" }).success).toBe(false);
    expect(rentalSchema.safeParse({ ...valid, quantity: "1001" }).success).toBe(false);
    expect(rentalSchema.safeParse({ ...valid, quantity: "1.5" }).success).toBe(false);
  });
  it("refuses ARCHIVED as a submitted status", () => expect(rentalSchema.safeParse({ ...valid, status: "ARCHIVED" }).success).toBe(false));
  it("limits images to 8", () => {
    const images = Array.from({ length: 9 }, (_, i) => ({ id: `i${i}` }));
    expect(rentalSchema.safeParse({ ...valid, images }).success).toBe(false);
  });
});
