import "server-only";

export type PayhereConfig = {
  merchantId: string;
  merchantSecret: string;
  /** "sandbox" unless `PAYHERE_MODE=live` (owner approval needed for live keys). */
  mode: "sandbox" | "live";
  baseUrl: string;
  /** Business App credentials for the Subscription Manager API (cancel); optional. */
  appId?: string;
  appSecret?: string;
};

const BASE_URLS = { sandbox: "https://sandbox.payhere.lk", live: "https://www.payhere.lk" } as const;

/** PayHere settings from env, or `null` when the merchant ID/secret are missing. */
export function getPayhereConfig(): PayhereConfig | null {
  const merchantId = process.env.PAYHERE_MERCHANT_ID?.trim();
  const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET?.trim();
  if (!merchantId || !merchantSecret) return null;
  const mode = process.env.PAYHERE_MODE === "live" ? "live" : "sandbox";
  return {
    merchantId,
    merchantSecret,
    mode,
    baseUrl: BASE_URLS[mode],
    appId: process.env.PAYHERE_APP_ID?.trim() || undefined,
    appSecret: process.env.PAYHERE_APP_SECRET?.trim() || undefined,
  };
}

/** Public site origin for return/cancel URLs (`NEXT_PUBLIC_SITE_URL`). */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Where PayHere posts payment notifications. `PAYHERE_NOTIFY_URL` overrides it (e.g. a tunnel in dev). */
export function notifyUrl(): string {
  return process.env.PAYHERE_NOTIFY_URL?.trim() || `${siteUrl()}/api/payhere/notify`;
}
