import { describe, expect, it } from "vitest";
import { auditEntry, auditLabel, auditTargetHref, categoryParentError, parseOption, parseSearch } from "./rules";

describe("auditEntry", () => {
  it("records who (id + email snapshot), what and on which record", () => {
    expect(auditEntry({ id: "a1", email: "admin@x.lk" }, "product.hide", { type: "Product", id: "p1" }, "  Fake brand  ")).toEqual({
      actorId: "a1",
      actorEmail: "admin@x.lk",
      action: "product.hide",
      targetType: "Product",
      targetId: "p1",
      note: "Fake brand",
    });
  });

  it("falls back to the actor id without an email and drops blank notes", () => {
    const entry = auditEntry({ id: "a1", email: null }, "plan.delete", { type: "Plan", id: "x" }, "  ");
    expect(entry.actorEmail).toBe("a1");
    expect(entry.note).toBeNull();
  });

  it("caps notes at 500 characters", () => {
    expect(auditEntry({ id: "a", email: "a" }, "vendor.reject", { type: "Vendor", id: "v" }, "x".repeat(600)).note).toHaveLength(500);
  });
});

describe("audit display helpers", () => {
  it("labels known actions and passes unknown ones through", () => {
    expect(auditLabel("order.markPaid")).toBe("Marked COD order paid");
    expect(auditLabel("something.else")).toBe("something.else");
  });

  it("links targets to their admin pages", () => {
    expect(auditTargetHref("Vendor", "v1")).toBe("/admin/vendors/v1");
    expect(auditTargetHref("Order", "o1", "ACR-261126-ABC123")).toBe("/admin/orders/ACR-261126-ABC123");
    expect(auditTargetHref("Order", "o1")).toBeNull();
    expect(auditTargetHref("Product", "p1")).toBe("/admin/products?id=p1");
    expect(auditTargetHref("Review", "r1")).toBe("/admin/reviews?id=r1");
    expect(auditTargetHref("LostFoundPost", "l1")).toBe("/admin/lost-found?id=l1");
    expect(auditTargetHref("Nope", "x")).toBeNull();
  });
});

describe("categoryParentError", () => {
  it("allows top-level and a top-level parent", () => {
    expect(categoryParentError("c1", null, true)).toBeNull();
    expect(categoryParentError("c1", { id: "top", parentId: null }, false)).toBeNull();
  });

  it("refuses self, a sub-category parent, and nesting a category that has children", () => {
    expect(categoryParentError("c1", { id: "c1", parentId: null }, false)).toMatch(/own parent/);
    expect(categoryParentError("c1", { id: "sub", parentId: "top" }, false)).toMatch(/two levels/);
    expect(categoryParentError("c1", { id: "top", parentId: null }, true)).toMatch(/sub-categories/);
  });
});

describe("query parsing", () => {
  it("trims and caps search text", () => {
    expect(parseSearch("  glow  ")).toBe("glow");
    expect(parseSearch("   ")).toBeUndefined();
    expect(parseSearch(["a", "b"])).toBeUndefined();
    expect(parseSearch("x".repeat(150))).toHaveLength(100);
  });

  it("accepts only allowed options", () => {
    expect(parseOption("PAID", ["PENDING", "PAID"] as const)).toBe("PAID");
    expect(parseOption("paid", ["PENDING", "PAID"] as const)).toBeUndefined();
    expect(parseOption(undefined, ["PENDING"] as const)).toBeUndefined();
  });
});
