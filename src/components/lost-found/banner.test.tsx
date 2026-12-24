import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LostFoundBanner } from "./banner";

describe("LostFoundBanner", () => {
  it("sends people to the right form or the list", () => {
    render(<LostFoundBanner />);
    expect(screen.getByRole("heading", { name: "Lost something at the rave?" })).toBeInTheDocument();
    expect(screen.getByText("Phone, sunnies, rave gear: post it, let the crowd help.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "I lost something" })).toHaveAttribute("href", "/lost-found/new?kind=lost");
    expect(screen.getByRole("link", { name: "I found something" })).toHaveAttribute("href", "/lost-found/new?kind=found");
    expect(screen.getByRole("link", { name: /Browse/ })).toHaveAttribute("href", "/lost-found");
  });
});
