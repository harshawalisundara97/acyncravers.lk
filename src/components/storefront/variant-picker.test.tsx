import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { VariantPicker } from "./variant-picker";

const variants = [
  { id: "a", size: "S", colour: null, priceCents: null, stock: 0 },
  { id: "b", size: "M", colour: null, priceCents: 250000, stock: 3 },
  { id: "c", size: "L", colour: null, priceCents: null, stock: 20 },
];

describe("VariantPicker", () => {
  it("starts on the first option in stock and shows its price", () => {
    render(<VariantPicker basePriceCents={200000} variants={variants} />);
    expect(screen.getByRole("radio", { name: "M" })).toBeChecked();
    expect(screen.getByText("LKR 2,500.00")).toBeInTheDocument();
    expect(screen.getByText("Only 3 left")).toBeInTheDocument();
  });

  it("switches price and stock with the option", () => {
    render(<VariantPicker basePriceCents={200000} variants={variants} />);
    fireEvent.click(screen.getByRole("radio", { name: "L" }));
    expect(screen.getByText("LKR 2,000.00")).toBeInTheDocument();
    expect(screen.getByText("In stock")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /sold out/ }));
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeDisabled();
  });

  it("hides the option list for a single standard variant", () => {
    render(<VariantPicker basePriceCents={150000} variants={[{ id: "x", size: null, colour: null, priceCents: null, stock: 1 }]} />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText("LKR 1,500.00")).toBeInTheDocument();
  });

  describe("add to cart", () => {
    beforeEach(() => window.localStorage.clear());
    const stored = () => JSON.parse(window.localStorage.getItem("acr-cart-v1") ?? "[]");

    it("adds the chosen option and quantity to the browser cart", () => {
      render(<VariantPicker basePriceCents={200000} variants={variants} />);
      fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
      fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
      expect(stored()).toEqual([{ variantId: "b", quantity: 2 }]);
      expect(screen.getByRole("link", { name: "View cart" })).toHaveAttribute("href", "/cart");
    });

    it("never lets the cart exceed the option's stock", () => {
      render(<VariantPicker basePriceCents={200000} variants={variants} />);
      const increase = screen.getByRole("button", { name: "Increase quantity" });
      fireEvent.click(increase);
      fireEvent.click(increase);
      expect(increase).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
      expect(stored()).toEqual([{ variantId: "b", quantity: 3 }]);
      expect(screen.getByRole("button", { name: "Add to cart" })).toBeDisabled();
    });
  });
});
