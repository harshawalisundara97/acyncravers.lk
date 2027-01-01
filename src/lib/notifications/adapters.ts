import type { Email, Sms } from "./messages";

/**
 * Notify.lk SMS + Resend email adapters. Nothing leaves the server unless
 * NOTIFICATIONS_MODE=live; otherwise (test mode, the default) messages are only logged. On the live site
 * even that log leaves out who the message was for and what it said: they are real customers.
 */

export type Mode = "live" | "test";
export type Fetch = typeof fetch;

export function notificationMode(env: string | undefined = process.env.NOTIFICATIONS_MODE): Mode {
  return env === "live" ? "live" : "test";
}

const onLiveSite = () => process.env.VERCEL_ENV === "production";

export class NotConfiguredError extends Error {}

const TIMEOUT_MS = 10_000;

/** "+94771234567" → "94771234567" (Notify.lk format); throws on anything else. */
export function notifyLkNumber(phone: string): string {
  const digits = phone.replace(/^\+/, "");
  if (!/^947\d{8}$/.test(digits)) throw new Error("Not a Sri Lankan mobile number.");
  return digits;
}

export async function sendSms(sms: Sms, { mode = notificationMode(), fetchImpl = fetch }: { mode?: Mode; fetchImpl?: Fetch } = {}) {
  const to = notifyLkNumber(sms.to);
  if (mode === "test") {
    console.info(onLiveSite() ? "[notifications:test] SMS not sent: NOTIFICATIONS_MODE is not live" : `[notifications:test] SMS to ${sms.to}: ${sms.text}`);
    return;
  }
  const userId = process.env.NOTIFY_LK_USER_ID;
  const apiKey = process.env.NOTIFY_LK_API_KEY;
  const senderId = process.env.NOTIFY_LK_SENDER_ID;
  if (!userId || !apiKey || !senderId) throw new NotConfiguredError("Notify.lk is not configured (NOTIFY_LK_*).");

  // POST form body keeps the API key out of URLs/access logs.
  const res = await fetchImpl("https://app.notify.lk/api/v1/send", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ user_id: userId, api_key: apiKey, sender_id: senderId, to, message: sms.text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as { status?: string } | null;
  if (!res.ok || body?.status !== "success") throw new Error(`Notify.lk responded ${res.status} (${body?.status ?? "no status"}).`);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Plain text → minimal HTML (escaped; one paragraph per blank-line block). */
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

export async function sendEmail(email: Email, { mode = notificationMode(), fetchImpl = fetch }: { mode?: Mode; fetchImpl?: Fetch } = {}) {
  if (mode === "test") {
    console.info(onLiveSite() ? "[notifications:test] Email not sent: NOTIFICATIONS_MODE is not live" : `[notifications:test] Email to ${email.to}: ${email.subject}\n${email.text}`);
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new NotConfiguredError("Resend is not configured (RESEND_API_KEY, EMAIL_FROM).");

  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email.to], subject: email.subject, text: email.text, html: textToHtml(email.text) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Resend responded ${res.status}.`);
}
