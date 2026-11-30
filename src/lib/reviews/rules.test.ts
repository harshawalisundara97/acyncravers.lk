import { describe, expect, it } from "vitest";
import {
  formatRating,
  ratingSummary,
  reviewCountLabel,
  reviewEligibility,
  reviewerName,
  verifiedPurchaseWhere,
  visibleReviewWhere,
} from "./rules";
import { reviewSchema } from "./schemas";

describe("reviewSchema", () => {
  it("accepts 1–5 whole stars and trims the comment (empty → null)", () => {
    expect(reviewSchema.parse({ productId: "p1", rating: "5", comment: "  Great lights  " })).toEqual({
      productId: "p1",
      rating: 5,
      comment: "Great lights",
    });
    expect(reviewSchema.parse({ productId: "p1", rating: "1", comment: "   " }).comment).toBeNull();
    expect(reviewSchema.parse({ productId: "p1", rating: 3 }).comment).toBeUndefined();
  });

  it.each(["0", "6", "4.5", "", "abc"])("rejects rating %j", (rating) => {
    const result = reviewSchema.safeParse({ productId: "p1", rating });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/1 to 5 stars/);
  });

  it("limits the comment length and needs a product", () => {
    expect(reviewSchema.safeParse({ productId: "p1", rating: 4, comment: "x".repeat(1001) }).success).toBe(false);
    expect(reviewSchema.safeParse({ productId: "", rating: 4 }).success).toBe(false);
  });
});

describe("verifiedPurchaseWhere", () => {
  it("requires a delivered shop part on the customer's own order", () => {
    expect(verifiedPurchaseWhere("u1", "p1")).toEqual({
      productId: "p1",
      vendorOrder: { status: "DELIVERED", order: { customerId: "u1" } },
    });
  });
});

describe("reviewEligibility", () => {
  it("covers signed-out, own product, undelivered and verified buyer", () => {
    expect(reviewEligibility({ userId: null, vendorUserId: "v", hasDeliveredItem: true })).toBe("signed-out");
    expect(reviewEligibility({ userId: "v", vendorUserId: "v", hasDeliveredItem: true })).toBe("own-product");
    expect(reviewEligibility({ userId: "u", vendorUserId: "v", hasDeliveredItem: false })).toBe("not-delivered");
    expect(reviewEligibility({ userId: "u", vendorUserId: "v", hasDeliveredItem: true })).toBe("eligible");
  });
});

describe("display helpers", () => {
  it("shows only the first name", () => {
    expect(reviewerName("Nimal Perera")).toBe("Nimal");
    expect(reviewerName("  ")).toBe("Customer");
    expect(reviewerName(null)).toBe("Customer");
  });

  it("summarises an aggregate and formats the average", () => {
    expect(ratingSummary({ _avg: { rating: 4.3333 }, _count: { _all: 3 } })).toEqual({ average: 4.33, count: 3 });
    expect(ratingSummary({ _avg: { rating: null }, _count: { _all: 0 } })).toEqual({ average: null, count: 0 });
    expect(formatRating(4.33)).toBe("4.3");
    expect(formatRating(5)).toBe("5.0");
    expect(formatRating(null)).toBeNull();
    expect(reviewCountLabel(1)).toBe("1 review");
    expect(reviewCountLabel(2)).toBe("2 reviews");
  });

  it("public reviews exclude hidden ones", () => {
    expect(visibleReviewWhere).toEqual({ hiddenAt: null });
  });
});
