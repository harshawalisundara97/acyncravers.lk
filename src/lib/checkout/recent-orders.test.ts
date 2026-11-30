import { describe, expect, it } from "vitest";
import { canViewOrder, parseRecentOrders, rememberOrder } from "./recent-orders";

const id = (n: number) => `cmorder${String(n).padStart(6, "0")}`;

describe("recent orders cookie", () => {
  it("keeps newest first, dedupes, caps at 10 and drops junk", () => {
    let value: string | undefined;
    for (let i = 1; i <= 12; i++) value = rememberOrder(value, id(i));
    value = rememberOrder(value, id(5));
    const ids = parseRecentOrders(value);
    expect(ids[0]).toBe(id(5));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect(parseRecentOrders("bad id.<script>." + id(1))).toEqual([id(1)]);
  });

  it("lets the owner or the placing browser view an order", () => {
    const order = { id: id(1), customerId: "u1" };
    expect(canViewOrder(order, { userId: "u1", recentOrderIds: [] })).toBe(true);
    expect(canViewOrder(order, { userId: "u2", recentOrderIds: [] })).toBe(false);
    expect(canViewOrder({ id: id(1), customerId: null }, { userId: null, recentOrderIds: [id(1)] })).toBe(true);
    expect(canViewOrder({ id: id(1), customerId: null }, { userId: null, recentOrderIds: [id(2)] })).toBe(false);
    expect(canViewOrder({ id: id(1), customerId: null }, { userId: null, recentOrderIds: [] })).toBe(false);
  });
});
