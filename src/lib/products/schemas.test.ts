import { describe, expect, it } from "vitest";
import { MAX_PRODUCT_IMAGES, productSchema, variantLabel } from "./schemas";

const sig = "a".repeat(40);
const base = {
  name: "  Neon tee ",
  description: "",
  categoryId: "cat1",
  price: "2500.5",
  status: "ACTIVE",
  variants: [{ size: "M", colour: "Black", sku: "", price: "", stock: "5" }],
  images: [{ id: "img1" }, { publicId: "acyncravers/products/u1/x", version: 2, format: "jpg", signature: sig }],
};

describe("productSchema", () => {
  it("parses money to integer cents and blanks to null", () => {
    const r = productSchema.parse(base);
    expect(r.name).toBe("Neon tee");
    expect(r.price).toBe(250050);
    expect(r.description).toBeNull();
    expect(r.variants[0]).toEqual({ size: "M", colour: "Black", sku: null, price: null, stock: 5 });
  });

  it("accepts a variant price override", () => {
    const r = productSchema.parse({ ...base, variants: [{ ...base.variants[0], price: "3000" }] });
    expect(r.variants[0].price).toBe(300000);
  });

  it.each([
    ["zero price", { price: "0" }],
    ["bad price", { price: "12abc" }],
    ["archived status", { status: "ARCHIVED" }],
    ["no variants", { variants: [] }],
    ["negative stock", { variants: [{ stock: "-1" }] }],
    ["fractional stock", { variants: [{ stock: "1.5" }] }],
    ["duplicate variants", { variants: [{ size: "M", stock: "1" }, { size: "m", stock: "2" }] }],
    ["too many images", { images: Array.from({ length: MAX_PRODUCT_IMAGES + 1 }, (_, i) => ({ id: `i${i}` })) }],
    ["bad image signature", { images: [{ publicId: "x", version: 1, format: "jpg", signature: "nope" }] }],
    ["no category", { categoryId: "" }],
  ])("rejects %s", (_label, patch) => {
    expect(productSchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });
});

describe("variantLabel", () => {
  it("joins size and colour", () => {
    expect(variantLabel({ size: "M", colour: "Black" })).toBe("M / Black");
    expect(variantLabel({ size: null, colour: "Red" })).toBe("Red");
    expect(variantLabel({ size: null, colour: null })).toBe("");
  });
});
