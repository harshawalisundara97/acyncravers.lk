import { createHmac } from "node:crypto";

const MINUTE = 60_000;

/**
 * Attempts allowed per window (T-25). Many Sri Lankan phones share one IP address (mobile carriers), so the
 * per-IP limits are high and only bad or unusual attempts use them up; the tight limits are per email or order.
 */
export const RATE_LIMITS = {
  /** Wrong passwords for one email. A correct one clears the count. */
  signInEmail: { max: 5, windowMs: 15 * MINUTE },
  /** Wrong passwords from one address, over all emails. */
  signInIp: { max: 100, windowMs: 15 * MINUTE },
  signUpIp: { max: 20, windowMs: 60 * MINUTE },
  /** Password reset links asked for, whether or not the account exists. */
  resetEmail: { max: 5, windowMs: 60 * MINUTE },
  resetIp: { max: 30, windowMs: 60 * MINUTE },
  /** Failed guest order lookups. */
  trackOrder: { max: 10, windowMs: 15 * MINUTE },
  trackIp: { max: 50, windowMs: 15 * MINUTE },
  /** Coupon codes that don't exist. */
  couponIp: { max: 40, windowMs: 10 * MINUTE },
  /** Guest orders placed. */
  guestOrderIp: { max: 30, windowMs: 60 * MINUTE },
  /** Image uploads signed for one account: room to add many products with 8 photos each. */
  uploadUser: { max: 300, windowMs: 60 * MINUTE },
} as const;

export type RateRule = keyof typeof RATE_LIMITS;

export const TOO_MANY = "Too many attempts. Try again in a few minutes.";

/** Stored key: a keyed hash, so emails and IP addresses are never written to the table. */
export function rateKey(rule: RateRule, id: string, secret: string = process.env.AUTH_SECRET ?? ""): string {
  return `${rule}:${createHmac("sha256", secret).update(`${rule}:${id}`).digest("base64url")}`;
}

/**
 * The visitor's address: the first `x-forwarded-for` hop, which Vercel sets itself (a client can't fake it there).
 * An IPv6 visitor controls a whole /64 network, so only that part counts. Null when unknown (no per-IP limit).
 */
export function clientIp(headers: Pick<Headers, "get">): string | null {
  const ip = (headers.get("x-forwarded-for") ?? "").split(",")[0].trim().toLowerCase();
  if (!ip || ip.length > 45) return null;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
