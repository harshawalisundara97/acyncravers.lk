import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  db: {
    product: { findFirst: vi.fn() },
    vendor: { findFirst: vi.fn() },
    category: { findUnique: vi.fn() },
    rentalItem: { findFirst: vi.fn() },
    event: { findFirst: vi.fn() },
  },
}));

const { db } = await import("@/lib/db");
const { visibleVendorWhere } = await import("@/lib/subscriptions/rules");
const { visibleProductBySlugWhere } = await import("./catalog");
const { visibleRentalBySlugWhere } = await import("@/lib/rentals/rules");
const { isMissingStorefrontPage } = await import("./page-exists");

const now = new Date("2026-11-25T12:00:00Z");
const select = { id: true };
const pages = [
  ["/shop/glow", db.vendor.findFirst, { ...visibleVendorWhere(now), slug: "glow" }],
  ["/shop/glow/stick", db.product.findFirst, visibleProductBySlugWhere("glow", "stick", now)],
  ["/categories/t-shirts", db.category.findUnique, { slug: "t-shirts" }],
  ["/events/rave", db.event.findFirst, { status: "PUBLISHED", slug: "rave" }],
  ["/rentals/glow/laser", db.rentalItem.findFirst, visibleRentalBySlugWhere("glow", "laser", now)],
] as const;

beforeEach(() => vi.resetAllMocks());

describe("isMissingStorefrontPage", () => {
  it.each(pages)("%s is missing only when no publicly visible record matches", async (path, find, where) => {
    const mock = vi.mocked(find as typeof db.vendor.findFirst);
    mock.mockResolvedValueOnce(null);
    expect(await isMissingStorefrontPage(path, now)).toBe(true);
    expect(mock).toHaveBeenCalledWith({ where, select });
    mock.mockResolvedValueOnce({ id: "1" } as never);
    expect(await isMissingStorefrontPage(path, now)).toBe(false);
  });

  it("decodes the address like the page does", async () => {
    await isMissingStorefrontPage("/events/caf%C3%A9", now);
    expect(db.event.findFirst).toHaveBeenCalledWith({ where: { status: "PUBLISHED", slug: "café" }, select });
  });

  it.each(["/", "/shop", "/events", "/rentals/glow", "/shop/a/b/c", "/admin/x", "/events/%E0%A4%A"])("leaves %s to the app", async (path) => {
    expect(await isMissingStorefrontPage(path, now)).toBe(false);
    for (const [, find] of pages) expect(find).not.toHaveBeenCalled();
  });

  it("lets the page load when the database fails", async () => {
    vi.mocked(db.event.findFirst).mockRejectedValueOnce(new Error("down"));
    expect(await isMissingStorefrontPage("/events/rave", now)).toBe(false);
  });
});
