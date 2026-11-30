import { createHash, timingSafeEqual } from "node:crypto";

/** Upper-case hex MD5, as PayHere uses for hashes and signatures. */
export function md5Upper(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex").toUpperCase();
}

/** Integer cents → PayHere amount string with exactly 2 decimals ("1500.00"). */
export function formatAmount(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new Error("Amount must be a non-negative integer of cents.");
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** PayHere amount string ("1500.00", "1500", "1500.5") → integer cents, or `null` when malformed. */
export function parseAmountCents(raw: string | undefined): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(raw?.trim() ?? "");
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}

/** Checkout `hash`: MD5(merchant_id + order_id + amount + currency + MD5(secret)), upper-case. Server-side only. */
export function checkoutHash(merchantId: string, orderId: string, amount: string, currency: string, secret: string): string {
  return md5Upper(merchantId + orderId + amount + currency + md5Upper(secret));
}

/** Notify fields the `md5sig` covers. Values are used exactly as PayHere posted them. */
export type NotifySignedFields = {
  merchant_id?: string;
  order_id?: string;
  payhere_amount?: string;
  payhere_currency?: string;
  status_code?: string;
  md5sig?: string;
};

/** Expected `md5sig`: MD5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + MD5(secret)). */
export function notifySignature(fields: NotifySignedFields, secret: string): string {
  return md5Upper(
    (fields.merchant_id ?? "") +
      (fields.order_id ?? "") +
      (fields.payhere_amount ?? "") +
      (fields.payhere_currency ?? "") +
      (fields.status_code ?? "") +
      md5Upper(secret),
  );
}

/**
 * Whether a notify request is genuinely from PayHere for this merchant: every signed field present,
 * `merchant_id` is ours and `md5sig` matches (constant-time compare). Check before any state change.
 */
export function verifyNotify(fields: NotifySignedFields, merchantId: string, secret: string): boolean {
  const required = [fields.merchant_id, fields.order_id, fields.payhere_amount, fields.payhere_currency, fields.status_code, fields.md5sig];
  if (required.some((v) => typeof v !== "string" || v === "")) return false;
  if (fields.merchant_id !== merchantId) return false;
  const expected = Buffer.from(notifySignature(fields, secret));
  const given = Buffer.from(fields.md5sig!.toUpperCase());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
