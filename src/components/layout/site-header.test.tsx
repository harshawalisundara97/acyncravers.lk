import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// UserNav reads the Auth.js session (server-only); stub it for the shell test.
vi.mock("./user-nav", () => ({ UserNav: () => null }));

import { SiteHeader } from "./site-header";

describe("SiteHeader", () => {
  it("renders the brand link and main navigation", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /acyncravers\.lk/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Rentals" }).length).toBeGreaterThan(0);
    for (const link of screen.getAllByRole("link", { name: "Lost & Found" })) expect(link).toHaveAttribute("href", "/lost-found");
    expect(screen.getByRole("link", { name: "Cart" })).toHaveAttribute("href", "/cart");
  });
});
