import { describe, expect, it } from "vitest";
import { MAX_LINE_QUANTITY, addItem, cartItemsSchema, itemCount, parseStoredCart, removeItem, setQuantity } from "./cart";

describe("cart helpers", () => {
  it("adds, merges and caps quantities per line", () => {
    let items = addItem([], "v1", 2);
    items = addItem(items, "v2", 1);
    items = addItem(items, "v1", 3);
    expect(items).toEqual([
      { variantId: "v1", quantity: 5 },
      { variantId: "v2", quantity: 1 },
    ]);
    expect(addItem(items, "v1", 100).find((i) => i.variantId === "v1")?.quantity).toBe(MAX_LINE_QUANTITY);
    expect(itemCount(items)).toBe(6);
  });

  it("ignores zero/negative adds and removes on quantity 0", () => {
    expect(addItem([], "v1", 0)).toEqual([]);
    expect(setQuantity([{ variantId: "v1", quantity: 2 }], "v1", 0)).toEqual([]);
    expect(removeItem([{ variantId: "v1", quantity: 2 }], "v1")).toEqual([]);
  });

  it("parses stored JSON leniently", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("not json")).toEqual([]);
    expect(parseStoredCart('{"a":1}')).toEqual([]);
    expect(
      parseStoredCart(JSON.stringify([{ variantId: "v1", quantity: 2 }, { variantId: "v1", quantity: 1 }, { variantId: "", quantity: 1 }, { variantId: "v2", quantity: 1.5 }])),
    ).toEqual([{ variantId: "v1", quantity: 3 }]);
  });

  it("schema rejects empty carts and bad quantities", () => {
    expect(cartItemsSchema.safeParse([]).success).toBe(false);
    expect(cartItemsSchema.safeParse([{ variantId: "v1", quantity: 0 }]).success).toBe(false);
    expect(cartItemsSchema.safeParse([{ variantId: "v1", quantity: MAX_LINE_QUANTITY + 1 }]).success).toBe(false);
    expect(cartItemsSchema.safeParse([{ variantId: "v1", quantity: 2 }]).success).toBe(true);
  });
});
