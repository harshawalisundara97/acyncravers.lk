import "server-only";
import type { PayhereConfig } from "./config";

export type CancelResult = { ok: true } | { ok: false; error: string };

const TIMEOUT_MS = 10_000;

/** OAuth client-credentials token for the Subscription Manager API. */
async function accessToken(config: PayhereConfig): Promise<string | null> {
  const basic = Buffer.from(`${config.appId}:${config.appSecret}`).toString("base64");
  const res = await fetch(`${config.baseUrl}/merchant/v1/oauth/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as { access_token?: unknown } | null;
  return typeof data?.access_token === "string" ? data.access_token : null;
}

/**
 * Stops a PayHere recurring subscription. "Already cancelled/completed" counts as done.
 * Needs `PAYHERE_APP_ID`/`PAYHERE_APP_SECRET` (Business App with the Subscription Manager permission).
 */
export async function cancelPayhereSubscription(config: PayhereConfig, subscriptionId: string): Promise<CancelResult> {
  if (!config.appId || !config.appSecret) return { ok: false, error: "Cancelling online isn't set up yet. Contact support to stop auto-renew." };
  try {
    const token = await accessToken(config);
    if (!token) return { ok: false, error: "PayHere could not be reached. Try again later." };
    const res = await fetch(`${config.baseUrl}/merchant/v1/subscription/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ subscription_id: /^\d{1,15}$/.test(subscriptionId) ? Number(subscriptionId) : subscriptionId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as { status?: unknown; msg?: unknown } | null;
    if (data?.status === 1) return { ok: true };
    if (typeof data?.msg === "string" && /already (cancelled|completed)/i.test(data.msg)) return { ok: true };
    console.error("[payhere] cancel failed:", res.status, typeof data?.msg === "string" ? data.msg : "");
    return { ok: false, error: "PayHere could not cancel auto-renew. Try again later." };
  } catch (error) {
    console.error("[payhere] cancel failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "PayHere could not be reached. Try again later." };
  }
}
