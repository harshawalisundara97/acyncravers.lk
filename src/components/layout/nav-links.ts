export type NavLink = { href: string; label: string };

/** Signed-in account pages: in the header from `sm`, in the phone menu below it. */
export const accountNav: NavLink[] = [
  { href: "/orders", label: "Orders" },
  { href: "/bookings", label: "Bookings" },
  { href: "/wishlist", label: "Wishlist" },
];

/** Main navigation. */
export const mainNav: NavLink[] = [
  { href: "/shop", label: "Shop" },
  { href: "/rentals", label: "Rentals" },
  { href: "/events", label: "Events" },
  { href: "/lost-found", label: "Lost & Found" },
  { href: "/become-a-vendor", label: "Sell with us" },
];
