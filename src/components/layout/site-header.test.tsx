import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// These read the Auth.js session (server-only); stub them for the shell test.
vi.mock("./user-nav", () => ({ UserNav: () => null, AccountMenuLinks: () => null }));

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

  it("closes the phone menu when a link in it is tapped", () => {
    render(<SiteHeader />);
    const menu = screen.getByLabelText("Open menu").closest("details")!;
    menu.open = true;
    const link = menu.querySelector<HTMLAnchorElement>('a[href="/rentals"]')!;
    link.addEventListener("click", (e) => e.preventDefault()); // jsdom can't navigate
    fireEvent.click(link);
    expect(menu.open).toBe(false);
  });
});
