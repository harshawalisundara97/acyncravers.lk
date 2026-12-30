/**
 * Orders placed as a guest (or looked up by number + phone) from this browser, kept in an httpOnly cookie so
 * guests can open their order page. Cleared on sign-out. Holds order ids (unguessable cuids), newest first.
 */
export const RECENT_ORDERS_COOKIE = "acr_guest_orders";
const MAX_RECENT = 10;

/**
 * Site-wide, because checkout adds to the list too: scoped to /orders (as `acr_recent_orders` was) it never saw
 * the earlier orders and replaced them. Renamed from `acr_my_orders`, which could also hold signed-in customers'
 * orders, so lists saved back then are ignored. 30 days.
 */
export const RECENT_ORDERS_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
} as const;

export function parseRecentOrders(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(".")
    .filter((id) => /^[a-z0-9]{10,40}$/.test(id))
    .slice(0, MAX_RECENT);
}

export function rememberOrder(value: string | undefined, orderId: string): string {
  return [orderId, ...parseRecentOrders(value).filter((id) => id !== orderId)].slice(0, MAX_RECENT).join(".");
}

/** Whether the viewer may see an order: its signed-in customer, or a browser that placed or looked it up. */
export function canViewOrder(
  order: { id: string; customerId: string | null },
  viewer: { userId: string | null; recentOrderIds: string[] },
): boolean {
  if (order.customerId && viewer.userId === order.customerId) return true;
  return viewer.recentOrderIds.includes(order.id);
}
