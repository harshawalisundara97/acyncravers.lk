import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/guards", () => ({ getCurrentUser }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));

import { AccountMenuLinks } from "./user-nav";

const show = async () => render(<ul>{await AccountMenuLinks()}</ul>);
const links = () => screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);

describe("AccountMenuLinks (phone menu, T-29)", () => {
  beforeEach(() => getCurrentUser.mockReset());

  it.each(["CUSTOMER", "VENDOR", "ADMIN"])("lists the account pages for a signed-in %s", async (role) => {
    getCurrentUser.mockResolvedValue({ id: "u1", role });
    await show();
    expect(links()).toEqual([
      ["Orders", "/orders"],
      ["Bookings", "/bookings"],
      ["Wishlist", "/wishlist"],
    ]);
  });

  it("offers order tracking to guests, and no page that needs an account", async () => {
    getCurrentUser.mockResolvedValue(null);
    await show();
    expect(links()).toEqual([["Track your order", "/orders"]]);
  });
});
