import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/lib/cart/cart";
import { buildOrderPlan, type PricedVariant } from "@/lib/checkout/rules";

/** A cart that can't be ordered as it is asks to be fixed, and shows no total that leaves items out (DEF-019, TASK-077). */
const shop = { id: "s", shopName: "Alpha", slug: "alpha", deliveryFeeCents: 350_00, freeDeliveryOverCents: null, deliveryRates: [] };
const variant = (id: string, stock: number): PricedVariant => ({
  id, size: null, colour: null, priceCents: null, stock,
  product: { id, name: `Item ${id}`, slug: id, priceCents: 1000_00, imageUrl: null, vendor: shop },
});
const stock = [variant("few", 3), variant("none", 0), variant("plenty", 50)];

vi.mock("@/components/subscriptions/payhere-checkout-form", () => ({ postToPayhere: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/checkout/actions", () => ({
  placeOrder: vi.fn(),
  quoteCart: async (items: CartItem[], _code: string | null, district: string | null) => ({ ok: true, plan: buildOrderPlan(items, stock, district) }),
}));

const { cartActions } = await import("@/lib/cart/use-cart");
const { CartView } = await import("./cart-view");
const { CheckoutForm } = await import("./checkout-form");

const FIX = "Fix the items listed above to see your total.";
const cart = (...lines: [string, number][]) => lines.forEach(([id, quantity]) => cartActions.add(id, quantity));
const canOrder = {
  cart: () => screen.getByRole("link", { name: "Checkout" }).getAttribute("aria-disabled") !== "true",
  checkout: () => !screen.getByRole<HTMLButtonElement>("button", { name: "Place order" }).disabled,
};

beforeEach(() => {
  cleanup();
  cartActions.clear();
});

describe.each([
  ["cart", <CartView key="cart" />],
  ["checkout", <CheckoutForm key="checkout" defaults={{}} signedIn={false} />],
] as const)("%s", (page, element) => {
  it("asks to fix the only item instead of showing LKR 0.00", async () => {
    cart(["none", 1]);
    render(element);
    expect(await screen.findByText(FIX)).toBeVisible();
    expect(screen.getByText("Item none is out of stock.")).toBeVisible();
    expect(screen.queryByText("LKR 0.00")).toBeNull();
    expect(canOrder[page]()).toBe(false);
  });

  it("shows no total that leaves out the item with a problem", async () => {
    cart(["plenty", 1], ["few", 5]);
    render(element);
    expect(await screen.findByText(FIX)).toBeVisible();
    expect(screen.queryByText("Total")).toBeNull();
    expect(canOrder[page]()).toBe(false);
  });

  it("shows the total once the item is fixed", async () => {
    cart(["plenty", 1], ["few", 5]);
    render(element);
    fireEvent.click(await screen.findByRole("button", { name: "Change to 3" }));
    expect(await screen.findByText("LKR 4,350.00")).toBeVisible(); // 4 × 1,000 + 350 delivery
    expect(screen.queryByText(FIX)).toBeNull();
    expect(canOrder[page]()).toBe(true);
  });
});
