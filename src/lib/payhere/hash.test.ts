import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkoutHash, formatAmount, md5Upper, notifySignature, parseAmountCents, verifyNotify } from "./hash";

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
const SECRET = "sandbox-secret";

describe("md5Upper", () => {
  it("matches a known MD5 vector, upper-case", () => {
    expect(md5Upper("")).toBe("D41D8CD98F00B204E9800998ECF8427E");
    expect(md5Upper("abc")).toBe("900150983CD24FB0D6963F7D28E17F72");
  });
});

describe("formatAmount / parseAmountCents", () => {
  it("formats cents with two decimals", () => {
    expect(formatAmount(150000)).toBe("1500.00");
    expect(formatAmount(150005)).toBe("1500.05");
    expect(formatAmount(0)).toBe("0.00");
  });
  it("rejects fractional or negative cents", () => {
    expect(() => formatAmount(1.5)).toThrow();
    expect(() => formatAmount(-1)).toThrow();
  });
  it("parses PayHere amounts", () => {
    expect(parseAmountCents("1500.00")).toBe(150000);
    expect(parseAmountCents("1500")).toBe(150000);
    expect(parseAmountCents("1500.5")).toBe(150050);
    expect(parseAmountCents("abc")).toBeNull();
    expect(parseAmountCents("-1.00")).toBeNull();
    expect(parseAmountCents("1.234")).toBeNull();
    expect(parseAmountCents(undefined)).toBeNull();
  });
});

describe("checkoutHash", () => {
  it("is MD5(merchant + order + amount + currency + MD5(secret)) upper-case", () => {
    expect(checkoutHash("1211149", "ORD1", "1500.00", "LKR", SECRET)).toBe(md5("1211149ORD11500.00LKR" + md5(SECRET)));
  });
  it("changes when the amount changes", () => {
    expect(checkoutHash("1", "o", "1500.00", "LKR", SECRET)).not.toBe(checkoutHash("1", "o", "1500.01", "LKR", SECRET));
  });
});

describe("verifyNotify", () => {
  const base = { merchant_id: "1211149", order_id: "SUB-abc-1", payhere_amount: "1500.00", payhere_currency: "LKR", status_code: "2" };
  const signed = { ...base, md5sig: notifySignature(base, SECRET) };

  it("expected signature follows the documented formula", () => {
    expect(signed.md5sig).toBe(md5("1211149SUB-abc-11500.00LKR2" + md5(SECRET)));
  });
  it("accepts a correctly signed notification (case-insensitive sig)", () => {
    expect(verifyNotify(signed, "1211149", SECRET)).toBe(true);
    expect(verifyNotify({ ...signed, md5sig: signed.md5sig.toLowerCase() }, "1211149", SECRET)).toBe(true);
  });
  it("rejects a wrong secret, a tampered field or another merchant", () => {
    expect(verifyNotify(signed, "1211149", "other")).toBe(false);
    expect(verifyNotify({ ...signed, payhere_amount: "1.00" }, "1211149", SECRET)).toBe(false);
    expect(verifyNotify({ ...signed, status_code: "-2" }, "1211149", SECRET)).toBe(false);
    expect(verifyNotify({ ...signed, order_id: "SUB-xyz-1" }, "1211149", SECRET)).toBe(false);
    expect(verifyNotify(signed, "999", SECRET)).toBe(false);
  });
  it("rejects missing fields or a malformed signature", () => {
    expect(verifyNotify({ ...base }, "1211149", SECRET)).toBe(false);
    expect(verifyNotify({ ...signed, md5sig: "short" }, "1211149", SECRET)).toBe(false);
    expect(verifyNotify({ ...signed, status_code: undefined }, "1211149", SECRET)).toBe(false);
  });
});
