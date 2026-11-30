import { z } from "zod";
import { COUPON_CODE_PATTERN, expiryFromDate, normalizeCouponCode } from "./rules";

export const MAX_COUPON_USES = 100_000;
const MAX_FIXED_CENTS = 999_999_999; // LKR 9,999,999.99

/** A code typed by a customer or an admin/vendor (case-insensitive, stored upper-case). */
export const couponCodeSchema = z
  .string()
  .transform(normalizeCouponCode)
  .pipe(z.string().regex(COUPON_CODE_PATTERN, { error: "Coupon codes are 3–20 letters, numbers or dashes." }));

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/**
 * Admin/vendor "create coupon" form. `value` is a whole percent (1–100) for PERCENT and an LKR
 * amount (up to 2 decimals) for FIXED, returned as cents. `expiresOn` is the last day it works.
 */
export const couponSchema = z
  .object({
    code: couponCodeSchema,
    type: z.enum(["PERCENT", "FIXED"], { error: "Choose percent or fixed amount." }),
    value: z.string().trim(),
    expiresOn: z.preprocess(blankToUndefined, z.string().trim().optional()),
    usageLimit: z.preprocess(
      blankToUndefined,
      z
        .string()
        .trim()
        .regex(/^\d{1,6}$/, { error: "Usage limit must be a whole number." })
        .transform(Number)
        .refine((n) => n >= 1 && n <= MAX_COUPON_USES, { error: `Usage limit must be 1–${MAX_COUPON_USES.toLocaleString("en-LK")}.` })
        .optional(),
    ),
  })
  .transform((input, ctx) => {
    let value: number;
    if (input.type === "PERCENT") {
      if (!/^\d{1,3}$/.test(input.value) || Number(input.value) < 1 || Number(input.value) > 100) {
        ctx.addIssue({ code: "custom", path: ["value"], message: "Percent off must be a whole number from 1 to 100." });
        return z.NEVER;
      }
      value = Number(input.value);
    } else {
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(input.value)) {
        ctx.addIssue({ code: "custom", path: ["value"], message: "Amount off: enter LKR, e.g. 500 or 499.50." });
        return z.NEVER;
      }
      value = Math.round(Number(input.value) * 100);
      if (value <= 0 || value > MAX_FIXED_CENTS) {
        ctx.addIssue({ code: "custom", path: ["value"], message: "Amount off must be more than zero." });
        return z.NEVER;
      }
    }
    let expiresAt: Date | null = null;
    if (input.expiresOn !== undefined) {
      expiresAt = expiryFromDate(input.expiresOn);
      if (!expiresAt) {
        ctx.addIssue({ code: "custom", path: ["expiresOn"], message: "Enter a valid expiry date." });
        return z.NEVER;
      }
    }
    return { code: input.code, type: input.type, value, expiresAt, usageLimit: input.usageLimit ?? null };
  });
export type CouponInput = z.infer<typeof couponSchema>;

export const couponToggleSchema = z.object({
  id: z.string().min(1).max(64),
  active: z.enum(["true", "false"]).transform((v) => v === "true"),
});
